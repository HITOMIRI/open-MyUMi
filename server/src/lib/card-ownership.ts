import { and, eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import { cards } from '../db/schema.js';
import { badRequest, notFound } from '../lib/errors.js';
import { requireWebUser } from '../lib/web-auth.js';

/**
 * Web 端按卡片查询的统一入口: 必须登录, 且卡片属于当前 web 用户.
 * 不存在 / 非本人统一 404, 不泄露卡号是否已注册.
 */
export async function requireOwnedCard(
  request: FastifyRequest,
  db: AppDatabase,
  config: ServerConfig,
): Promise<{ cardId: string }> {
  const user = await requireWebUser(request, db, config.sessionCookieName);
  const cardId = (request.params as { cardId?: string }).cardId;
  if (!cardId) throw badRequest('invalid_card', '卡片 ID 无效');
  const card = (
    await db
      .select({ id: cards.id })
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.ownerUserId, user.id)))
      .limit(1)
  )[0];
  if (!card) throw notFound('卡片不存在');
  return { cardId: card.id };
}
