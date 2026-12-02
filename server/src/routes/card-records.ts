import { asc, count, desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { chartRating, playerLevelFromPlayCount, playerRatingFromRecords, RATING_ENTRY_LIMIT } from '@myumi/shared';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import { gameProfiles, musicPlayRecords, musicRecords } from '../db/schema.js';
import { requireOwnedCard } from '../lib/card-ownership.js';

const listQuerySchema = Type.Object({
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 500 })),
  offset: Type.Optional(Type.Integer({ minimum: 0 })),
});

type ListQuery = Static<typeof listQuerySchema>;

export async function registerCardRecordRoutes(
  app: FastifyInstance,
  options: { db: AppDatabase; config: ServerConfig },
): Promise<void> {
  const { db, config } = options;

  app.get(
    '/api/v1/cards/:cardId/plays',
    { schema: { querystring: listQuerySchema } },
    async (request) => {
      const { cardId } = await requireOwnedCard(request, db, config);
      const query = request.query as ListQuery;
      const limit = query.limit ?? 50;
      const offset = query.offset ?? 0;

      const total = (
        await db
          .select({ value: count() })
          .from(musicPlayRecords)
          .where(eq(musicPlayRecords.cardId, cardId))
      )[0]?.value ?? 0;
      const rows = await db
        .select()
        .from(musicPlayRecords)
        .where(eq(musicPlayRecords.cardId, cardId))
        .orderBy(desc(musicPlayRecords.playedAt), desc(musicPlayRecords.id))
        .limit(limit)
        .offset(offset);

      return {
        total,
        hasMore: offset + rows.length < total,
        plays: rows.map((row) => ({
          id: row.id,
          musicId: row.musicId,
          musicTitle: row.musicTitle,
          musicDiff: row.musicDiff,
          score: row.score,
          grade: row.grade,
          playedAt: row.playedAt.toISOString(),
          isClear: row.isClear,
          isNewRecord: row.isNewRecord,
          chartConstant: row.chartConstant,
        })),
      };
    },
  );

  app.get(
    '/api/v1/cards/:cardId/records',
    { schema: { querystring: listQuerySchema } },
    async (request) => {
      const { cardId } = await requireOwnedCard(request, db, config);
      const query = request.query as ListQuery;
      const limit = query.limit ?? 100;
      const offset = query.offset ?? 0;

      const total = (
        await db
          .select({ value: count() })
          .from(musicRecords)
          .where(eq(musicRecords.cardId, cardId))
      )[0]?.value ?? 0;
      const rows = await db
        .select()
        .from(musicRecords)
        .where(eq(musicRecords.cardId, cardId))
        .orderBy(desc(musicRecords.updatedAt), asc(musicRecords.musicId), asc(musicRecords.musicDiff))
        .limit(limit)
        .offset(offset);

      return {
        total,
        hasMore: offset + rows.length < total,
        records: rows.map((row) => ({
          musicId: row.musicId,
          musicTitle: row.musicTitle,
          musicDiff: row.musicDiff,
          score: row.score,
          grade: row.grade,
          flags: row.flags,
          chartConstant: row.chartConstant,
          playCount: row.playCount,
          updatedAt: row.updatedAt.toISOString(),
        })),
      };
    },
  );

  app.get('/api/v1/cards/:cardId/rating', async (request) => {
    const { cardId } = await requireOwnedCard(request, db, config);
    const rows = await db
      .select()
      .from(musicRecords)
      .where(eq(musicRecords.cardId, cardId));

    const scored = rows
      .map((row) => ({
        musicId: row.musicId,
        musicTitle: row.musicTitle,
        musicDiff: row.musicDiff,
        score: row.score,
        grade: row.grade,
        chartConstant: row.chartConstant,
        playCount: row.playCount,
        updatedAt: row.updatedAt.toISOString(),
        rating: chartRating(row.score, row.chartConstant),
      }))
      .filter((entry) => entry.rating > 0)
      .sort((left, right) => right.rating - left.rating)
      .slice(0, RATING_ENTRY_LIMIT);

    // b50 与游戏客户端共用同一份实现: 逐张截断后求和、固定分母 50。
    const playerRating = playerRatingFromRecords(
      rows.map((row) => ({ score: row.score, chartConstant: row.chartConstant })),
    );
    const playCount = rows.reduce((sum, row) => sum + Math.max(0, row.playCount), 0);
    const profile = (
      await db
        .select({
          playerRating: gameProfiles.playerRating,
          playerMaxRating: gameProfiles.playerMaxRating,
        })
        .from(gameProfiles)
        .where(eq(gameProfiles.cardId, cardId))
        .limit(1)
    )[0];

    return {
      playerRating: Math.max(playerRating, profile?.playerRating ?? 0),
      playerMaxRating: Math.max(
        profile?.playerMaxRating ?? 0,
        profile?.playerRating ?? 0,
        playerRating,
      ),
      playerLevel: playerLevelFromPlayCount(playCount),
      playCount,
      total: rows.length,
      entries: scored,
    };
  });
}
