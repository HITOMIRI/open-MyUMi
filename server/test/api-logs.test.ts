import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { desc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
  const email: EmailService = {
    async sendVerification() {},
    async sendPasswordReset() {},
  };
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'unused',
    APP_ORIGIN: 'http://localhost:5173',
    PUBLIC_BASE_URL: 'http://localhost:3210',
  });
  const app = await buildApp({ config, db, email, logger: false });
  return { app, db, client };
}

describe('API request logs', () => {
  let context: Awaited<ReturnType<typeof createTestContext>>;

  beforeEach(async () => {
    context = await createTestContext();
  });

  afterEach(async () => {
    await context.app.close();
    await context.client.close();
  });

  it('persists redacted API request details before shutdown', async () => {
    const response = await context.app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-email?token=query-secret',
      payload: { token: 'body-secret-123456789' },
    });
    expect(response.statusCode).toBe(400);

    await new Promise((resolve) => setTimeout(resolve, 350));
    const logs = await context.db
      .select()
      .from(schema.apiRequestLogs)
      .orderBy(desc(schema.apiRequestLogs.completedAt));
    expect(logs).toHaveLength(1);
    const log = logs[0];
    expect(log?.route).toBe('/api/v1/auth/verify-email');
    expect(log?.path).toBe('/api/v1/auth/verify-email');
    expect(log?.statusCode).toBe(400);
    expect(log?.errorCode).toBe('invalid_token');
    expect(log?.requestQuery).toEqual({ token: '[REDACTED]' });
    expect(log?.requestBody).toEqual({ token: '[REDACTED]' });
    expect(log?.requestSize).toBeGreaterThan(0);
  });

  it('records game card actors and redacts card UIDs and tokens for game requests', async () => {
    const setup = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/setupProfile',
      payload: {
        card_uid: '0123456789ABCDEF0123',
        data: { setupComplete: true, playerName: 'Logger' },
      },
    });
    expect(setup.statusCode).toBe(200);
    const token = setup.json().token as string;
    const profile = await context.app.inject({
      method: 'POST',
      url: '/1/hitomiri/getProfile',
      payload: { token },
    });
    expect(profile.statusCode).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 350));
    const setupRows = await context.db
      .select()
      .from(schema.apiRequestLogs)
      .where(eq(schema.apiRequestLogs.route, '/1/hitomiri/setupProfile'));
    expect(setupRows.length).toBeGreaterThan(0);
    expect((setupRows[0]?.requestBody as Record<string, unknown>)?.card_uid).toBe('[REDACTED]');
    expect((setupRows[0]?.responseBody as Record<string, unknown>)?.token).toBe('[REDACTED]');

    const profileRows = await context.db
      .select()
      .from(schema.apiRequestLogs)
      .where(eq(schema.apiRequestLogs.route, '/1/hitomiri/getProfile'));
    expect(profileRows.length).toBeGreaterThan(0);
    expect(profileRows[0]?.actorType).toBe('game_card');
    expect((profileRows[0]?.requestBody as Record<string, unknown>)?.token).toBe('[REDACTED]');
  });
});
