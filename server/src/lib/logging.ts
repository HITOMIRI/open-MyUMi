import pino, { type LoggerOptions } from 'pino';

import type { ServerConfig } from '../config.js';

export function createLoggerOptions(config: ServerConfig): LoggerOptions {
  const options: LoggerOptions = {
    level: config.logLevel,
    base: null,
    timestamp: pino.stdTimeFunctions.isoTime,
    serializers: {
      req(request: {
        method?: string;
        url?: string;
        ip?: string;
        socket?: { remotePort?: number };
      }) {
        return {
          method: request.method,
          url: String(request.url ?? '').split('?')[0],
          remoteAddress: request.ip,
          remotePort: request.socket?.remotePort,
        };
      },
      res(reply: { statusCode?: number }) {
        return { statusCode: reply.statusCode };
      },
    },
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'res.headers["set-cookie"]',
      ],
      censor: '[REDACTED]',
    },
  };

  if (config.logFormat === 'pretty') {
    options.transport = {
      target: 'pino-pretty',
      options: {
        colorize: config.nodeEnv !== 'production',
        translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
        ignore: 'pid,hostname',
        singleLine: true,
        errorLikeObjectKeys: ['err', 'error'],
        errorProps: 'message,stack',
      },
    };
  }
  return options;
}

export function createLogger(config: ServerConfig) {
  return pino(createLoggerOptions(config));
}
