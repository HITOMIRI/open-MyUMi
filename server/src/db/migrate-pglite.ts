import { fileURLToPath } from 'node:url';

import type { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import * as schema from './schema.js';

export async function migratePglite(client: PGlite): Promise<void> {
  // 使用 Drizzle 官方 tracked migrator：迁移只应用一次, 并支持 ALTER/RENAME,
  // 与生产 Postgres 路径保持一致。
  const db = drizzle(client, { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL('../../drizzle', import.meta.url)),
  });
}
