import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';

import { loadConfig } from '../config.js';
import { loadEnvironment } from '../load-env.js';
import { createPostgresDatabase } from './client.js';
import { migratePglite } from './migrate-pglite.js';

loadEnvironment();
const config = loadConfig();

if (config.databaseDriver === 'pglite') {
  const { PGlite } = await import('@electric-sql/pglite');
  const client = new PGlite(config.pgliteDataDir);
  try {
    await migratePglite(client);
    console.log('[myumi] PGlite migrations complete');
  } finally {
    await client.close();
  }
} else {
  const { client, db } = createPostgresDatabase(config.databaseUrl);
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)) });
    console.log('[myumi] PostgreSQL migrations complete');
  } finally {
    await client.end();
  }
}
