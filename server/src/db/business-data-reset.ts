import { sql } from 'drizzle-orm';

import type { AppDatabase } from './client.js';

const BUSINESS_TABLES = [
  'web_sessions',
  'email_tokens',
  'qr_login_tokens',
  'game_sessions',
  'audit_events',
  'music_play_records',
  'music_records',
  'course_records',
  'character_states',
  'game_options',
  'game_profiles',
  'cards',
  'web_users',
] as const;

export async function resetBusinessData(db: AppDatabase): Promise<void> {
  await db.execute(
    sql.raw(`TRUNCATE TABLE ${BUSINESS_TABLES.join(', ')} RESTART IDENTITY CASCADE`),
  );
}
