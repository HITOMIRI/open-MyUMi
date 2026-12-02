import { and, eq, gt, isNull } from 'drizzle-orm';

import type { AppDatabase } from '../db/client.js';
import { cards, gameSessions } from '../db/schema.js';
import { createOpaqueToken, hashToken } from './crypto.js';

export interface GameSessionContext {
  id: string;
  cardId: string;
}

export async function issueGameSession(
  db: Pick<AppDatabase, 'insert' | 'update'>,
  cardId: string,
  ttlSeconds: number,
): Promise<{ token: string; expiresAt: Date }> {
  await db
    .update(gameSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(gameSessions.cardId, cardId), isNull(gameSessions.revokedAt)));
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  await db.insert(gameSessions).values({
    cardId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

export async function authenticateGameToken(
  db: AppDatabase,
  token: unknown,
): Promise<GameSessionContext | null> {
  if (typeof token !== 'string') return null;
  const rows = await db
    .select({
      id: gameSessions.id,
      cardId: gameSessions.cardId,
      disabledAt: cards.disabledAt,
    })
    .from(gameSessions)
    .innerJoin(cards, eq(cards.id, gameSessions.cardId))
    .where(
      and(
        eq(gameSessions.tokenHash, hashToken(token)),
        isNull(gameSessions.revokedAt),
        gt(gameSessions.expiresAt, new Date()),
        isNull(cards.disabledAt),
      ),
    )
    .limit(1);
  const row = rows[0];
  return row ? { id: row.id, cardId: row.cardId } : null;
}
