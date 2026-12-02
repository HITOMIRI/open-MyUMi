import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import {
  DEFAULT_GAME_OPTIONS,
  DEFAULT_GAME_PROFILE,
  GAME_RESULT_BAD,
  GAME_RESULT_CARD_DISABLED,
  GAME_RESULT_CARD_DUP_LOGIN,
  GAME_RESULT_CARD_NOT_FOUND,
  GAME_RESULT_OK,
  GAME_RESULT_PROFILE_INCOMPLETE,
  GAME_RESULT_QR_CONSUMED,
  GAME_RESULT_QR_EXPIRED,
  mergeRecord,
  normalizeCardUid,
  normalizeProfileName,
} from '@myumi/shared';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import {
  cards,
  characterStates,
  courseRecords,
  gameOptions,
  gameProfiles,
  gameSessions,
  musicRecords,
  qrLoginTokens,
} from '../db/schema.js';
import { recordAudit } from '../lib/audit.js';
import { hashToken } from '../lib/crypto.js';
import {
  authenticateGameToken,
  issueGameSession,
  type GameSessionContext,
} from '../lib/game-auth.js';
import {
  parseMusicAttempt,
  syncChartConstants,
  writeMusicAttempt,
  type ChartConstantInput,
  type MusicAttemptInput,
} from '../lib/music-records.js';
import {
  clientPlayerStats,
  clientStatsUpdateValues,
  defaultGameOptionsValues,
  defaultGameProfileValues,
  optionsFromRow,
  optionsUpdateValues,
  profileFromRow,
  profileStatsFromRow,
  profileUpdateValues,
  type GameOptionsPatch,
  type GameProfilePatch,
} from '../lib/game-state.js';

const tokenBodySchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
});

const loginSchema = Type.Object({
  code: Type.String({ minLength: 1, maxLength: 64 }),
  nw_token: Type.Optional(Type.String()),
});

const qrLoginSchema = Type.Object({
  qr_token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
});

const profileDataSchema = Type.Object(
  {
    targetVersion: Type.Optional(Type.Integer()),
    termsAgreed: Type.Optional(Type.Boolean()),
    playerName: Type.Optional(Type.String({ maxLength: 64 })),
    playerLevel: Type.Optional(Type.Integer()),
    playerRating: Type.Optional(Type.Integer()),
    playerMaxRating: Type.Optional(Type.Integer()),
    charaId: Type.Optional(Type.String()),
    charaTransIdx: Type.Optional(Type.Integer()),
    nameplateId: Type.Optional(Type.String()),
    titleId: Type.Optional(Type.String()),
    voiceId: Type.Optional(Type.String()),
    voiceLong: Type.Optional(Type.Boolean()),
    readNewsIdx: Type.Optional(Type.Integer()),
    lastMusicId: Type.Optional(Type.String()),
    lastMusicDiff: Type.Optional(Type.Integer()),
    lastActivePlayLevel: Type.Optional(Type.Integer()),
    lastActiveLevelSelect: Type.Optional(Type.Boolean()),
    lastActiveUltimaSelect: Type.Optional(Type.Boolean()),
    musicListSort: Type.Optional(Type.Integer()),
    musicListSubSort: Type.Optional(Type.Integer({ minimum: 0 })),
    musicListSortDir: Type.Optional(Type.Integer({ minimum: 0, maximum: 1 })),
    chatIds: Type.Optional(Type.Array(Type.Integer(), { minItems: 20, maxItems: 20 })),
    setupComplete: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

const optionsDataSchema = Type.Object(
  {
    optionPreset: Type.Optional(Type.Integer()),
    scrollSpeed: Type.Optional(Type.Integer()),
    mirror: Type.Optional(Type.Integer()),
    jdgTimingA: Type.Optional(Type.Integer()),
    jdgTimingB: Type.Optional(Type.Integer()),
    jdgTimingAir: Type.Optional(Type.Integer()),
    showLevel: Type.Optional(Type.Integer()),
    showRating: Type.Optional(Type.Integer()),
    showOverpower: Type.Optional(Type.Integer()),
    trackSkip: Type.Optional(Type.Integer()),
    autoPlay: Type.Optional(Type.Integer()),
    volGuide: Type.Optional(Type.Integer()),
    tapSe: Type.Optional(Type.Integer()),
    volTap: Type.Optional(Type.Integer()),
    volExTap: Type.Optional(Type.Integer()),
    volSlide: Type.Optional(Type.Integer()),
    volAir: Type.Optional(Type.Integer()),
    volFlick: Type.Optional(Type.Integer()),
    volSkill: Type.Optional(Type.Integer()),
    jTimingSeCond: Type.Optional(Type.Integer()),
    judgeAnsPos: Type.Optional(Type.Integer()),
    judgeAnsJcDetails: Type.Optional(Type.Integer()),
    judgeAnsJDetails: Type.Optional(Type.Integer()),
    judgeAnsADetails: Type.Optional(Type.Integer()),
    fieldLines: Type.Optional(Type.Integer()),
    fieldColor: Type.Optional(Type.Integer()),
    fieldWall: Type.Optional(Type.Integer()),
    fieldInfo: Type.Optional(Type.Integer()),
    masterVolume: Type.Optional(Type.Integer()),
  },
  { additionalProperties: false },
);

const profileBodySchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  data: profileDataSchema,
});

