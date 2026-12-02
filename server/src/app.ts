import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, {
  LogController,
  type FastifyBaseLogger,
  type FastifyInstance,
} from 'fastify';

import type { ServerConfig } from './config.js';
import type { AppDatabase } from './db/client.js';
import { AppError, forbidden, sendAppError } from './lib/errors.js';
import type { EmailService } from './lib/email.js';
import {
  ApiRequestLogWriter,
  apiLogValues,
  shouldLogApiRequest,
} from './lib/api-log.js';
import { createLogger } from './lib/logging.js';
import { redactLogValue } from './lib/log-redact.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerCardRecordRoutes } from './routes/card-records.js';
import { registerCardRoutes } from './routes/cards.js';
import { registerGameRoutes } from './routes/game.js';
import { registerHealthRoutes } from './routes/health.js';

export interface BuildAppOptions {
  config: ServerConfig;
  db: AppDatabase;
  email: EmailService;
  logger?: boolean | FastifyBaseLogger;
}

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, '');
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config, db, email } = options;
  const loggerInstance =
    options.logger === false
      ? null
      : options.logger === undefined || options.logger === true
        ? createLogger(config)
        : options.logger;
  const app = (
    loggerInstance === null
      ? Fastify({
          logger: false,
          trustProxy: config.trustProxy,
          genReqId: () => randomUUID(),
          logController: new LogController({ disableRequestLogging: true }),
        })
      : Fastify({
          loggerInstance: loggerInstance as FastifyBaseLogger,
          trustProxy: config.trustProxy,
          genReqId: () => randomUUID(),
          logController: new LogController({ disableRequestLogging: true }),
        })
  ) as FastifyInstance;
  const apiLogWriter = new ApiRequestLogWriter(db, app.log);

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => {
    if (!body) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(String(body)));
    } catch (error) {
      if (error instanceof Error) {
        (error as Error & { statusCode?: number }).statusCode = 400;
      }
      done(error as Error);
    }
  });

  await app.register(cookie);
  await app.register(cors, {
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = normalizeOrigin(origin);
      const allowed = new Set([config.appOrigin, ...config.gameAllowedOrigins]);
      callback(null, allowed.has(normalized));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-cli', 'X-cliver', 'X-clitest'],
    credentials: true,
    maxAge: 86400,
  });
  await app.register(rateLimit, {
    global: true,
    max: 240,
    timeWindow: '1 minute',
  });

  app.addHook('onRequest', async (request) => {
    if (shouldLogApiRequest(request.url)) {
      request.umgApiStartedAt = new Date();
      request.umgApiStartedHr = process.hrtime.bigint();
    }
    if (!request.url.startsWith('/api/v1/')) return;
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
    const origin = request.headers.origin;
    if (!origin) return;
    const normalized = normalizeOrigin(origin);
    const allowed = new Set([config.appOrigin, ...config.gameAllowedOrigins]);
    if (!allowed.has(normalized)) throw forbidden('Origin not allowed');
  });

  app.addHook('onSend', async (request, reply, payload) => {
    if (!shouldLogApiRequest(request.url)) return payload;
    request.umgResponseHeaders = reply.getHeaders() as Record<string, unknown>;
    if (typeof payload === 'string') {
      try {
        request.umgResponseBody = JSON.parse(payload);
      } catch (e) {
        request.umgResponseBody = payload;
      }
    } else if (Buffer.isBuffer(payload)) {
      request.umgResponseBody = payload.toString('utf8');
    } else {
      request.umgResponseBody = payload;
    }
    return payload;
  });

  app.addHook('onResponse', async (request, reply) => {
    if (!shouldLogApiRequest(request.url)) return;
    const startedAt = request.umgApiStartedAt ?? new Date();
    const startedHr = request.umgApiStartedHr ?? process.hrtime.bigint();
    const completedAt = new Date();
    const durationMs = Math.max(
      0,
      Math.round(Number(process.hrtime.bigint() - startedHr) / 1_000_000),
    );
    const requestSizeValue = Number(request.headers['content-length'] ?? 0);
    const responseSizeValue = Number(reply.getHeader('content-length') ?? 0);
    const actor = request.umgActor ?? { type: 'anonymous', id: null };
    const values = apiLogValues({
      requestId: String(request.id),
      method: request.method,
      route: request.routeOptions?.url ?? request.url.split('?')[0] ?? request.url,
      path: request.url.split('?')[0] ?? request.url,
      statusCode: reply.statusCode,
      durationMs,
      actor,
      clientIp: request.ip,
      userAgent: String(request.headers['user-agent'] ?? '').slice(0, 512),
      requestSize: Number.isFinite(requestSizeValue) ? requestSizeValue : 0,
      responseSize: Number.isFinite(responseSizeValue) ? responseSizeValue : 0,
      errorCode: request.umgErrorCode,
      requestHeaders: redactLogValue(request.headers),
      requestQuery: redactLogValue(request.query),
      requestBody: redactLogValue(request.body),
      responseHeaders: redactLogValue(request.umgResponseHeaders ?? {}),
      responseBody: redactLogValue(request.umgResponseBody),
      startedAt,
      completedAt,
    });
    request.log.info(
      {
        event: 'api_request',
        request_id: values.requestId,
        method: values.method,
        route: values.route,
        path: values.path,
        status_code: values.statusCode,
        duration_ms: values.durationMs,
        actor_type: values.actorType,
        actor_id: values.actorId,
        client_ip: values.clientIp,
        response_size: values.responseSize,
        error_code: values.errorCode,
      },
      'api_request',
    );
    await apiLogWriter.enqueue(values);
  });

  app.addHook('onClose', async () => {
    await apiLogWriter.close();
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) return sendAppError(error, request, reply);
    const fastifyError = error as {
      validation?: unknown;
      message?: string;
      statusCode?: number;
    };
    if (fastifyError.validation) {
      request.umgErrorCode = 'validation_error';
      return reply.status(400).send({
        error: {
          code: 'validation_error',
          message: fastifyError.message ?? 'Invalid request',
        },
      });
    }
    if (fastifyError.statusCode === 429) {
      request.umgErrorCode = 'rate_limited';
      return reply.status(429).send({
        error: {
          code: 'rate_limited',
          message: fastifyError.message ?? 'Too many requests',
        },
      });
    }
    if (
      typeof fastifyError.statusCode === 'number' &&
      fastifyError.statusCode >= 400 &&
      fastifyError.statusCode < 500
    ) {
      request.umgErrorCode = 'bad_request';
      return reply.status(fastifyError.statusCode).send({
        error: {
          code: 'bad_request',
          message: fastifyError.message ?? 'Invalid request',
        },
      });
    }
    request.log.error({ err: error }, 'unhandled request error');
    request.umgErrorCode = 'internal_error';
    return reply.status(500).send({
      error: {
        code: 'internal_error',
        message:
          config.nodeEnv === 'production'
            ? '服务器内部错误'
            : error instanceof Error
              ? error.message
              : String(error),
      },
    });
  });

  await registerHealthRoutes(app, db);
  await registerAuthRoutes(app, { db, config, email });
  await registerCardRoutes(app, { db, config });
  await registerCardRecordRoutes(app, { db, config });
  await registerGameRoutes(app, { db, config });

  const serverDir = path.dirname(fileURLToPath(import.meta.url));
  const webDist = path.resolve(serverDir, '../../web/dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
    });
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/') && !request.url.startsWith('/1/')) {
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({
        error: {
          code: 'not_found',
          message: 'Not found',
        },
      });
    });
  }

  return app;
}
