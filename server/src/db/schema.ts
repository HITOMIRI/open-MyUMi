import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const webUsers = pgTable(
  'web_users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    status: text('status').notNull().default('active'),
    role: text('role').notNull().default('user'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('web_users_email_unique').on(table.email)],
);

export const webSessions = pgTable(
  'web_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => webUsers.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('web_sessions_token_hash_unique').on(table.tokenHash),
    index('web_sessions_user_id_idx').on(table.userId),
  ],
);

export const emailTokens = pgTable(
  'email_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => webUsers.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('email_tokens_token_hash_unique').on(table.tokenHash),
    index('email_tokens_user_kind_idx').on(table.userId, table.kind),
  ],
);

export const cards = pgTable(
  'cards',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: uuid('owner_user_id').references(() => webUsers.id, { onDelete: 'set null' }),
    cardUid: varchar('card_uid', { length: 20 }).notNull(),
    label: text('label').notNull().default(''),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('cards_card_uid_unique').on(table.cardUid),
    index('cards_owner_user_id_idx').on(table.ownerUserId),
  ],
);

export const gameProfiles = pgTable(
  'game_profiles',
  {
    cardId: uuid('card_id')
      .primaryKey()
      .references(() => cards.id, { onDelete: 'cascade' }),
    setupComplete: boolean('setup_complete').notNull().default(false),
    targetVersion: integer('target_version').notNull().default(1101),
    termsAgreed: boolean('terms_agreed').notNull().default(false),
    playerName: text('player_name').notNull().default(''),
    playerLevel: integer('player_level').notNull().default(1),
    playerRating: integer('player_rating').notNull().default(0),
    playerMaxRating: integer('player_max_rating').notNull().default(0),
    charaId: text('chara_id').notNull().default('HITOMIRI/hitori'),
    charaTransIdx: integer('chara_trans_idx').notNull().default(0),
    nameplateId: text('nameplate_id').notNull().default('_0000000_sys_default'),
    titleId: text('title_id').notNull().default('s_00000000'),
    voiceId: text('voice_id').notNull().default('_0000000_sys_silence'),
    voiceLong: boolean('voice_long').notNull().default(false),
    readNewsIdx: integer('read_news_idx').notNull().default(0),
    lastMusicId: text('last_music_id').notNull().default(''),
    lastMusicDiff: integer('last_music_diff').notNull().default(0),
    lastActivePlayLevel: integer('last_active_play_level').notNull().default(0),
    lastActiveLevelSelect: boolean('last_active_level_select').notNull().default(false),
    lastActiveUltimaSelect: boolean('last_active_ultima_select').notNull().default(false),
    musicListSort: integer('music_list_sort').notNull().default(0),
    musicListSubSort: integer('music_list_sub_sort').notNull().default(0),
    musicListSortDir: integer('music_list_sort_dir').notNull().default(0),
    chatIds: integer('chat_ids')
      .array()
      .notNull()
      .default(sql`array_fill(0, ARRAY[20])`),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('game_profiles_player_level_positive', sql`${table.playerLevel} >= 1`),
    check('game_profiles_player_rating_nonnegative', sql`${table.playerRating} >= 0`),
    check('game_profiles_player_max_rating_nonnegative', sql`${table.playerMaxRating} >= 0`),
    check('game_profiles_music_list_sub_sort_nonnegative', sql`${table.musicListSubSort} >= 0`),
    check('game_profiles_music_list_sort_dir_range', sql`${table.musicListSortDir} in (0, 1)`),
    check('game_profiles_chat_ids_len', sql`cardinality(${table.chatIds}) = 20`),
  ],
);

