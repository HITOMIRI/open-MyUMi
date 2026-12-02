import type { ApiActor } from './lib/api-log.js';

declare module 'fastify' {
  interface FastifyRequest {
    umgApiStartedAt?: Date;
    umgApiStartedHr?: bigint;
    umgActor?: ApiActor;
    umgResponseHeaders?: Record<string, unknown>;
    umgResponseBody?: unknown;
    umgErrorCode?: string;
  }
}

export {};
