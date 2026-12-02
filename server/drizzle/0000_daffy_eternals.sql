CREATE TABLE "api_request_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" text NOT NULL,
	"method" text NOT NULL,
	"route" text NOT NULL,
	"path" text NOT NULL,
	"status_code" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"actor_type" text DEFAULT 'anonymous' NOT NULL,
	"actor_id" text,
	"client_ip" text DEFAULT '' NOT NULL,
	"user_agent" text DEFAULT '' NOT NULL,
	"request_size" integer DEFAULT 0 NOT NULL,
	"response_size" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"request_headers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"request_query" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"request_body" jsonb,
	"response_headers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"response_body" jsonb,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_type" text NOT NULL,
	"actor_id" text,
	"card_id" uuid,
	"event_type" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid,
	"card_uid" varchar(20) NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "character_states" (
	"card_id" uuid NOT NULL,
	"chara_id" text NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"exp" integer DEFAULT 0 NOT NULL,
	"skill_id" text DEFAULT '' NOT NULL,
	"trans_idx" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "character_states_card_id_chara_id_pk" PRIMARY KEY("card_id","chara_id")
);
--> statement-breakpoint
CREATE TABLE "course_records" (
	"card_id" uuid NOT NULL,
	"course_id" text NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"flags" integer DEFAULT 0 NOT NULL,
	"play_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_records_card_id_course_id_pk" PRIMARY KEY("card_id","course_id")
);
--> statement-breakpoint
CREATE TABLE "email_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_options" (
	"card_id" uuid PRIMARY KEY NOT NULL,
	"option_preset" integer DEFAULT 0 NOT NULL,
	"scroll_speed" integer DEFAULT 4 NOT NULL,
	"mirror" integer DEFAULT 0 NOT NULL,
	"jdg_timing_a" integer DEFAULT 20 NOT NULL,
	"jdg_timing_b" integer DEFAULT 20 NOT NULL,
	"jdg_timing_air" integer DEFAULT 20 NOT NULL,
	"show_level" integer DEFAULT 1 NOT NULL,
	"show_rating" integer DEFAULT 1 NOT NULL,
	"show_overpower" integer DEFAULT 1 NOT NULL,
	"track_skip" integer DEFAULT 0 NOT NULL,
	"auto_play" integer DEFAULT 0 NOT NULL,
	"vol_guide" integer DEFAULT 5 NOT NULL,
	"tap_se" integer DEFAULT 0 NOT NULL,
	"vol_tap" integer DEFAULT 5 NOT NULL,
	"vol_ex_tap" integer DEFAULT 5 NOT NULL,
	"vol_slide" integer DEFAULT 5 NOT NULL,
	"vol_air" integer DEFAULT 5 NOT NULL,
	"vol_flick" integer DEFAULT 5 NOT NULL,
	"vol_skill" integer DEFAULT 5 NOT NULL,
	"j_timing_se_cond" integer DEFAULT 0 NOT NULL,
	"judge_ans_pos" integer DEFAULT 0 NOT NULL,
	"judge_ans_jc_details" integer DEFAULT 0 NOT NULL,
	"judge_ans_j_details" integer DEFAULT 0 NOT NULL,
	"judge_ans_a_details" integer DEFAULT 0 NOT NULL,
	"field_lines" integer DEFAULT 1 NOT NULL,
	"field_color" integer DEFAULT 5 NOT NULL,
	"field_wall" integer DEFAULT 0 NOT NULL,
	"field_info" integer DEFAULT 1 NOT NULL,
	"master_volume" integer DEFAULT 100 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_profiles" (
	"card_id" uuid PRIMARY KEY NOT NULL,
	"setup_complete" boolean DEFAULT false NOT NULL,
	"target_version" integer DEFAULT 1101 NOT NULL,
	"terms_agreed" boolean DEFAULT false NOT NULL,
	"player_name" text DEFAULT '' NOT NULL,
	"player_level" integer DEFAULT 1 NOT NULL,
	"player_rating" integer DEFAULT 0 NOT NULL,
	"player_max_rating" integer DEFAULT 0 NOT NULL,
	"chara_id" text DEFAULT 'HITOMIRI/hitori' NOT NULL,
	"chara_trans_idx" integer DEFAULT 0 NOT NULL,
	"nameplate_id" text DEFAULT '_0000000_sys_default' NOT NULL,
	"title_id" text DEFAULT 's_00000000' NOT NULL,
	"voice_id" text DEFAULT '_0000000_sys_silence' NOT NULL,
	"voice_long" boolean DEFAULT false NOT NULL,
	"read_news_idx" integer DEFAULT 0 NOT NULL,
	"last_music_id" text DEFAULT '' NOT NULL,
	"last_music_diff" integer DEFAULT 0 NOT NULL,
	"last_active_play_level" integer DEFAULT 0 NOT NULL,
	"last_active_level_select" boolean DEFAULT false NOT NULL,
	"last_active_ultima_select" boolean DEFAULT false NOT NULL,
	"music_list_sort" integer DEFAULT 0 NOT NULL,
	"music_list_sub_sort" integer DEFAULT 0 NOT NULL,
	"music_list_sort_dir" integer DEFAULT 0 NOT NULL,
	"chat_ids" integer[] DEFAULT array_fill(0, ARRAY[20]) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_profiles_player_level_positive" CHECK ("game_profiles"."player_level" >= 1),
	CONSTRAINT "game_profiles_player_rating_nonnegative" CHECK ("game_profiles"."player_rating" >= 0),
	CONSTRAINT "game_profiles_player_max_rating_nonnegative" CHECK ("game_profiles"."player_max_rating" >= 0),
	CONSTRAINT "game_profiles_music_list_sub_sort_nonnegative" CHECK ("game_profiles"."music_list_sub_sort" >= 0),
	CONSTRAINT "game_profiles_music_list_sort_dir_range" CHECK ("game_profiles"."music_list_sort_dir" in (0, 1)),
	CONSTRAINT "game_profiles_chat_ids_len" CHECK (cardinality("game_profiles"."chat_ids") = 20)
);
--> statement-breakpoint
CREATE TABLE "game_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_play_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_play_id" text NOT NULL,
	"card_id" uuid NOT NULL,
	"played_at" timestamp with time zone NOT NULL,
	"music_id" text NOT NULL,
	"music_title" text DEFAULT '' NOT NULL,
	"music_diff" integer NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"grade" text DEFAULT '' NOT NULL,
	"is_new_record" boolean DEFAULT false NOT NULL,
	"is_clear" boolean DEFAULT false NOT NULL,
	"chart_constant" double precision DEFAULT 0 NOT NULL,
	"max_combo" integer DEFAULT 0 NOT NULL,
	"justice_circle_count" integer DEFAULT 0 NOT NULL,
	"justice_count" integer DEFAULT 0 NOT NULL,
	"attack_count" integer DEFAULT 0 NOT NULL,
	"miss_count" integer DEFAULT 0 NOT NULL,
	"tap_completion" double precision DEFAULT 0 NOT NULL,
	"hold_completion" double precision DEFAULT 0 NOT NULL,
	"slide_completion" double precision DEFAULT 0 NOT NULL,
	"air_completion" double precision DEFAULT 0 NOT NULL,
	"flick_completion" double precision DEFAULT 0 NOT NULL,
	"course_id" text,
	"course_track_index" integer,
	"course_track_count" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "music_records" (
	"card_id" uuid NOT NULL,
	"music_id" text NOT NULL,
	"music_diff" integer NOT NULL,
	"music_title" text DEFAULT '' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"grade" text DEFAULT '' NOT NULL,
	"flags" integer DEFAULT 0 NOT NULL,
	"chart_constant" double precision DEFAULT 0 NOT NULL,
	"max_combo" integer DEFAULT 0 NOT NULL,
	"justice_circle_count" integer DEFAULT 0 NOT NULL,
	"justice_count" integer DEFAULT 0 NOT NULL,
	"attack_count" integer DEFAULT 0 NOT NULL,
	"miss_count" integer DEFAULT 0 NOT NULL,
	"tap_completion" double precision DEFAULT 0 NOT NULL,
	"hold_completion" double precision DEFAULT 0 NOT NULL,
	"slide_completion" double precision DEFAULT 0 NOT NULL,
	"air_completion" double precision DEFAULT 0 NOT NULL,
	"flick_completion" double precision DEFAULT 0 NOT NULL,
	"course_id" text,
	"course_track_index" integer,
	"course_track_count" integer,
	"play_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "music_records_card_id_music_id_music_diff_pk" PRIMARY KEY("card_id","music_id","music_diff")
);
--> statement-breakpoint
CREATE TABLE "qr_login_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"card_id" uuid NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "web_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"email_verified_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"role" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_owner_user_id_web_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."web_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_states" ADD CONSTRAINT "character_states_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_records" ADD CONSTRAINT "course_records_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_user_id_web_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."web_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_options" ADD CONSTRAINT "game_options_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_profiles" ADD CONSTRAINT "game_profiles_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_play_records" ADD CONSTRAINT "music_play_records_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "music_records" ADD CONSTRAINT "music_records_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_login_tokens" ADD CONSTRAINT "qr_login_tokens_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_login_tokens" ADD CONSTRAINT "qr_login_tokens_created_by_user_id_web_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."web_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_sessions" ADD CONSTRAINT "web_sessions_user_id_web_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."web_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "api_request_logs_request_id_unique" ON "api_request_logs" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "api_request_logs_completed_at_idx" ON "api_request_logs" USING btree ("completed_at");--> statement-breakpoint
CREATE INDEX "api_request_logs_route_status_idx" ON "api_request_logs" USING btree ("route","status_code");--> statement-breakpoint
CREATE INDEX "api_request_logs_actor_idx" ON "api_request_logs" USING btree ("actor_type","actor_id");--> statement-breakpoint
CREATE INDEX "audit_events_card_id_idx" ON "audit_events" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX "audit_events_event_type_idx" ON "audit_events" USING btree ("event_type");--> statement-breakpoint
CREATE UNIQUE INDEX "cards_card_uid_unique" ON "cards" USING btree ("card_uid");--> statement-breakpoint
CREATE INDEX "cards_owner_user_id_idx" ON "cards" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "character_states_card_idx" ON "character_states" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX "course_records_card_idx" ON "course_records" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "email_tokens_token_hash_unique" ON "email_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "email_tokens_user_kind_idx" ON "email_tokens" USING btree ("user_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "game_sessions_token_hash_unique" ON "game_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "game_sessions_card_id_idx" ON "game_sessions" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "music_play_records_client_play_id_unique" ON "music_play_records" USING btree ("client_play_id");--> statement-breakpoint
CREATE INDEX "music_play_records_card_played_at_idx" ON "music_play_records" USING btree ("card_id","played_at");--> statement-breakpoint
CREATE INDEX "music_play_records_card_music_idx" ON "music_play_records" USING btree ("card_id","music_id","music_diff","played_at");--> statement-breakpoint
CREATE INDEX "music_records_card_idx" ON "music_records" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "qr_login_tokens_token_hash_unique" ON "qr_login_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "qr_login_tokens_card_id_idx" ON "qr_login_tokens" USING btree ("card_id");--> statement-breakpoint
CREATE UNIQUE INDEX "web_sessions_token_hash_unique" ON "web_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "web_sessions_user_id_idx" ON "web_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "web_users_email_unique" ON "web_users" USING btree ("email");