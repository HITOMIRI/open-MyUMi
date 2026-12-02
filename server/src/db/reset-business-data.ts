import { createPostgresDatabase } from './client.js';
import { resetBusinessData } from './business-data-reset.js';
import { loadEnvironment } from '../load-env.js';

const confirmation = 'DELETE_ALL_BUSINESS_DATA';

async function main(): Promise<void> {
  loadEnvironment();
  if (process.env.MYUMI_ALLOW_BUSINESS_DATA_RESET !== confirmation) {
    throw new Error(
      `Refusing destructive reset. Set MYUMI_ALLOW_BUSINESS_DATA_RESET=${confirmation}.`,
    );
  }
  if (process.env.MYUMI_BACKUP_CONFIRMED !== '1') {
    throw new Error('Refusing destructive reset without MYUMI_BACKUP_CONFIRMED=1.');
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required.');

  const { client, db } = createPostgresDatabase(databaseUrl);
  try {
    await resetBusinessData(db);
    console.log('MyUMi business data reset complete.');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
