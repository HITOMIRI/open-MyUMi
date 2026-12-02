import type { FastifyInstance } from 'fastify';
import { sql } from 'drizzle-orm';

import type { AppDatabase } from '../db/client.js';

export async function registerHealthRoutes(app: FastifyInstance, db: AppDatabase): Promise<void> {
  app.get('/api/v1/health', async () => ({
    ok: true,
    service: 'myumi',
    time: new Date().toISOString(),
  }));

  app.get('/api/v1/ready', async (_request, reply) => {
    try {
      await db.execute(sql`select 1`);
      return { ok: true };
    } catch (error) {
      return reply.status(503).send({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
}
