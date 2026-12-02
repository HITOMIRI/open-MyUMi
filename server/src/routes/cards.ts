import { and, desc, eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { buildQrPayload, cardUidDisplay, cardUidLabel, normalizeCardUid } from '@myumi/shared';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import { cards, qrLoginTokens } from '../db/schema.js';
import { recordAudit } from '../lib/audit.js';
import { createOpaqueToken, hashToken } from '../lib/crypto.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { requireWebUser } from '../lib/web-auth.js';

const addCardSchema = Type.Object({
  cardUid: Type.String({ minLength: 1, maxLength: 64 }),
  label: Type.Optional(Type.String({ maxLength: 64 })),
});

const patchCardSchema = Type.Object({
  label: Type.Optional(Type.String({ maxLength: 64 })),
  disabled: Type.Optional(Type.Boolean()),
});

const qrStatusSchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
});

function publicCard(card: {
  id: string;
  cardUid: string;
  label: string;
  disabledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: card.id,
    cardUid: card.cardUid,
    cardUidDisplay: cardUidDisplay(card.cardUid),
    label: card.label || cardUidLabel(card.cardUid),
    disabled: card.disabledAt !== null,
    createdAt: card.createdAt.toISOString(),
    updatedAt: card.updatedAt.toISOString(),
  };
}

