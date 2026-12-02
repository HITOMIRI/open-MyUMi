import type { AppDatabase } from '../db/client.js';
import { auditEvents } from '../db/schema.js';

export async function recordAudit(
  db: Pick<AppDatabase, 'insert'>,
  input: {
    actorType: string;
    actorId?: string | null;
    cardId?: string | null;
    eventType: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  await db.insert(auditEvents).values({
    actorType: input.actorType,
    actorId: input.actorId ?? null,
    cardId: input.cardId ?? null,
    eventType: input.eventType,
    metadata: input.metadata ?? {},
  });
}
