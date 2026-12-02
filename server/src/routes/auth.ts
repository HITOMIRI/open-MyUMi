import { and, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import { emailTokens, webUsers } from '../db/schema.js';
import type { EmailService } from '../lib/email.js';
import { createOpaqueToken, hashPassword, hashToken, normalizeEmail, verifyPassword } from '../lib/crypto.js';
import { badRequest, unauthorized } from '../lib/errors.js';
import {
  clearSessionCookie,
  createWebSession,
  getWebUserFromRequest,
  requireWebUser,
  revokeWebSession,
  setSessionCookie,
} from '../lib/web-auth.js';
import { recordAudit } from '../lib/audit.js';

const credentialsSchema = Type.Object({
  email: Type.String({ minLength: 3, maxLength: 320 }),
  password: Type.String({ minLength: 8, maxLength: 128 }),
});

const tokenSchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
});

const resetSchema = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 256 }),
  password: Type.String({ minLength: 8, maxLength: 128 }),
});

function validateEmail(email: string): string {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw badRequest('invalid_email', '邮箱格式不正确');
  }
  return normalized;
}

async function issueEmailToken(
  db: AppDatabase,
  userId: string,
  kind: 'verify' | 'reset',
  ttlSeconds: number,
): Promise<string> {
  const token = createOpaqueToken();
  await db
    .delete(emailTokens)
    .where(and(eq(emailTokens.userId, userId), eq(emailTokens.kind, kind), isNull(emailTokens.consumedAt)));
  await db.insert(emailTokens).values({
    userId,
    kind,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + ttlSeconds * 1000),
  });
  return token;
}

async function consumeToken(
  db: AppDatabase,
  token: string,
  kind: 'verify' | 'reset',
): Promise<string | null> {
  const rows = await db
    .update(emailTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(emailTokens.tokenHash, hashToken(token)),
        eq(emailTokens.kind, kind),
        isNull(emailTokens.consumedAt),
        gt(emailTokens.expiresAt, new Date()),
      ),
    )
    .returning();
  return rows[0]?.userId ?? null;
}

export async function registerAuthRoutes(
  app: FastifyInstance,
  options: {
    db: AppDatabase;
    config: ServerConfig;
    email: EmailService;
  },
): Promise<void> {
  const { db, config, email } = options;

  app.post(
    '/api/v1/auth/register',
    {
      schema: { body: credentialsSchema },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof credentialsSchema>;
      const emailAddress = validateEmail(body.email);
      const existing = await db
        .select({ id: webUsers.id, emailVerifiedAt: webUsers.emailVerifiedAt })
        .from(webUsers)
        .where(eq(webUsers.email, emailAddress))
        .limit(1);

      let userId = existing[0]?.id;
      if (!userId) {
        const inserted = await db
          .insert(webUsers)
          .values({
            email: emailAddress,
            passwordHash: await hashPassword(body.password),
          })
          .onConflictDoNothing({ target: webUsers.email })
          .returning();
        userId = inserted[0]?.id;
        if (!userId) {
          const raced = await db
            .select({ id: webUsers.id, emailVerifiedAt: webUsers.emailVerifiedAt })
            .from(webUsers)
            .where(eq(webUsers.email, emailAddress))
            .limit(1);
          userId = raced[0]?.id;
          if (raced[0]) existing[0] = raced[0];
        }
      }

      if (!userId) throw new Error('failed to create user');
      request.umgActor = { type: 'web_user', id: userId };
      if (!existing[0]?.emailVerifiedAt) {
        const token = await issueEmailToken(db, userId, 'verify', config.emailTokenTtlSeconds);
        await email.sendVerification(emailAddress, token);
      }
      return reply.status(202).send({ ok: true });
    },
  );

  app.post(
    '/api/v1/auth/verify-email',
    {
      schema: { body: tokenSchema },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof tokenSchema>;
      const userId = await consumeToken(db, body.token, 'verify');
      if (!userId) throw badRequest('invalid_token', '验证链接无效或已过期');
      request.umgActor = { type: 'web_user', id: userId };
      await db
        .update(webUsers)
        .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
        .where(eq(webUsers.id, userId));
      return { ok: true };
    },
  );

  app.post(
    '/api/v1/auth/login',
    {
      schema: { body: credentialsSchema },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = request.body as Static<typeof credentialsSchema>;
      const emailAddress = validateEmail(body.email);
      const rows = await db.select().from(webUsers).where(eq(webUsers.email, emailAddress)).limit(1);
      const user = rows[0];
      if (!user || !(await verifyPassword(user.passwordHash, body.password))) {
        throw unauthorized('邮箱或密码错误');
      }
      if (!user.emailVerifiedAt) {
        throw unauthorized('请先完成邮箱验证');
      }
      if (user.status !== 'active') {
        throw unauthorized('账号不可用');
      }
      const session = await createWebSession(db, user.id, config.sessionTtlSeconds);
      request.umgActor = { type: 'web_user', id: user.id, role: user.role };
      setSessionCookie(reply, config, session.token, session.expiresAt);
      await recordAudit(db, {
        actorType: 'web_user',
        actorId: user.id,
        eventType: 'web_login',
      });
      return {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        },
      };
    },
  );

  app.post('/api/v1/auth/logout', async (request, reply) => {
    await revokeWebSession(request, reply, db, config);
    return { ok: true };
  });

  app.get('/api/v1/me', async (request) => {
    const user = await requireWebUser(request, db, config.sessionCookieName);
    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  });

  app.post(
    '/api/v1/auth/forgot-password',
    {
      schema: { body: Type.Object({ email: Type.String({ minLength: 3, maxLength: 320 }) }) },
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request) => {
      const body = request.body as { email: string };
      const emailAddress = validateEmail(body.email);
      const rows = await db
        .select({ id: webUsers.id, status: webUsers.status })
        .from(webUsers)
        .where(eq(webUsers.email, emailAddress))
        .limit(1);
      const user = rows[0];
      if (user && user.status === 'active') {
        request.umgActor = { type: 'web_user', id: user.id };
        const token = await issueEmailToken(db, user.id, 'reset', config.emailTokenTtlSeconds);
        await email.sendPasswordReset(emailAddress, token);
      }
      return { ok: true };
    },
  );

  app.post(
    '/api/v1/auth/reset-password',
    {
      schema: { body: resetSchema },
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (request) => {
      const body = request.body as Static<typeof resetSchema>;
      const userId = await consumeToken(db, body.token, 'reset');
      if (!userId) throw badRequest('invalid_token', '重置链接无效或已过期');
      request.umgActor = { type: 'web_user', id: userId };
      await db
        .update(webUsers)
        .set({
          passwordHash: await hashPassword(body.password),
          updatedAt: new Date(),
        })
        .where(eq(webUsers.id, userId));
      return { ok: true };
    },
  );

  app.get('/api/v1/auth/session', async (request, reply) => {
    const user = await getWebUserFromRequest(request, db, config.sessionCookieName);
    if (!user) {
      clearSessionCookie(reply, config);
      return reply.status(401).send({ error: { code: 'unauthorized', message: '未登录' } });
    }
    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  });
}