export async function registerCardRoutes(
  app: FastifyInstance,
  options: {
    db: AppDatabase;
    config: ServerConfig;
  },
): Promise<void> {
  const { db, config } = options;

  app.get('/api/v1/cards', async (request) => {
    const user = await requireWebUser(request, db, config.sessionCookieName);
    const rows = await db
      .select()
      .from(cards)
      .where(eq(cards.ownerUserId, user.id))
      .orderBy(desc(cards.createdAt));
    return { cards: rows.map(publicCard) };
  });

  app.post(
    '/api/v1/cards',
    {
      schema: { body: addCardSchema },
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const user = await requireWebUser(request, db, config.sessionCookieName);
      const body = request.body as Static<typeof addCardSchema>;
      const cardUid = normalizeCardUid(body.cardUid);
      if (!cardUid) throw badRequest('invalid_card_uid', '卡号必须是 20 位十六进制字符');
      const label = (body.label ?? '').trim();

      const existing = await db.select().from(cards).where(eq(cards.cardUid, cardUid)).limit(1);
      let card = existing[0];
      if (card && card.ownerUserId && card.ownerUserId !== user.id) {
        throw conflict('card_already_owned', '该卡已由其他账号管理');
      }
      if (card && !card.ownerUserId) {
        const updated = await db
          .update(cards)
          .set({
            ownerUserId: user.id,
            label: label || card.label || cardUidLabel(cardUid),
            updatedAt: new Date(),
          })
          .where(and(eq(cards.id, card.id), isNull(cards.ownerUserId)))
          .returning();
        if (updated[0]) {
          card = updated[0];
        } else {
          const raced = await db.select().from(cards).where(eq(cards.id, card.id)).limit(1);
          card = raced[0] ?? card;
          if (card.ownerUserId && card.ownerUserId !== user.id) {
            throw conflict('card_already_owned', '该卡已由其他账号管理');
          }
        }
        await recordAudit(db, {
          actorType: 'web_user',
          actorId: user.id,
          cardId: card.id,
          eventType: 'card_claimed',
        });
      }
      if (!card) {
        const inserted = await db
          .insert(cards)
          .values({
            ownerUserId: user.id,
            cardUid,
            label: label || cardUidLabel(cardUid),
          })
          .onConflictDoNothing({ target: cards.cardUid })
          .returning();
        card = inserted[0];
        if (!card) {
          const raced = await db.select().from(cards).where(eq(cards.cardUid, cardUid)).limit(1);
          card = raced[0];
        }
        if (!card || (card.ownerUserId && card.ownerUserId !== user.id)) {
          throw conflict('card_already_owned', '该卡已由其他账号管理');
        }
        await recordAudit(db, {
          actorType: 'web_user',
          actorId: user.id,
          cardId: card.id,
          eventType: 'card_added',
        });
      }

      return reply.status(existing.length > 0 ? 200 : 201).send({ card: publicCard(card) });
    },
  );

  app.patch(
    '/api/v1/cards/:cardId',
    { schema: { body: patchCardSchema } },
    async (request) => {
      const user = await requireWebUser(request, db, config.sessionCookieName);
      const params = request.params as { cardId: string };
      const body = request.body as Static<typeof patchCardSchema>;
      const rows = await db
        .select()
        .from(cards)
        .where(and(eq(cards.id, params.cardId), eq(cards.ownerUserId, user.id)))
        .limit(1);
      const card = rows[0];
      if (!card) throw notFound('卡片不存在');
      const updated = await db
        .update(cards)
        .set({
          ...(body.label === undefined ? {} : { label: body.label.trim() }),
          ...(body.disabled === undefined ? {} : { disabledAt: body.disabled ? new Date() : null }),
          updatedAt: new Date(),
        })
        .where(eq(cards.id, card.id))
        .returning();
      await recordAudit(db, {
        actorType: 'web_user',
        actorId: user.id,
        cardId: card.id,
        eventType: body.disabled === undefined ? 'card_updated' : body.disabled ? 'card_disabled' : 'card_enabled',
      });
      return { card: publicCard(updated[0] ?? card) };
    },
  );

  app.delete('/api/v1/cards/:cardId', async (request) => {
    const user = await requireWebUser(request, db, config.sessionCookieName);
    const params = request.params as { cardId: string };
    const updated = await db
      .update(cards)
      .set({ disabledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(cards.id, params.cardId), eq(cards.ownerUserId, user.id)))
      .returning();
    const card = updated[0];
    if (!card) throw notFound('卡片不存在');
    await recordAudit(db, {
      actorType: 'web_user',
      actorId: user.id,
      cardId: card.id,
      eventType: 'card_disabled',
    });
    return { ok: true };
  });

  app.post(
    '/api/v1/cards/:cardId/login-qr',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (request) => {
      const user = await requireWebUser(request, db, config.sessionCookieName);
      const params = request.params as { cardId: string };
      const rows = await db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.id, params.cardId),
            eq(cards.ownerUserId, user.id),
            isNull(cards.disabledAt),
          ),
        )
        .limit(1);
      const card = rows[0];
      if (!card) throw notFound('卡片不存在或已停用');
      const token = createOpaqueToken();
      const expiresAt = new Date(Date.now() + config.qrTtlSeconds * 1000);
      await db.insert(qrLoginTokens).values({
        cardId: card.id,
        createdByUserId: user.id,
        tokenHash: hashToken(token),
        expiresAt,
      });
      await recordAudit(db, {
        actorType: 'web_user',
        actorId: user.id,
        cardId: card.id,
        eventType: 'qr_created',
      });
      return {
        payload: buildQrPayload(token),
        token,
        expiresAt: expiresAt.toISOString(),
        statusPath: `/api/v1/login-qr/status?token=${encodeURIComponent(token)}`,
      };
    },
  );

  app.get(
    '/api/v1/login-qr/status',
    { schema: { querystring: qrStatusSchema } },
    async (request) => {
      const query = request.query as Static<typeof qrStatusSchema>;
      const rows = await db
        .select({
          consumedAt: qrLoginTokens.consumedAt,
          expiresAt: qrLoginTokens.expiresAt,
        })
        .from(qrLoginTokens)
        .where(eq(qrLoginTokens.tokenHash, hashToken(query.token)))
        .limit(1);
      const token = rows[0];
      if (!token) return { status: 'invalid' };
      if (token.consumedAt) return { status: 'consumed' };
      if (token.expiresAt.getTime() <= Date.now()) return { status: 'expired' };
      return { status: 'pending', expiresAt: token.expiresAt.toISOString() };
    },
  );
}
