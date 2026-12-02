import { randomUUID } from 'node:crypto';

import { and, eq, ne } from 'drizzle-orm';

import { scoreGrade } from '@myumi/shared';

import type { AppDatabase } from '../db/client.js';
import { musicPlayRecords, musicRecords } from '../db/schema.js';

type MusicDb = Pick<AppDatabase, 'insert' | 'select' | 'update'>;

export interface MusicAttemptInput {
  playId: string;
  playedAt: Date;
  musicId: string;
  musicTitle: string;
  musicDiff: number;
  score: number;
  flags: number;
  chartConstant: number;
  maxCombo: number;
  justiceCircleCount: number;
  justiceCount: number;
  attackCount: number;
  missCount: number;
  tapCompletion: number;
  holdCompletion: number;
  slideCompletion: number;
  airCompletion: number;
  flickCompletion: number;
  courseId?: string;
  courseTrackIndex?: number;
  courseTrackCount?: number;
}

export interface ChartConstantInput {
  musicId: string;
  musicDiff: number;
  chartConstant: number;
}

// 曲包/临时曲目的 musicId 历史上会带上来源前缀, 现在统一为纯数字 id。前缀形态不止
// "A283:2999", 还有带空格的曲包名("A151 2:2750")和临时曲目路径(":/m<card>/A001:3021"),
// 因此统一取「最后一个冒号右侧的数字」; 没有冒号的普通 id 原样保留。
const PREFIXED_MUSIC_ID = /^.*:(\d+)$/;

export function normalizeMusicId(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = PREFIXED_MUSIC_ID.exec(trimmed);
  return match ? match[1]! : trimmed;
}

function numberValue(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function integerValue(value: unknown, fallback = 0): number {
  return Math.trunc(numberValue(value, fallback));
}

function completionValue(value: unknown): number {
  return Math.min(100, Math.max(0, numberValue(value, 0)));
}

function dateValue(value: unknown, fallback = new Date()): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (typeof value === 'string' && value.length > 0) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return fallback;
}

export function parseMusicAttempt(
  data: Record<string, unknown>,
  options: {
    playId?: string;
    courseId?: string;
    courseTrackIndex?: number;
    courseTrackCount?: number;
  } = {},
): MusicAttemptInput | null {
  if (typeof data.musicId !== 'string' || data.musicId.length === 0) return null;
  const musicId = normalizeMusicId(data.musicId);
  if (!musicId) return null;
  const musicDiff = integerValue(data.musicDiff);
  if (musicDiff < 0 || musicDiff > 5) return null;
  const score = Math.max(0, integerValue(data.score));
  const flags = integerValue(data.flags) >>> 0;
  return {
    playId:
      options.playId ??
      (typeof data.playId === 'string' && data.playId.length > 0
        ? data.playId
        : randomUUID()),
    playedAt: dateValue(data.playedAt ?? data.updatedAt),
    musicId,
    musicTitle:
      typeof data.musicTitle === 'string' && data.musicTitle.length > 0
        ? data.musicTitle
        : musicId,
    musicDiff,
    score,
    flags,
    chartConstant: Math.max(0, numberValue(data.chartConstant)),
    maxCombo: Math.max(0, integerValue(data.maxCombo)),
    justiceCircleCount: Math.max(0, integerValue(data.justiceCircleCount)),
    justiceCount: Math.max(0, integerValue(data.justiceCount)),
    attackCount: Math.max(0, integerValue(data.attackCount)),
    missCount: Math.max(0, integerValue(data.missCount)),
    tapCompletion: completionValue(data.tapCompletion),
    holdCompletion: completionValue(data.holdCompletion),
    slideCompletion: completionValue(data.slideCompletion),
    airCompletion: completionValue(data.airCompletion),
    flickCompletion: completionValue(data.flickCompletion),
    courseId: options.courseId,
    courseTrackIndex: options.courseTrackIndex,
    courseTrackCount: options.courseTrackCount,
  };
}

