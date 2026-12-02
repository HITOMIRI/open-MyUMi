import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import * as schema from '../src/db/schema.js';
import { resetBusinessData } from '../src/db/business-data-reset.js';
import type { EmailService } from '../src/lib/email.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function createTestContext() {
  const client = new PGlite();
  const migrationFiles = fs
    .readdirSync(path.join(root, 'drizzle'))
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const migrationFile of migrationFiles) {
    const sql = fs.readFileSync(path.join(root, 'drizzle', migrationFile), 'utf8');
    for (const statement of sql.split('--> statement-breakpoint')) {
      if (statement.trim()) await client.exec(statement);
    }
  }
  const db = drizzle(client, { schema });
  const tokens: Record<'verify' | 'reset', string[]> = { verify: [], reset: [] };
  const email: EmailService = {
    async sendVerification(_email, token) {
      tokens.verify.push(token);
    },
    async sendPasswordReset(_email, token) {
      tokens.reset.push(token);
    },
  };
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'unused',
    APP_ORIGIN: 'http://localhost:5173',
    PUBLIC_BASE_URL: 'http://localhost:3210',
  });
  const app = await buildApp({ config, db, email, logger: false });
  return { app, db, client, tokens };
}

describe('MyUMi API', () => {
  let context: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    context = await createTestContext();
  });

  it('keeps local game origins in development when the env whitelist is set', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      GAME_ALLOWED_ORIGINS: 'http://tauri.localhost',
    });
    expect(config.gameAllowedOrigins).toContain('http://127.0.0.1:1430');
    expect(config.gameAllowedOrigins).toContain('http://localhost:1430');
    expect(config.gameAllowedOrigins).toContain('http://tauri.localhost');
  });

  it('allows the Windows Tauri game origin through CORS', async () => {
    const origin = 'http://127.0.0.1:1430';
    const health = await context.app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { origin },
    });
    expect(health.statusCode).toBe(200);
    expect(health.headers['access-control-allow-origin']).toBe(origin);

    const preflight = await context.app.inject({
      method: 'OPTIONS',
      url: '/api/v1/health',
      headers: {
        origin,
        'access-control-request-method': 'GET',
      },
    });
    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    expect(preflight.headers['access-control-max-age']).toBe('86400');
  });

  it('returns rate-limit errors without converting them to internal errors', async () => {
    context.app.get('/__test/rate-limited', async () => {
      const error = new Error('Rate limit exceeded') as Error & { statusCode: number };
      error.statusCode = 429;
      throw error;
    });
    const response = await context.app.inject({
      method: 'GET',
      url: '/__test/rate-limited',
    });
    expect(response.statusCode).toBe(429);
    expect(response.json()).toEqual({
      error: {
        code: 'rate_limited',
        message: 'Rate limit exceeded',
      },
    });
  });

  it('registers, verifies, logs in and manages cards', async () => {
    const register = await context.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'user@example.com', password: 'password123' },
    });
    expect(register.statusCode).toBe(202);
    expect(context.tokens.verify).toHaveLength(1);

    const verify = await context.app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email',
      payload: { token: context.tokens.verify[0] },
    });
    expect(verify.statusCode).toBe(200);

    const login = await context.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'user@example.com', password: 'password123' },
    });
    expect(login.statusCode).toBe(200);
    const cookie = login.cookies[0]?.value;
    expect(cookie).toBeTruthy();

    const add = await context.app.inject({
      method: 'POST',
      url: '/api/v1/cards',
      headers: { cookie: `myumi_session=${cookie}` },
      payload: { cardUid: '0123-4567-89AB-CDEF-0123', label: 'Main card' },
    });
    expect(add.statusCode).toBe(201);
    const card = add.json().card;
    expect(card.cardUid).toBe('0123456789ABCDEF0123');

    const duplicate = await context.app.inject({
      method: 'POST',
      url: '/api/v1/cards',
      headers: { cookie: `myumi_session=${cookie}` },
      payload: { cardUid: '0123456789abcdef0123', label: 'Again' },
    });
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json().card.id).toBe(card.id);

    const qr = await context.app.inject({
      method: 'POST',
      url: `/api/v1/cards/${card.id}/login-qr`,
      headers: { cookie: `myumi_session=${cookie}`, 'content-type': 'application/json' },
    });
    expect(qr.statusCode).toBe(200);
    expect(qr.json().payload).toContain('myumi://login');
    const auditCountBeforeGameLogin = (await context.db.select().from(schema.auditEvents)).length;

    const gameLogin = await context.app.inject({
      method: 'POST',
      url: '/1/user/qr-login',
      payload: { qr_token: qr.json().token },
    });
    expect(gameLogin.json()).toMatchObject({
      result: 'ok',
      setup_required: true,
      card_uid: '0123456789ABCDEF0123',
    });
    expect(gameLogin.json().token).toBeUndefined();
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameOptions)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameSessions)).toHaveLength(0);
    expect(await context.db.select().from(schema.auditEvents)).toHaveLength(auditCountBeforeGameLogin);
    const reused = await context.app.inject({
      method: 'POST',
      url: '/1/user/qr-login',
      payload: { qr_token: qr.json().token },
    });
    expect(reused.json().result).toBe('qr_consumed');
  });

  it('defers card creation until profile setup and merges best scores', async () => {
    const login = await context.app.inject({
      method: 'POST',
      url: '/1/user/login',
      payload: { code: 'AAAAAAAAAAAAAAAAAAAA', nw_token: '' },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toMatchObject({
      result: 'ok',
      setup_required: true,
      card_uid: 'AAAAAAAAAAAAAAAAAAAA',
    });
    expect(login.json().token).toBeUndefined();
    expect(login.json().profile).toMatchObject({
      setupComplete: false,
      playerName: '',
      charaId: 'HITOMIRI/hitori',
    });
    expect(await context.db.select().from(schema.cards)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameOptions)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameSessions)).toHaveLength(0);
    expect(await context.db.select().from(schema.auditEvents)).toHaveLength(0);

    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'AAAAAAAAAAAAAAAAAAAA',
        data: {
          setupComplete: true,
          playerName: 'Player',
          playerLevel: 149,
          playerRating: 1650,
        },
      },
    });
    expect(setup.json()).toMatchObject({
      result: 'ok',
      card_uid: 'AAAAAAAAAAAAAAAAAAAA',
    });
    const token = setup.json().token as string;
    expect(token).toBeTruthy();
    expect(await context.db.select().from(schema.cards)).toHaveLength(1);
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(1);
    expect(await context.db.select().from(schema.gameOptions)).toHaveLength(1);
    expect(await context.db.select().from(schema.gameSessions)).toHaveLength(1);
    expect(await context.db.select().from(schema.auditEvents)).toHaveLength(1);

    const completedProfile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getProfile',
      payload: { token },
    });
    expect(completedProfile.json().setupRequired).toBe(false);
    expect(completedProfile.json().setupComplete).toBe(true);
    expect(completedProfile.json().playerName).toBe('Player');
    expect(completedProfile.json().playerLevel).toBe(149);
    expect(completedProfile.json().playerRating).toBe(1650);
    expect(completedProfile.json().musicListSubSort).toBe(0);
    expect(completedProfile.json().musicListSortDir).toBe(0);

    const options = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getOptions',
      payload: { token },
    });
    expect(options.json()).toMatchObject({
      result: 'ok',
      optionPreset: 0,
      scrollSpeed: 4,
      volGuide: 5,
      volTap: 5,
      masterVolume: 100,
    });
    const optionRows = await context.db.select().from(schema.gameOptions);
    expect(optionRows[0]).toMatchObject({
      optionPreset: 0,
      scrollSpeed: 4,
      volGuide: 5,
      volTap: 5,
      masterVolume: 100,
    });

    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setOptions',
      payload: {
        token,
        data: { masterVolume: 25, scrollSpeed: 9 },
      },
    });
    const updatedOptionRows = await context.db.select().from(schema.gameOptions);
    expect(updatedOptionRows[0]).toMatchObject({
      masterVolume: 25,
      scrollSpeed: 9,
      volGuide: 5,
    });

    // 二级排序(カテゴリ内 楽曲ソート)也进线上档案: 写入后 getProfile 和 DB 行都应恢复。
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setProfile',
      payload: {
        token,
        data: { musicListSubSort: 5, musicListSortDir: 1 },
      },
    });
    const sortedProfile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getProfile',
      payload: { token },
    });
    expect(sortedProfile.json().musicListSubSort).toBe(5);
    expect(sortedProfile.json().musicListSortDir).toBe(1);
    const [sortedProfileRow] = await context.db.select().from(schema.gameProfiles);
    expect(sortedProfileRow).toMatchObject({
      musicListSubSort: 5,
      musicListSortDir: 1,
    });
    // 边界值 7/1 合法。
    const boundaryProfile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setProfile',
      payload: {
        token,
        data: { musicListSubSort: 7, musicListSortDir: 1 },
      },
    });
    expect(boundaryProfile.json().result).toBe('ok');
    // 非法方向值在路由 schema 层被拒。
    const invalidProfile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setProfile',
      payload: {
        token,
        data: { musicListSortDir: 2 },
      },
    });
    expect(invalidProfile.statusCode).toBe(400);

    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'play-1',
          musicId: 'music1',
          musicTitle: 'Music One',
          musicDiff: 3,
          score: 900000,
          flags: 1,
          chartConstant: 14,
          maxCombo: 100,
          justiceCircleCount: 10,
          justiceCount: 20,
          attackCount: 1,
          missCount: 0,
          tapCompletion: 99.5,
          holdCompletion: 98,
          slideCompletion: 97,
          airCompletion: 96,
          flickCompletion: 95,
          updatedAt: 1,
        },
      },
    });
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'play-2',
          musicId: 'music1',
          musicTitle: 'Music One',
          musicDiff: 3,
          score: 950000,
          flags: 4,
          chartConstant: 14,
          maxCombo: 120,
          justiceCircleCount: 20,
          justiceCount: 30,
          attackCount: 0,
          missCount: 0,
          tapCompletion: 100,
          holdCompletion: 100,
          slideCompletion: 100,
          airCompletion: 100,
          flickCompletion: 100,
          updatedAt: 2,
        },
      },
    });
    const records = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getRecords',
      payload: { token },
    });
    expect(records.json().table[0]).toMatchObject({
      musicId: 'music1',
      score: 950000,
      flags: 5,
      playCount: 2,
    });
    expect(records.json().table[0]).toMatchObject({
      musicTitle: 'Music One',
      grade: 'AAA',
      chartConstant: 14,
      maxCombo: 120,
      justiceCircleCount: 20,
      justiceCount: 30,
      attackCount: 0,
      missCount: 0,
      tapCompletion: 100,
    });
    expect(await context.db.select().from(schema.musicPlayRecords)).toHaveLength(2);
  });

  it('deduplicates play history and updates level and rating from best records', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'CCCCCCCCCCCCCCCCCCCC',
        data: { setupComplete: true, playerName: 'Tester', playerLevel: 149, playerRating: 1650 },
      },
    });
    const token = setup.json().token as string;
    const payload = {
      playId: 'same-play',
      musicId: 'music-a',
      musicTitle: 'Music A',
      musicDiff: 2,
      score: 1_009_000,
      flags: 1,
      chartConstant: 15,
      maxCombo: 200,
      updatedAt: 10,
    };
    const first = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: { ...payload, playerLevel: 2, playerRating: 34, playerMaxRating: 34 },
      },
    });
    const duplicate = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: { token, data: payload },
    });
    expect(first.json().isNewRecord).toBe(true);
    expect(duplicate.json().duplicate).toBe(true);
    expect(await context.db.select().from(schema.musicPlayRecords)).toHaveLength(1);

    for (let index = 0; index < 2; index += 1) {
      await context.app.inject({
        method: 'POST',
        url: '/1/hitomiri/setRecord',
        payload: {
          token,
          data: {
            ...payload,
            playId: `extra-${index}`,
            score: 900_000,
          },
        },
      });
    }
    const profile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getProfile',
      payload: { token },
    });
    expect(profile.json().playerLevel).toBe(2);
    expect(profile.json().playerRating).toBe(34);
    expect(profile.json().playerMaxRating).toBe(34);
  });

  it('writes course tracks and syncs chart constants', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'DDDDDDDDDDDDDDDDDDDD',
        data: { setupComplete: true, playerName: 'Course' },
      },
    });
    const token = setup.json().token as string;
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'legacy-constant',
          musicId: 'course-track-1',
          musicDiff: 3,
          score: 1_000_000,
          flags: 1,
          updatedAt: 1,
        },
      },
    });
    const sync = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/syncChartConstants',
      payload: {
        token,
        data: [{ musicId: 'course-track-1', musicDiff: 3, chartConstant: 14 }],
      },
    });
    expect(sync.json().updated).toBe(1);

    const course = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setCourseRecord',
      payload: {
        token,
        courseId: 'course-1',
        trackCount: 2,
        tracks: [
          {
            playId: 'course-play-1',
            musicId: 'course-track-1',
            musicTitle: 'Track 1',
            musicDiff: 3,
            score: 1_005_000,
            flags: 1,
            chartConstant: 14,
            updatedAt: 2,
          },
          {
            playId: 'course-play-2',
            musicId: 'course-track-2',
            musicTitle: 'Track 2',
            musicDiff: 3,
            score: 990_000,
            flags: 1,
            chartConstant: 13,
            updatedAt: 3,
          },
        ],
      },
    });
    expect(course.json().result).toBe('ok');
    expect(course.json().tracks).toHaveLength(2);
    const history = await context.db.select().from(schema.musicPlayRecords);
    expect(history.filter((row) => row.courseId === 'course-1')).toHaveLength(2);
    const courseRows = await context.db.select().from(schema.courseRecords);
    expect(courseRows[0]).toMatchObject({ courseId: 'course-1', score: 1_995_000 });
  });

  it('overwrites stored chart constants with the client value', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'EEEEEEEEEEEEEEEEEEEE',
        data: { setupComplete: true, playerName: 'Constant' },
      },
    });
    const token = setup.json().token as string;
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'const-precision',
          musicId: 'const-track-1',
          musicDiff: 3,
          score: 1_000_000,
          flags: 1,
          updatedAt: 1,
        },
      },
    });
    const sync = (chartConstant: number) =>
      context.app.inject({
        method: 'POST',
        url: '/1/hitomiri/syncChartConstants',
        payload: { token, data: [{ musicId: 'const-track-1', musicDiff: 3, chartConstant }] },
      });

    // 先写入旧的整数近似值, 再用小数覆盖, 重复上报不再更新。
    expect((await sync(14)).json().updated).toBe(1);
    expect((await sync(14.2)).json().updated).toBe(1);
    expect((await sync(14.2)).json().updated).toBe(0);

    const rows = await context.db.select().from(schema.musicRecords);
    const row = rows.find((entry) => entry.musicId === 'const-track-1');
    expect(row?.chartConstant).toBeCloseTo(14.2, 5);
  });

  it('rejects a second setup request after a card profile is complete', async () => {
    const first = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'BBBBBBBBBBBBBBBBBBBB',
        data: { setupComplete: true, playerName: 'First' },
      },
    });
    expect(first.json().result).toBe('ok');

    const second = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'BBBBBBBBBBBBBBBBBBBB',
        data: { setupComplete: true, playerName: 'Second' },
      },
    });
    expect(second.json().result).toBe('card_dup_login');

    const profile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getProfile',
      payload: { token: first.json().token },
    });
    expect(profile.json().playerName).toBe('First');
  });

  it('rejects fractional client values before writing integer columns', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'ABCDEFABCDEFABCDEFAB',
        data: {
          setupComplete: true,
          playerName: 'Level',
          playerLevel: 14.9,
          playerRating: 165000.8,
          playerMaxRating: 165000.9,
        },
      },
    });
    expect(setup.statusCode).toBe(400);
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(0);
  });

  it('resets all business data explicitly', async () => {
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'FFFFFFFFFFFFFFFFFFFF',
        data: { setupComplete: true, playerName: 'Reset' },
      },
    });
    expect(await context.db.select().from(schema.cards)).toHaveLength(1);
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(1);

    await resetBusinessData(context.db);

    expect(await context.db.select().from(schema.cards)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameProfiles)).toHaveLength(0);
    expect(await context.db.select().from(schema.gameOptions)).toHaveLength(0);
    expect(await context.db.select().from(schema.musicRecords)).toHaveLength(0);
    expect(await context.db.select().from(schema.musicPlayRecords)).toHaveLength(0);
  });

  it('normalizes legacy option pack prefixes in submitted music ids', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: '112233445566778899AA',
        data: { setupComplete: true, playerName: 'Legacy' },
      },
    });
    const token = setup.json().token as string;

    const submitted = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'legacy-play',
          musicId: 'A283:2999',
          musicTitle: 'Legacy Song',
          musicDiff: 3,
          score: 1_000_000,
          flags: 1,
          chartConstant: 14,
          updatedAt: 1,
        },
      },
    });
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json()).toMatchObject({ result: 'ok', musicId: '2999' });

    const records = await context.db.select().from(schema.musicRecords);
    expect(records).toHaveLength(1);
    expect(records[0]?.musicId).toBe('2999');
    const plays = await context.db.select().from(schema.musicPlayRecords);
    expect(plays[0]?.musicId).toBe('2999');

    const synced = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/syncChartConstants',
      payload: {
        token,
        data: [{ musicId: 'A283:2999', musicDiff: 3, chartConstant: 14.5 }],
      },
    });
    expect(synced.json().result).toBe('ok');

    // 带空格的曲包前缀 / 临时曲目前缀同样只取最后一个冒号右侧的数字。
    const spaced = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'legacy-play-2',
          musicId: 'A151 2:2750',
          musicTitle: 'Spaced',
          musicDiff: 2,
          score: 900_000,
          flags: 1,
          chartConstant: 12,
          updatedAt: 2,
        },
      },
    });
    expect(spaced.json()).toMatchObject({ result: 'ok', musicId: '2750' });
    const temp = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token,
        data: {
          playId: 'legacy-play-3',
          musicId: ':/m8b09a82d-bfd2-47d2-b21e-94a3ea3ca5f4/A001:3021',
          musicTitle: 'Temp',
          musicDiff: 3,
          score: 800_000,
          flags: 1,
          chartConstant: 13,
          updatedAt: 3,
        },
      },
    });
    expect(temp.json()).toMatchObject({ result: 'ok', musicId: '3021' });

    // 客户端上报的 lastMusicId(含临时曲目前缀)同样在存储时归一化。
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setProfile',
      payload: {
        token,
        data: {
          lastMusicId: ':/m8b09a82d-bfd2-47d2-b21e-94a3ea3ca5f4/A001:3021',
          lastMusicDiff: 3,
        },
      },
    });
    const [profileRow] = await context.db.select().from(schema.gameProfiles);
    expect(profileRow?.lastMusicId).toBe('3021');
  });
});
