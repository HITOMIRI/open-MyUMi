import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import * as schema from '../src/db/schema.js';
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
  const tokens: string[] = [];
  const email: EmailService = {
    async sendVerification(_email, token) {
      tokens.push(token);
    },
    async sendPasswordReset() {},
  };
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'unused',
    APP_ORIGIN: 'http://localhost:5173',
    PUBLIC_BASE_URL: 'http://localhost:3210',
  });
  const app = await buildApp({ config, db, email, logger: false });
  return { app, db, tokens };
}

async function createWebSession(
  context: Awaited<ReturnType<typeof createTestContext>>,
  email: string,
): Promise<string> {
  await context.app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email, password: 'password123' },
  });
  const token = context.tokens[context.tokens.length - 1];
  await context.app.inject({
    method: 'POST',
    url: '/api/v1/auth/verify-email',
    payload: { token },
  });
  const login = await context.app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email, password: 'password123' },
  });
  return `myumi_session=${login.cookies[0]?.value}`;
}

describe('card records endpoints', () => {
  let context: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    context = await createTestContext();
  });

  it('returns plays, best records and b50 for an owned card', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'ABCDEFABCDEFABCDEFAB',
        data: { setupComplete: true, playerName: 'Scores' },
      },
    });
    const gameToken = setup.json().token as string;
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token: gameToken,
        data: {
          playId: 'play-a',
          musicId: '2999',
          musicTitle: 'Song A',
          musicDiff: 3,
          score: 1_000_000,
          flags: 1,
          chartConstant: 14,
          updatedAt: 1,
        },
      },
    });
    await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setRecord',
      payload: {
        token: gameToken,
        data: {
          playId: 'play-b',
          musicId: 'Example',
          musicTitle: 'Song B',
          musicDiff: 2,
          score: 900_000,
          flags: 1,
          chartConstant: 12.5,
          updatedAt: 2,
        },
      },
    });

    const cookie = await createWebSession(context, 'player@example.com');
    const claimed = await context.app.inject({
      method: 'POST',
      url: '/api/v1/cards',
      headers: { cookie },
      payload: { cardUid: 'ABCDEFABCDEFABCDEFAB' },
    });
    const cardId = claimed.json().card.id as string;

    const plays = await context.app.inject({
      method: 'GET',
      url: `/api/v1/cards/${cardId}/plays?limit=10`,
      headers: { cookie },
    });
    expect(plays.statusCode).toBe(200);
    expect(plays.json().total).toBe(2);
    expect(plays.json().plays).toHaveLength(2);

    const records = await context.app.inject({
      method: 'GET',
      url: `/api/v1/cards/${cardId}/records?limit=10`,
      headers: { cookie },
    });
    expect(records.json().records).toHaveLength(2);
    expect(
      records
        .json()
        .records.find((entry: { musicId: string }) => entry.musicId === '2999'),
    ).toMatchObject({ score: 1_000_000, grade: 'SS' });

    const rating = await context.app.inject({
      method: 'GET',
      url: `/api/v1/cards/${cardId}/rating`,
      headers: { cookie },
    });
    expect(rating.statusCode).toBe(200);
    const entries = rating.json().entries as { musicId: string; rating: number }[];
    expect(entries).toHaveLength(2);
    expect(entries[0]?.rating).toBeGreaterThanOrEqual(entries[1]?.rating ?? 0);
    // (1,000,000, C14) -> 15.00, (900,000, C12.5) -> 7.50; b50 = 22.5 / 50 * 100。
    const ratingsByMusic = new Map(entries.map((entry) => [entry.musicId, entry.rating]));
    expect(ratingsByMusic.get('2999')).toBe(15);
    expect(ratingsByMusic.get('Example')).toBe(7.5);
    expect(rating.json().playerRating).toBe(45);
    expect(rating.json().playerMaxRating).toBe(45);
  });

  it('rejects access to cards owned by another user', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: 'FFFFFFFFFFFFFFFFFFFF',
        data: { setupComplete: true, playerName: 'Owner' },
      },
    });
    expect(setup.statusCode).toBe(200);

    const ownerCookie = await createWebSession(context, 'owner@example.com');
    await context.app.inject({
      method: 'POST',
      url: '/api/v1/cards',
      headers: { cookie: ownerCookie },
      payload: { cardUid: 'FFFFFFFFFFFFFFFFFFFF' },
    });
    const card = (await context.db.select().from(schema.cards))[0];

    const otherCookie = await createWebSession(context, 'other@example.com');
    const denied = await context.app.inject({
      method: 'GET',
      url: `/api/v1/cards/${card.id}/plays`,
      headers: { cookie: otherCookie },
    });
    expect(denied.statusCode).toBe(404);

    const anonymous = await context.app.inject({
      method: 'GET',
      url: `/api/v1/cards/${card.id}/records`,
    });
    expect(anonymous.statusCode).toBe(401);
  });
});