export async function writeMusicAttempt(
  db: MusicDb,
  cardId: string,
  attempt: MusicAttemptInput,
): Promise<{ duplicate: boolean; isNewRecord: boolean }> {
  const inserted = await db
    .insert(musicPlayRecords)
    .values({
      clientPlayId: attempt.playId,
      cardId,
      playedAt: attempt.playedAt,
      musicId: attempt.musicId,
      musicTitle: attempt.musicTitle,
      musicDiff: attempt.musicDiff,
      score: attempt.score,
      grade: scoreGrade(attempt.score),
      isNewRecord: false,
      isClear: (attempt.flags & 1) !== 0,
      chartConstant: attempt.chartConstant,
      maxCombo: attempt.maxCombo,
      justiceCircleCount: attempt.justiceCircleCount,
      justiceCount: attempt.justiceCount,
      attackCount: attempt.attackCount,
      missCount: attempt.missCount,
      tapCompletion: attempt.tapCompletion,
      holdCompletion: attempt.holdCompletion,
      slideCompletion: attempt.slideCompletion,
      airCompletion: attempt.airCompletion,
      flickCompletion: attempt.flickCompletion,
      courseId: attempt.courseId ?? null,
      courseTrackIndex: attempt.courseTrackIndex ?? null,
      courseTrackCount: attempt.courseTrackCount ?? null,
    })
    .onConflictDoNothing({ target: musicPlayRecords.clientPlayId })
    .returning();
  if (inserted.length === 0) return { duplicate: true, isNewRecord: false };

  const existing = (
    await db
      .select()
      .from(musicRecords)
      .where(
        and(
          eq(musicRecords.cardId, cardId),
          eq(musicRecords.musicId, attempt.musicId),
          eq(musicRecords.musicDiff, attempt.musicDiff),
        ),
      )
      .limit(1)
  )[0];
  const isNewRecord = !existing || attempt.score > existing.score;
  const grade = scoreGrade(attempt.score);
  const values = {
    cardId,
    musicId: attempt.musicId,
    musicDiff: attempt.musicDiff,
    musicTitle: isNewRecord ? attempt.musicTitle : existing?.musicTitle ?? attempt.musicTitle,
    score: isNewRecord ? attempt.score : existing?.score ?? 0,
    grade: isNewRecord ? grade : existing?.grade ?? '',
    flags: ((existing?.flags ?? 0) | attempt.flags) >>> 0,
    chartConstant: Math.max(existing?.chartConstant ?? 0, attempt.chartConstant),
    maxCombo: isNewRecord ? attempt.maxCombo : existing?.maxCombo ?? 0,
    justiceCircleCount: isNewRecord
      ? attempt.justiceCircleCount
      : existing?.justiceCircleCount ?? 0,
    justiceCount: isNewRecord ? attempt.justiceCount : existing?.justiceCount ?? 0,
    attackCount: isNewRecord ? attempt.attackCount : existing?.attackCount ?? 0,
    missCount: isNewRecord ? attempt.missCount : existing?.missCount ?? 0,
    tapCompletion: isNewRecord ? attempt.tapCompletion : existing?.tapCompletion ?? 0,
    holdCompletion: isNewRecord ? attempt.holdCompletion : existing?.holdCompletion ?? 0,
    slideCompletion: isNewRecord ? attempt.slideCompletion : existing?.slideCompletion ?? 0,
    airCompletion: isNewRecord ? attempt.airCompletion : existing?.airCompletion ?? 0,
    flickCompletion: isNewRecord ? attempt.flickCompletion : existing?.flickCompletion ?? 0,
    courseId: isNewRecord ? attempt.courseId ?? null : existing?.courseId ?? null,
    courseTrackIndex: isNewRecord
      ? attempt.courseTrackIndex ?? null
      : existing?.courseTrackIndex ?? null,
    courseTrackCount: isNewRecord
      ? attempt.courseTrackCount ?? null
      : existing?.courseTrackCount ?? null,
    playCount: (existing?.playCount ?? 0) + 1,
    updatedAt: isNewRecord ? attempt.playedAt : existing?.updatedAt ?? attempt.playedAt,
  };
  await db
    .insert(musicRecords)
    .values(values)
    .onConflictDoUpdate({
      target: [musicRecords.cardId, musicRecords.musicId, musicRecords.musicDiff],
      set: values,
    });
  await db
    .update(musicPlayRecords)
    .set({ isNewRecord })
    .where(eq(musicPlayRecords.clientPlayId, attempt.playId));
  return { duplicate: false, isNewRecord };
}

export async function syncChartConstants(
  db: MusicDb,
  cardId: string,
  entries: ChartConstantInput[],
): Promise<number> {
  let updated = 0;
  for (const entry of entries) {
    const musicId = normalizeMusicId(entry.musicId);
    if (
      !musicId ||
      entry.musicDiff < 0 ||
      entry.musicDiff > 5 ||
      !Number.isFinite(entry.chartConstant) ||
      entry.chartConstant <= 0
    ) {
      continue;
    }
    const rows = await db
      .update(musicRecords)
      .set({ chartConstant: entry.chartConstant })
      .where(
        and(
          eq(musicRecords.cardId, cardId),
          eq(musicRecords.musicId, musicId),
          eq(musicRecords.musicDiff, entry.musicDiff),
          // 客户端为准: 与已存定数不同(含 0 或旧的整数近似值)即覆盖。
          ne(musicRecords.chartConstant, entry.chartConstant),
        ),
      )
      .returning();
    updated += rows.length;
  }
  return updated;
}
