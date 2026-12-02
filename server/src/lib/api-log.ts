import type { FastifyBaseLogger } from 'fastify';

import type { AppDatabase } from '../db/client.js';
import { apiRequestLogs } from '../db/schema.js';
import { redactLogValue } from './log-redact.js';

const FLUSH_INTERVAL_MS = 250;
const FLUSH_BATCH_SIZE = 100;
const MAX_QUEUE_SIZE = 10_000;

export interface ApiActor {
  type: string;
  id?: string | null;
  role?: string;
}

export interface ApiLogInput {
  requestId: string;
  method: string;
  route: string;
  path: string;
  statusCode: number;
  durationMs: number;
  actor: ApiActor;
  clientIp: string;
  userAgent: string;
  requestSize: number;
  responseSize: number;
  errorCode?: string | null;
  requestHeaders: unknown;
  requestQuery: unknown;
  requestBody: unknown;
  responseHeaders: unknown;
  responseBody: unknown;
  startedAt: Date;
  completedAt: Date;
}

export function shouldLogApiRequest(url: string): boolean {
  const path = String(url || '').split('?')[0] ?? '';
  return path.startsWith('/api/') || path.startsWith('/1/');
}

function sizeOfJson(value: unknown): number {
  if (value === undefined) return 0;
  try {
    return Buffer.byteLength(JSON.stringify(value));
  } catch (e) {
    return 0;
  }
}

export function apiLogValues(input: ApiLogInput) {
  const requestBody = redactLogValue(input.requestBody);
  const responseBody = redactLogValue(input.responseBody);
  return {
    requestId: input.requestId,
    method: input.method,
    route: input.route,
    path: input.path,
    statusCode: input.statusCode,
    durationMs: input.durationMs,
    actorType: input.actor.type,
    actorId: input.actor.id ?? null,
    clientIp: input.clientIp,
    userAgent: input.userAgent,
    requestSize: input.requestSize || sizeOfJson(requestBody),
    responseSize: input.responseSize || sizeOfJson(responseBody),
    errorCode: input.errorCode ?? null,
    requestHeaders: redactLogValue(input.requestHeaders) as Record<string, unknown>,
    requestQuery: redactLogValue(input.requestQuery) as Record<string, unknown>,
    requestBody,
    responseHeaders: redactLogValue(input.responseHeaders) as Record<string, unknown>,
    responseBody,
    startedAt: input.startedAt,
    completedAt: input.completedAt,
  };
}

export class ApiRequestLogWriter {
  private readonly queue: ReturnType<typeof apiLogValues>[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> | null = null;
  private closed = false;

  constructor(
    private readonly db: AppDatabase,
    private readonly logger: FastifyBaseLogger,
  ) {}

  async enqueue(values: ReturnType<typeof apiLogValues>): Promise<void> {
    if (this.closed) return;
    if (this.queue.length >= MAX_QUEUE_SIZE) await this.flush();
    this.queue.push(values);
    if (this.queue.length >= FLUSH_BATCH_SIZE) {
      await this.flush();
      return;
    }
    if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.flush();
      }, FLUSH_INTERVAL_MS);
      this.timer.unref?.();
    }
  }

  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    this.flushing = this.drain().finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  private async drain(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    while (this.queue.length > 0) {
      const batch = this.queue.splice(0, FLUSH_BATCH_SIZE);
      try {
        await this.db.insert(apiRequestLogs).values(batch);
      } catch (error) {
        this.logger.error(
          { err: error, count: batch.length, event: 'api_log_write_failed' },
          'api_request_log_write_failed',
        );
      }
    }
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.flush();
  }
}
