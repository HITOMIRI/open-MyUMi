export interface ServerConfig {
  nodeEnv: string;
  host: string;
  port: number;
  databaseUrl: string;
  databaseDriver: 'postgres' | 'pglite';
  pgliteDataDir: string;
  appOrigin: string;
  gameAllowedOrigins: string[];
  publicBaseUrl: string;
  sessionCookieName: string;
  sessionTtlSeconds: number;
  gameSessionTtlSeconds: number;
  qrTtlSeconds: number;
  emailTokenTtlSeconds: number;
  smtpUrl: string;
  smtpFrom: string;
  trustProxy: boolean;
  logLevel: string;
  logFormat: 'pretty' | 'json';
}

const DEFAULT_GAME_ORIGINS = [
  'http://127.0.0.1:1430',
  'http://localhost:1430',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'tauri://localhost',
  'http://umg.localhost',
];

function numberFromEnv(name: string, fallback: number, env: NodeJS.ProcessEnv = process.env): number {
  const value = Number(env[name]);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

function booleanFromEnv(
  name: string,
  fallback: boolean,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const value = env[name];
  if (value === undefined) return fallback;
  return value === '1' || value.toLowerCase() === 'true';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const configuredGameOrigins = (env.GAME_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const gameOrigins =
    nodeEnv === 'production'
      ? configuredGameOrigins.length
        ? configuredGameOrigins
        : DEFAULT_GAME_ORIGINS
      : Array.from(new Set([...DEFAULT_GAME_ORIGINS, ...configuredGameOrigins]));

  return {
    nodeEnv,
    host: env.HOST ?? '127.0.0.1',
    port: numberFromEnv('PORT', 3210, env),
    databaseUrl: env.DATABASE_URL ?? 'postgres://myumi:myumi@127.0.0.1:5432/myumi',
    databaseDriver: env.DATABASE_DRIVER === 'pglite' ? 'pglite' : 'postgres',
    pgliteDataDir: env.PGLITE_DATA_DIR ?? '.pglite',
    appOrigin: (env.APP_ORIGIN ?? 'http://127.0.0.1:5173').replace(/\/+$/, ''),
    gameAllowedOrigins: gameOrigins,
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? 'http://127.0.0.1:3210').replace(/\/+$/, ''),
    sessionCookieName: env.SESSION_COOKIE_NAME ?? 'myumi_session',
    sessionTtlSeconds: numberFromEnv('SESSION_TTL_SECONDS', 60 * 60 * 24 * 30, env),
    gameSessionTtlSeconds: numberFromEnv('GAME_SESSION_TTL_SECONDS', 60 * 60 * 24, env),
    qrTtlSeconds: numberFromEnv('QR_TTL_SECONDS', 120, env),
    emailTokenTtlSeconds: numberFromEnv('EMAIL_TOKEN_TTL_SECONDS', 60 * 30, env),
    smtpUrl: env.SMTP_URL ?? '',
    smtpFrom: env.SMTP_FROM ?? 'MyUMi <no-reply@example.com>',
    trustProxy: booleanFromEnv('TRUST_PROXY', false, env),
    logLevel: env.LOG_LEVEL ?? 'info',
    logFormat: env.LOG_FORMAT === 'json' ? 'json' : 'pretty',
  };
}
