import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createPostgresDatabase, type AppDatabase } from './db/client.js';
import { migratePglite } from './db/migrate-pglite.js';
import { createEmailService } from './lib/email.js';
import { createLogger } from './lib/logging.js';
import { loadEnvironment } from './load-env.js';

loadEnvironment();
const config = loadConfig();
let db: AppDatabase;
let closeDatabase: () => Promise<void>;

if (config.databaseDriver === 'pglite') {
  const [{ PGlite }, { drizzle }, schema] = await Promise.all([
    import('@electric-sql/pglite'),
    import('drizzle-orm/pglite'),
    import('./db/schema.js'),
  ]);
  const client = new PGlite(config.pgliteDataDir);
  await migratePglite(client);
  db = drizzle(client, { schema });
  closeDatabase = () => client.close();
} else {
  const { client, db: postgresDb } = createPostgresDatabase(config.databaseUrl);
  db = postgresDb;
  closeDatabase = () => client.end();
}

const logger = createLogger(config);
const email = createEmailService(config, logger);
const app = await buildApp({ config, db, email, logger });

const close = async () => {
  await app.close();
  await closeDatabase();
};

process.once('SIGINT', () => {
  void close().finally(() => process.exit(0));
});
process.once('SIGTERM', () => {
  void close().finally(() => process.exit(0));
});

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  await close();
  process.exit(1);
}
