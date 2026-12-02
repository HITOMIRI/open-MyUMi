import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';

import type { ServerConfig } from '../config.js';
import type { AppDatabase } from '../db/client.js';
import { webSessions, webUsers } from '../db/schema.js';
import { createOpaqueToken, hashToken } from './crypto.js';
import { unauthorized } from './errors.js';

export interface WebUser {
  id: string;
  email: string;
  status: string;
  role: string;
  emailVerifiedAt: Date | null;
}

export async function createWebSession(
  db: AppDatabase,
  userId: string,
  ttlSeconds: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  await db.insert(webSessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

export async function getWebUserFromRequest(
  request: FastifyRequest,
  db: AppDatabase,
  cookieName = 'myumi_session',
): Promise<WebUser | null> {
  const token = request.cookies[cookieName];
  if (!token) return null;
  const rows = await db
    .select({
      id: webUsers.id,
      email: webUsers.email,
      status: webUsers.status,
      role: webUsers.role,
      emailVerifiedAt: webUsers.emailVerifiedAt,
    })
    .from(webSessions)
    .innerJoin(webUsers, eq(webUsers.id, webSessions.userId))
    .where(
      and(
        eq(webSessions.tokenHash, hashToken(token)),
        gt(webSessions.expiresAt, new Date()),
        eq(webUsers.status, 'active'),
      ),
    )
    .limit(1);
  const user = rows[0] ?? null;
  if (user) request.umgActor = { type: 'web_user', id: user.id, role: user.role };
  return user;
}

export async function requireWebUser(
  request: FastifyRequest,
  db: AppDatabase,
  cookieName = 'myumi_session',
): Promise<WebUser> {
  const user = await getWebUserFromRequest(request, db, cookieName);
  if (!user) throw unauthorized();
  return user;
}

export function setSessionCookie(
  reply: FastifyReply,
  config: ServerConfig,
  token: string,
  expiresAt: Date,
): void {
  reply.setCookie(config.sessionCookieName, token, {
    path: '/',
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    expires: expiresAt,
  });
}

export function clearSessionCookie(reply: FastifyReply, config: ServerConfig): void {
  reply.clearCookie(config.sessionCookieName, {
    path: '/',
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
  });
}

export async function revokeWebSession(
  request: FastifyRequest,
  reply: FastifyReply,
  db: AppDatabase,
  config: ServerConfig,
): Promise<void> {
  const token = request.cookies[config.sessionCookieName];
  if (token) {
    await db.delete(webSessions).where(eq(webSessions.tokenHash, hashToken(token)));
  }
  clearSessionCookie(reply, config);
}