const setupProfileSchema = Type.Object({
  card_uid: Type.String({ minLength: 1, maxLength: 64 }),
  nw_token: Type.Optional(Type.String()),
  data: profileDataSchema,
});

const optionsBodySchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  data: optionsDataSchema,
});

const recordBodySchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  data: Type.Record(Type.String(), Type.Unknown()),
});

const syncChartConstantsSchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  data: Type.Array(
    Type.Object({
      musicId: Type.String({ minLength: 1 }),
      musicDiff: Type.Integer(),
      chartConstant: Type.Number(),
    }),
  ),
});

const courseRecordSchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  courseId: Type.String({ minLength: 1 }),
  trackCount: Type.Integer(),
  tracks: Type.Array(Type.Record(Type.String(), Type.Unknown())),
  playerLevel: Type.Optional(Type.Integer()),
  playerRating: Type.Optional(Type.Integer()),
  playerMaxRating: Type.Optional(Type.Integer()),
});

const charaBodySchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  nw_token: Type.Optional(Type.String()),
  data: Type.Record(Type.String(), Type.Unknown()),
});

function gameError(reply: FastifyReply, result: string, statusCode = 200) {
  return reply.status(statusCode).send({ result });
}

function toDate(value: unknown, fallback = new Date()): Date {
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

function numberValue(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

async function ensureCardStorage(
  db: Pick<AppDatabase, 'insert'>,
  cardId: string,
): Promise<void> {
  await db.insert(gameProfiles).values(defaultGameProfileValues(cardId)).onConflictDoNothing();
  await db.insert(gameOptions).values(defaultGameOptionsValues(cardId)).onConflictDoNothing();
}

async function pendingProfile(db: AppDatabase, cardId?: string) {
  if (!cardId) {
    return {
      ...DEFAULT_GAME_PROFILE,
      chatIds: [...DEFAULT_GAME_PROFILE.chatIds],
      setupRequired: true,
      setupComplete: false,
    };
  }
  const rows = await db
    .select()
    .from(gameProfiles)
    .where(eq(gameProfiles.cardId, cardId))
    .limit(1);
  const row = rows[0];
  return row
    ? {
        ...profileFromRow(row),
        setupRequired: true,
        setupComplete: false,
      }
    : {
        ...DEFAULT_GAME_PROFILE,
        chatIds: [...DEFAULT_GAME_PROFILE.chatIds],
        setupRequired: true,
        setupComplete: false,
      };
}

async function authenticateGame(
  request: FastifyRequest,
  db: AppDatabase,
): Promise<GameSessionContext | null> {
  const token = (request.body as { token?: unknown } | undefined)?.token;
  return authenticateGameToken(db, token);
}

async function requireGameSession(
  request: FastifyRequest,
  reply: FastifyReply,
  db: AppDatabase,
): Promise<GameSessionContext | null> {
  const session = await authenticateGame(request, db);
  if (!session) {
    gameError(reply, GAME_RESULT_BAD);
    return null;
  }
  request.umgActor = { type: 'game_card', id: session.cardId, role: 'card' };
  return session;
}

async function profileIsComplete(db: AppDatabase, cardId: string): Promise<boolean> {
  const rows = await db
    .select({ setupComplete: gameProfiles.setupComplete })
    .from(gameProfiles)
    .where(eq(gameProfiles.cardId, cardId))
    .limit(1);
  return rows[0]?.setupComplete === true;
}

export async function registerGameRoutes(
  app: FastifyInstance,
  options: {
    db: AppDatabase;
    config: ServerConfig;
  },
): Promise<void> {
  const { db, config } = options;

  app.post(
    '/1/user/login',
    {
      schema: { body: loginSchema },
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof loginSchema>;
      const cardUid = normalizeCardUid(body.code);
      if (!cardUid) return gameError(reply, GAME_RESULT_CARD_NOT_FOUND);

      const rows = await db.select().from(cards).where(eq(cards.cardUid, cardUid)).limit(1);
      const card = rows[0];
      if (!card) {
        return {
          result: GAME_RESULT_OK,
          setup_required: true,
          card_uid: cardUid,
          profile: await pendingProfile(db),
        };
      }
      if (card.disabledAt) return gameError(reply, GAME_RESULT_CARD_DISABLED);

      const profile = await db
        .select({ setupComplete: gameProfiles.setupComplete })
        .from(gameProfiles)
        .where(eq(gameProfiles.cardId, card.id))
        .limit(1);
      if (profile[0]?.setupComplete !== true) {
        return {
          result: GAME_RESULT_OK,
          setup_required: true,
          card_uid: cardUid,
          profile: await pendingProfile(db, card.id),
        };
      }
      await ensureCardStorage(db, card.id);
      const session = await issueGameSession(db, card.id, config.gameSessionTtlSeconds);
      await recordAudit(db, {
        actorType: 'game_card',
        actorId: card.id,
        cardId: card.id,
        eventType: card.ownerUserId ? 'game_login' : 'game_login_unclaimed',
      });
      return {
        result: GAME_RESULT_OK,
        token: session.token,
        user_id: card.id,
        card_id: card.id,
        expires_at: session.expiresAt.toISOString(),
      };
    },
  );

  app.post(
    '/1/user/qr-login',
    {
      schema: { body: qrLoginSchema },
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof qrLoginSchema>;
      const consumed = await db
        .update(qrLoginTokens)
        .set({ consumedAt: new Date() })
        .where(
          and(
            eq(qrLoginTokens.tokenHash, hashToken(body.qr_token)),
            isNull(qrLoginTokens.consumedAt),
            gt(qrLoginTokens.expiresAt, new Date()),
          ),
        )
        .returning();
      let cardId = consumed[0]?.cardId;
      if (!cardId) {
        const existing = await db
          .select({
            cardId: qrLoginTokens.cardId,
            consumedAt: qrLoginTokens.consumedAt,
            expiresAt: qrLoginTokens.expiresAt,
          })
          .from(qrLoginTokens)
          .where(eq(qrLoginTokens.tokenHash, hashToken(body.qr_token)))
          .limit(1);
        const token = existing[0];
        if (token?.consumedAt) return gameError(reply, GAME_RESULT_QR_CONSUMED);
        return gameError(reply, token ? GAME_RESULT_QR_EXPIRED : GAME_RESULT_BAD);
      }

      const cardRows = await db.select().from(cards).where(eq(cards.id, cardId)).limit(1);
      const card = cardRows[0];
      if (!card) return gameError(reply, GAME_RESULT_CARD_NOT_FOUND);
      if (card.disabledAt) return gameError(reply, GAME_RESULT_CARD_DISABLED);
      const profile = await db
        .select({ setupComplete: gameProfiles.setupComplete })
        .from(gameProfiles)
        .where(eq(gameProfiles.cardId, card.id))
        .limit(1);
      if (profile[0]?.setupComplete !== true) {
        return {
          result: GAME_RESULT_OK,
          setup_required: true,
          card_uid: card.cardUid,
          profile: await pendingProfile(db, card.id),
        };
      }
      await ensureCardStorage(db, card.id);
      const session = await issueGameSession(db, card.id, config.gameSessionTtlSeconds);
      await recordAudit(db, {
        actorType: 'game_card',
        actorId: card.id,
        cardId: card.id,
        eventType: 'game_qr_login',
      });
      return {
        result: GAME_RESULT_OK,
        token: session.token,
        user_id: card.id,
        card_id: card.id,
        expires_at: session.expiresAt.toISOString(),
      };
    },
  );

  app.post('/1/user/logout', { schema: { body: tokenBodySchema } }, async (request, reply) => {
    const session = await requireGameSession(request, reply, db);
    if (!session) return;
    await db.update(gameSessions).set({ revokedAt: new Date() }).where(eq(gameSessions.id, session.id));
    return { result: GAME_RESULT_OK };
  });

  app.post('/1/hitomiri/getProfile', { schema: { body: tokenBodySchema } }, async (request, reply) => {
    const session = await requireGameSession(request, reply, db);
    if (!session) return;
    await ensureCardStorage(db, session.cardId);
    const rows = await db
      .select()
      .from(gameProfiles)
      .where(eq(gameProfiles.cardId, session.cardId))
      .limit(1);
    const profile = rows[0];
    const data = profile
      ? profileFromRow(profile)
      : {
          ...DEFAULT_GAME_PROFILE,
          chatIds: [...DEFAULT_GAME_PROFILE.chatIds],
        };
    return {
      result: GAME_RESULT_OK,
      ...data,
      setupRequired: !profile?.setupComplete,
      setupComplete: profile?.setupComplete === true,
    };
  });

  app.post(
    '/1/hitomiri/setupProfile',
    {
      schema: { body: setupProfileSchema },
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof setupProfileSchema>;
      const cardUid = normalizeCardUid(body.card_uid);
      if (!cardUid || body.data.setupComplete !== true) {
        return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      }
      const name = normalizeProfileName(body.data.playerName);
      if (!name) return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);

      const result = await db.transaction(async (tx) => {
        let card = (
          await tx.select().from(cards).where(eq(cards.cardUid, cardUid)).limit(1)
        )[0];
        if (card?.disabledAt) return { result: GAME_RESULT_CARD_DISABLED };

        let existing = card
          ? (
              await tx
                .select()
                .from(gameProfiles)
                .where(eq(gameProfiles.cardId, card.id))
                .limit(1)
            )[0]
          : undefined;
        if (existing?.setupComplete === true) {
          return { result: GAME_RESULT_CARD_DUP_LOGIN };
        }

        if (!card) {
          card = (
            await tx
              .insert(cards)
              .values({ cardUid })
              .onConflictDoNothing({ target: cards.cardUid })
              .returning()
          )[0];
        }
        if (!card) {
          card = (
            await tx.select().from(cards).where(eq(cards.cardUid, cardUid)).limit(1)
          )[0];
          if (!card) return { result: GAME_RESULT_BAD };
          if (card.disabledAt) return { result: GAME_RESULT_CARD_DISABLED };
          existing = (
            await tx
              .select()
              .from(gameProfiles)
              .where(eq(gameProfiles.cardId, card.id))
              .limit(1)
          )[0];
          if (existing?.setupComplete === true) {
            return { result: GAME_RESULT_CARD_DUP_LOGIN };
          }
        }

        const profileValues = {
          ...defaultGameProfileValues(card.id),
          ...(existing ? profileFromRow(existing) : {}),
          ...(body.data as GameProfilePatch),
          playerName: name,
          playerLevel: body.data.playerLevel ?? existing?.playerLevel ?? 1,
          playerRating: body.data.playerRating ?? existing?.playerRating ?? 0,
          playerMaxRating: body.data.playerMaxRating ?? existing?.playerMaxRating ?? 0,
          setupComplete: true,
        };
        await tx
          .insert(gameProfiles)
          .values({ ...profileValues, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: gameProfiles.cardId,
            set: { ...profileValues, updatedAt: new Date() },
          });
        await tx.insert(gameOptions).values(defaultGameOptionsValues(card.id)).onConflictDoNothing();
        const session = await issueGameSession(tx, card.id, config.gameSessionTtlSeconds);
        await recordAudit(tx, {
          actorType: 'game_card',
          actorId: card.id,
          cardId: card.id,
          eventType: existing ? 'profile_created' : 'card_created',
        });
        return {
          result: GAME_RESULT_OK,
          token: session.token,
          user_id: card.id,
          card_id: card.id,
          card_uid: cardUid,
          expires_at: session.expiresAt.toISOString(),
        };
      });
      return result;
    },
  );

  app.post(
    '/1/hitomiri/setProfile',
    { schema: { body: profileBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      const body = request.body as Static<typeof profileBodySchema>;
      const rows = await db
        .select()
        .from(gameProfiles)
        .where(eq(gameProfiles.cardId, session.cardId))
        .limit(1);
      const existing = rows[0];
      const requestedComplete = body.data.setupComplete === true;
      const requestedName = body.data.playerName ?? existing?.playerName;
      const name = normalizeProfileName(requestedName);
      const nextComplete = requestedComplete || existing?.setupComplete === true;
      if (!nextComplete || !name) return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      const values = {
        ...profileUpdateValues(body.data as GameProfilePatch),
        playerName: name,
        setupComplete: true,
      };
      await db
        .insert(gameProfiles)
        .values({
          ...defaultGameProfileValues(session.cardId),
          ...values,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: gameProfiles.cardId,
          set: values,
        });
      await recordAudit(db, {
        actorType: 'game_card',
        actorId: session.cardId,
        cardId: session.cardId,
        eventType: existing?.setupComplete ? 'profile_updated' : 'profile_created',
      });
      return { result: GAME_RESULT_OK };
    },
  );

  app.post('/1/hitomiri/getOptions', { schema: { body: tokenBodySchema } }, async (request, reply) => {
    const session = await requireGameSession(request, reply, db);
    if (!session) return;
    const rows = await db
      .select()
      .from(gameOptions)
      .where(eq(gameOptions.cardId, session.cardId))
      .limit(1);
    return {
      result: GAME_RESULT_OK,
      ...(rows[0] ? optionsFromRow(rows[0]) : DEFAULT_GAME_OPTIONS),
    };
  });

  app.post(
    '/1/hitomiri/setOptions',
    { schema: { body: optionsBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      if (!(await profileIsComplete(db, session.cardId))) {
        return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      }
      const body = request.body as Static<typeof optionsBodySchema>;
      const values = optionsUpdateValues(body.data as GameOptionsPatch);
      await db
        .insert(gameOptions)
        .values({
          ...defaultGameOptionsValues(session.cardId),
          ...values,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: gameOptions.cardId,
          set: values,
        });
      return { result: GAME_RESULT_OK };
    },
  );

  app.post('/1/hitomiri/getRecords', { schema: { body: tokenBodySchema } }, async (request, reply) => {
    const session = await requireGameSession(request, reply, db);
    if (!session) return;
    const rows = await db
      .select()
      .from(musicRecords)
      .where(eq(musicRecords.cardId, session.cardId))
      .orderBy(asc(musicRecords.musicId), asc(musicRecords.musicDiff));
    return {
      result: GAME_RESULT_OK,
      table: rows.map((row) => ({
        musicId: row.musicId,
        musicTitle: row.musicTitle,
        musicDiff: row.musicDiff,
        score: row.score,
        grade: row.grade,
        flags: row.flags,
        chartConstant: row.chartConstant,
        maxCombo: row.maxCombo,
        justiceCircleCount: row.justiceCircleCount,
        justiceCount: row.justiceCount,
        attackCount: row.attackCount,
        missCount: row.missCount,
        tapCompletion: row.tapCompletion,
        holdCompletion: row.holdCompletion,
        slideCompletion: row.slideCompletion,
        airCompletion: row.airCompletion,
        flickCompletion: row.flickCompletion,
        playCount: row.playCount,
        updatedAt: row.updatedAt.getTime(),
      })),
    };
  });

  app.post(
    '/1/hitomiri/setRecord',
    { schema: { body: recordBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      if (!(await profileIsComplete(db, session.cardId))) {
        return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      }
      const body = request.body as Static<typeof recordBodySchema>;
      const data = body.data;
      const score = numberValue(data.score);
      const flags = numberValue(data.flags) >>> 0;
      const playCount = numberValue(data.playCount);
      const updatedAt = toDate(data.updatedAt);
      if (typeof data.musicId === 'string') {
        const attempt = parseMusicAttempt(data);
        if (!attempt) return gameError(reply, GAME_RESULT_BAD);
        const submittedStats = clientPlayerStats(data);
        if (!submittedStats) return gameError(reply, GAME_RESULT_BAD);
        const transactionResult = await db.transaction(async (tx) => {
          const writeResult = await writeMusicAttempt(tx, session.cardId, attempt);
          if (Object.keys(submittedStats).length > 0) {
            await tx
              .update(gameProfiles)
              .set(clientStatsUpdateValues(submittedStats))
              .where(eq(gameProfiles.cardId, session.cardId));
          }
          const profile = (
            await tx
              .select()
              .from(gameProfiles)
              .where(eq(gameProfiles.cardId, session.cardId))
              .limit(1)
          )[0];
          return {
            writeResult,
            stats: { ...profileStatsFromRow(profile), ...submittedStats },
          };
        });
        return {
          result: GAME_RESULT_OK,
          musicId: attempt.musicId,
          playId: attempt.playId,
          duplicate: transactionResult.writeResult.duplicate,
          isNewRecord: transactionResult.writeResult.isNewRecord,
          ...transactionResult.stats,
        };
      }
      if (typeof data.courseId === 'string') {
        const courseId = data.courseId;
        const existing = await db
          .select()
          .from(courseRecords)
          .where(and(eq(courseRecords.cardId, session.cardId), eq(courseRecords.courseId, courseId)))
          .limit(1);
        const merged = mergeRecord(
          existing[0]
            ? {
                score: existing[0].score,
                flags: existing[0].flags,
                playCount: existing[0].playCount,
                updatedAt: existing[0].updatedAt,
              }
            : null,
          { score, flags, playCount, updatedAt },
        );
        await db
          .insert(courseRecords)
          .values({
            cardId: session.cardId,
            courseId,
            score: merged.score,
            flags: merged.flags,
            playCount: merged.playCount,
            updatedAt: toDate(merged.updatedAt),
          })
          .onConflictDoUpdate({
            target: [courseRecords.cardId, courseRecords.courseId],
            set: {
              score: merged.score,
              flags: merged.flags,
              playCount: merged.playCount,
              updatedAt: toDate(merged.updatedAt),
            },
          });
        return { result: GAME_RESULT_OK, courseId };
      }
      return gameError(reply, GAME_RESULT_BAD);
    },
  );

  app.post(
    '/1/hitomiri/getCourseRecords',
    { schema: { body: tokenBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      const rows = await db
        .select()
        .from(courseRecords)
        .where(eq(courseRecords.cardId, session.cardId))
        .orderBy(asc(courseRecords.courseId));
      return {
        result: GAME_RESULT_OK,
        table: rows.map((row) => ({
          courseId: row.courseId,
          score: row.score,
          flags: row.flags,
          playCount: row.playCount,
          updatedAt: row.updatedAt.getTime(),
        })),
      };
    },
  );

  app.post(
    '/1/hitomiri/setCourseRecord',
    { schema: { body: courseRecordSchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      if (!(await profileIsComplete(db, session.cardId))) {
        return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      }
      const body = request.body as Static<typeof courseRecordSchema>;
      const trackCount = Math.max(1, numberValue(body.trackCount));
      if (body.tracks.length !== trackCount) return gameError(reply, GAME_RESULT_BAD);
      const attempts = body.tracks
        .map((track, index) =>
          parseMusicAttempt(track, {
            courseId: body.courseId,
            courseTrackIndex: index,
            courseTrackCount: trackCount,
          }),
        )
        .filter((attempt): attempt is MusicAttemptInput => attempt !== null);
      if (attempts.length !== trackCount) return gameError(reply, GAME_RESULT_BAD);
      const firstAttempt = attempts[0];
      const lastAttempt = attempts[attempts.length - 1];
      if (!firstAttempt || !lastAttempt) return gameError(reply, GAME_RESULT_BAD);
      const submittedStats = clientPlayerStats(body);
      if (!submittedStats) return gameError(reply, GAME_RESULT_BAD);

      const transactionResult = await db.transaction(async (tx) => {
        const results = [];
        let courseScore = 0;
        let courseFlags = firstAttempt.flags;
        for (const attempt of attempts) {
          const result = await writeMusicAttempt(tx, session.cardId, attempt);
          results.push({
            playId: attempt.playId,
            musicId: attempt.musicId,
            musicDiff: attempt.musicDiff,
            isNewRecord: result.isNewRecord,
            duplicate: result.duplicate,
          });
          courseScore += attempt.score;
          courseFlags &= attempt.flags;
        }
        const existing = (
          await tx
            .select()
            .from(courseRecords)
            .where(
              and(
                eq(courseRecords.cardId, session.cardId),
                eq(courseRecords.courseId, body.courseId),
              ),
            )
            .limit(1)
        )[0];
        const merged = mergeRecord(
          existing
            ? {
                score: existing.score,
                flags: existing.flags,
                playCount: existing.playCount,
                updatedAt: existing.updatedAt,
              }
            : null,
          {
            score: courseScore,
            flags: courseFlags,
            playCount: (existing?.playCount ?? 0) + 1,
            updatedAt: lastAttempt.playedAt,
          },
        );
        await tx
          .insert(courseRecords)
          .values({
            cardId: session.cardId,
            courseId: body.courseId,
            score: merged.score,
            flags: merged.flags,
            playCount: merged.playCount,
            updatedAt: toDate(merged.updatedAt),
          })
          .onConflictDoUpdate({
            target: [courseRecords.cardId, courseRecords.courseId],
            set: {
              score: merged.score,
              flags: merged.flags,
              playCount: merged.playCount,
              updatedAt: toDate(merged.updatedAt),
            },
          });
        if (Object.keys(submittedStats).length > 0) {
          await tx
            .update(gameProfiles)
            .set(clientStatsUpdateValues(submittedStats))
            .where(eq(gameProfiles.cardId, session.cardId));
        }
        const profile = (
          await tx
            .select()
            .from(gameProfiles)
            .where(eq(gameProfiles.cardId, session.cardId))
            .limit(1)
        )[0];
        return {
          trackResults: results,
          stats: { ...profileStatsFromRow(profile), ...submittedStats },
        };
      });
      return {
        result: GAME_RESULT_OK,
        courseId: body.courseId,
        tracks: transactionResult.trackResults,
        ...transactionResult.stats,
      };
    },
  );

  app.post(
    '/1/hitomiri/syncChartConstants',
    { schema: { body: syncChartConstantsSchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      const body = request.body as Static<typeof syncChartConstantsSchema>;
      const entries: ChartConstantInput[] = body.data;
      const updated = await db.transaction((tx) =>
        syncChartConstants(tx, session.cardId, entries),
      );
      return { result: GAME_RESULT_OK, updated };
    },
  );

  app.post(
    '/1/hitomiri/getCharaStates',
    { schema: { body: tokenBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      const rows = await db
        .select()
        .from(characterStates)
        .where(eq(characterStates.cardId, session.cardId))
        .orderBy(asc(characterStates.charaId));
      return {
        result: GAME_RESULT_OK,
        table: rows.map((row) => ({
          charaId: row.charaId,
          rank: row.rank,
          exp: row.exp,
          skillId: row.skillId,
          transIdx: row.transIdx,
          updatedAt: row.updatedAt.getTime(),
        })),
      };
    },
  );

  app.post(
    '/1/hitomiri/setCharaState',
    { schema: { body: charaBodySchema } },
    async (request, reply) => {
      const session = await requireGameSession(request, reply, db);
      if (!session) return;
      if (!(await profileIsComplete(db, session.cardId))) {
        return gameError(reply, GAME_RESULT_PROFILE_INCOMPLETE);
      }
      const body = request.body as Static<typeof charaBodySchema>;
      const charaId = body.data.charaId;
      if (typeof charaId !== 'string' || charaId.length === 0) return gameError(reply, GAME_RESULT_BAD);
      const rank = numberValue(body.data.rank);
      const exp = numberValue(body.data.exp);
      const skillId = typeof body.data.skillId === 'string' ? body.data.skillId : '';
      const transIdx = numberValue(body.data.transIdx);
      await db
        .insert(characterStates)
        .values({
          cardId: session.cardId,
          charaId,
          rank,
          exp,
          skillId,
          transIdx,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [characterStates.cardId, characterStates.charaId],
          set: {
            rank,
            exp,
            skillId,
            transIdx,
            updatedAt: new Date(),
          },
        });
      return { result: GAME_RESULT_OK, charaId };
    },
  );
}