export const gameOptions = pgTable('game_options', {
  cardId: uuid('card_id')
    .primaryKey()
    .references(() => cards.id, { onDelete: 'cascade' }),
  optionPreset: integer('option_preset').notNull().default(0),
  scrollSpeed: integer('scroll_speed').notNull().default(4),
  mirror: integer('mirror').notNull().default(0),
  jdgTimingA: integer('jdg_timing_a').notNull().default(20),
  jdgTimingB: integer('jdg_timing_b').notNull().default(20),
  jdgTimingAir: integer('jdg_timing_air').notNull().default(20),
  showLevel: integer('show_level').notNull().default(1),
  showRating: integer('show_rating').notNull().default(1),
  showOverpower: integer('show_overpower').notNull().default(1),
  trackSkip: integer('track_skip').notNull().default(0),
  autoPlay: integer('auto_play').notNull().default(0),
  volGuide: integer('vol_guide').notNull().default(5),
  tapSe: integer('tap_se').notNull().default(0),
  volTap: integer('vol_tap').notNull().default(5),
  volExTap: integer('vol_ex_tap').notNull().default(5),
  volSlide: integer('vol_slide').notNull().default(5),
  volAir: integer('vol_air').notNull().default(5),
  volFlick: integer('vol_flick').notNull().default(5),
  volSkill: integer('vol_skill').notNull().default(5),
  jTimingSeCond: integer('j_timing_se_cond').notNull().default(0),
  judgeAnsPos: integer('judge_ans_pos').notNull().default(0),
  judgeAnsJcDetails: integer('judge_ans_jc_details').notNull().default(0),
  judgeAnsJDetails: integer('judge_ans_j_details').notNull().default(0),
  judgeAnsADetails: integer('judge_ans_a_details').notNull().default(0),
  fieldLines: integer('field_lines').notNull().default(1),
  fieldColor: integer('field_color').notNull().default(5),
  fieldWall: integer('field_wall').notNull().default(0),
  fieldInfo: integer('field_info').notNull().default(1),
  masterVolume: integer('master_volume').notNull().default(100),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const musicRecords = pgTable(
  'music_records',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    musicId: text('music_id').notNull(),
    musicDiff: integer('music_diff').notNull(),
    musicTitle: text('music_title').notNull().default(''),
    score: integer('score').notNull().default(0),
    grade: text('grade').notNull().default(''),
    flags: integer('flags').notNull().default(0),
    chartConstant: doublePrecision('chart_constant').notNull().default(0),
    maxCombo: integer('max_combo').notNull().default(0),
    justiceCircleCount: integer('justice_circle_count').notNull().default(0),
    justiceCount: integer('justice_count').notNull().default(0),
    attackCount: integer('attack_count').notNull().default(0),
    missCount: integer('miss_count').notNull().default(0),
    tapCompletion: doublePrecision('tap_completion').notNull().default(0),
    holdCompletion: doublePrecision('hold_completion').notNull().default(0),
    slideCompletion: doublePrecision('slide_completion').notNull().default(0),
    airCompletion: doublePrecision('air_completion').notNull().default(0),
    flickCompletion: doublePrecision('flick_completion').notNull().default(0),
    courseId: text('course_id'),
    courseTrackIndex: integer('course_track_index'),
    courseTrackCount: integer('course_track_count'),
    playCount: integer('play_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.cardId, table.musicId, table.musicDiff] }),
    index('music_records_card_idx').on(table.cardId),
  ],
);

export const musicPlayRecords = pgTable(
  'music_play_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clientPlayId: text('client_play_id').notNull(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    playedAt: timestamp('played_at', { withTimezone: true }).notNull(),
    musicId: text('music_id').notNull(),
    musicTitle: text('music_title').notNull().default(''),
    musicDiff: integer('music_diff').notNull(),
    score: integer('score').notNull().default(0),
    grade: text('grade').notNull().default(''),
    isNewRecord: boolean('is_new_record').notNull().default(false),
    isClear: boolean('is_clear').notNull().default(false),
    chartConstant: doublePrecision('chart_constant').notNull().default(0),
    maxCombo: integer('max_combo').notNull().default(0),
    justiceCircleCount: integer('justice_circle_count').notNull().default(0),
    justiceCount: integer('justice_count').notNull().default(0),
    attackCount: integer('attack_count').notNull().default(0),
    missCount: integer('miss_count').notNull().default(0),
    tapCompletion: doublePrecision('tap_completion').notNull().default(0),
    holdCompletion: doublePrecision('hold_completion').notNull().default(0),
    slideCompletion: doublePrecision('slide_completion').notNull().default(0),
    airCompletion: doublePrecision('air_completion').notNull().default(0),
    flickCompletion: doublePrecision('flick_completion').notNull().default(0),
    courseId: text('course_id'),
    courseTrackIndex: integer('course_track_index'),
    courseTrackCount: integer('course_track_count'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('music_play_records_client_play_id_unique').on(table.clientPlayId),
    index('music_play_records_card_played_at_idx').on(table.cardId, table.playedAt),
    index('music_play_records_card_music_idx').on(
      table.cardId,
      table.musicId,
      table.musicDiff,
      table.playedAt,
    ),
  ],
);

export const courseRecords = pgTable(
  'course_records',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    score: integer('score').notNull().default(0),
    flags: integer('flags').notNull().default(0),
    playCount: integer('play_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.cardId, table.courseId] }),
    index('course_records_card_idx').on(table.cardId),
  ],
);

export const characterStates = pgTable(
  'character_states',
  {
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    charaId: text('chara_id').notNull(),
    rank: integer('rank').notNull().default(0),
    exp: integer('exp').notNull().default(0),
    skillId: text('skill_id').notNull().default(''),
    transIdx: integer('trans_idx').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.cardId, table.charaId] }),
    index('character_states_card_idx').on(table.cardId),
  ],
);

export const gameSessions = pgTable(
  'game_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('game_sessions_token_hash_unique').on(table.tokenHash),
    index('game_sessions_card_id_idx').on(table.cardId),
  ],
);

export const apiRequestLogs = pgTable(
  'api_request_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    requestId: text('request_id').notNull(),
    method: text('method').notNull(),
    route: text('route').notNull(),
    path: text('path').notNull(),
    statusCode: integer('status_code').notNull(),
    durationMs: integer('duration_ms').notNull(),
    actorType: text('actor_type').notNull().default('anonymous'),
    actorId: text('actor_id'),
    clientIp: text('client_ip').notNull().default(''),
    userAgent: text('user_agent').notNull().default(''),
    requestSize: integer('request_size').notNull().default(0),
    responseSize: integer('response_size').notNull().default(0),
    errorCode: text('error_code'),
    requestHeaders: jsonb('request_headers').$type<Record<string, unknown>>().notNull().default({}),
    requestQuery: jsonb('request_query').$type<Record<string, unknown>>().notNull().default({}),
    requestBody: jsonb('request_body').$type<unknown>(),
    responseHeaders: jsonb('response_headers').$type<Record<string, unknown>>().notNull().default({}),
    responseBody: jsonb('response_body').$type<unknown>(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('api_request_logs_request_id_unique').on(table.requestId),
    index('api_request_logs_completed_at_idx').on(table.completedAt),
    index('api_request_logs_route_status_idx').on(table.route, table.statusCode),
    index('api_request_logs_actor_idx').on(table.actorType, table.actorId),
  ],
);

export const qrLoginTokens = pgTable(
  'qr_login_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => webUsers.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('qr_login_tokens_token_hash_unique').on(table.tokenHash),
    index('qr_login_tokens_card_id_idx').on(table.cardId),
  ],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorType: text('actor_type').notNull(),
    actorId: text('actor_id'),
    cardId: uuid('card_id').references(() => cards.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_events_card_id_idx').on(table.cardId),
    index('audit_events_event_type_idx').on(table.eventType),
  ],
);
