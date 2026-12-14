CREATE TABLE "competition_sync_items" (
	"external_id" text PRIMARY KEY NOT NULL,
	"season_id" uuid,
	"logical_id" uuid,
	"source" jsonb NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_changed_at" timestamp with time zone,
	"missing_since" timestamp with time zone,
	"auto_published" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competition_sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"trigger" text NOT NULL,
	"user_id" uuid,
	"summary" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "curriculum_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"theme_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "curriculum_themes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"weapon" text DEFAULT 'all' NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color" text DEFAULT '#475569' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"filename" text DEFAULT '' NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"sha256" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "phases" ADD COLUMN "kind" text DEFAULT 'focus' NOT NULL;--> statement-breakpoint
ALTER TABLE "public_phases" ADD COLUMN "kind" text DEFAULT 'focus' NOT NULL;--> statement-breakpoint
ALTER TABLE "team_settings" ADD COLUMN "appearance" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "team_settings" ADD COLUMN "competition_source_url" text DEFAULT 'https://wearegl.digitalsports.com/team/coed-fencing/?level_id=2&season_id=4&ds_menu=schedule' NOT NULL;--> statement-breakpoint
ALTER TABLE "team_settings" ADD COLUMN "competition_auto_publish" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_sync_items" ADD CONSTRAINT "competition_sync_items_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_sync_items" ADD CONSTRAINT "competition_sync_items_logical_id_logical_events_id_fk" FOREIGN KEY ("logical_id") REFERENCES "public"."logical_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_sync_runs" ADD CONSTRAINT "competition_sync_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "curriculum_categories" ADD CONSTRAINT "curriculum_categories_theme_id_curriculum_themes_id_fk" FOREIGN KEY ("theme_id") REFERENCES "public"."curriculum_themes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_sync_runs_started_idx" ON "competition_sync_runs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "curriculum_categories_theme_idx" ON "curriculum_categories" USING btree ("theme_id");--> statement-breakpoint
CREATE UNIQUE INDEX "curriculum_categories_key_active" ON "curriculum_categories" USING btree ("theme_id","key") WHERE "curriculum_categories"."archived_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "curriculum_themes_key_active" ON "curriculum_themes" USING btree ("weapon","key") WHERE "curriculum_themes"."archived_at" IS NULL;--> statement-breakpoint
CREATE INDEX "media_sha256_idx" ON "media" USING btree ("sha256");--> statement-breakpoint
-- Keep only no-practice periods (winter recess and similar) as calendar bands; other
-- training phases stay stored but are no longer shown (themes replace them).
UPDATE "phases" SET "kind" = 'break' WHERE "name" ~* '(recess|break|holiday|vacation|no practice|closed)';--> statement-breakpoint
UPDATE "public_phases" SET "kind" = 'break' WHERE "name" ~* '(recess|break|holiday|vacation|no practice|closed)';--> statement-breakpoint
-- Sample curriculum (editable in Coach → Curriculum). Foil themes are the head coach's; the others are starting points.
INSERT INTO "curriculum_themes" ("weapon", "key", "name", "description", "color", "sort_order") VALUES
  ('all',   'footwork-distance',         'Footwork and distance',            'Rhythm, acceleration and recovery; owning the measure before the blade gets involved.', '#334155', 1),
  ('all',   'conditioning',              'Conditioning and athleticism',     'Strength, speed, plyometrics and mobility that keep fencers healthy and explosive.', '#0369a1', 2),
  ('all',   'bouting-competition',       'Bouting and competition',          'Applying the week''s ideas in bouts; refereeing, rules and meet routines.', '#b91c1c', 3),
  ('foil',  'distance-first-attack',     'Distance and first attack',        'Match extension and lunge length to open lamé. Free the tip from a search or use feet to make the point fall short.', '#1f4f99', 1),
  ('foil',  'march-initiative',          'March and initiative',             'Keep the threat usable as the gap changes. Choose a direct finish, compound finish, or attack on a visible preparation.', '#0e7490', 2),
  ('foil',  'beats-parries-ripostes',    'Beats, parries and ripostes',      'Decide whether to beat an offered blade or take a committed attack. Put the point back on lamé promptly.', '#6d28d9', 3),
  ('foil',  'counterattack-countertime', 'Counterattack and countertime',    'Place the stop and close the finishing line. Invite an actual stop when marching or deceive a predicted take.', '#be123c', 4),
  ('foil',  'close-work-renewals-line',  'Close work, renewals and line',    'Use different sweeps into infighting, select the second action after a parry, and establish or displace line.', '#4d7c0f', 5),
  ('epee',  'distance-advanced-target',  'Distance and the advanced target', 'Hit the hand, arm and foot from a safe measure; make the opponent''s attack fall short.', '#2f7a3a', 1),
  ('epee',  'point-control',             'Point control',                    'Accurate, covered extensions to every target under pressure.', '#0f766e', 2),
  ('epee',  'blade-takes',               'Beats, binds and takes',           'Control the blade before finishing: beats, binds, envelopments and croisé.', '#7c3aed', 3),
  ('epee',  'counterattack-doubles',     'Counterattacks and doubles',       'Stop hits to the arm, countertime, and managing double touches with the score.', '#9f1239', 4),
  ('epee',  'tactics-clock',             'Tactics and the clock',            'Leading, trailing and baiting: choosing when to fence and when to wait.', '#475569', 5),
  ('saber', 'attack-on-the-march',       'Attacking on the march',           'Finish the attack with the right action as the distance closes.', '#a6192e', 1),
  ('saber', 'defense-distance',          'Defense: parries and distance',    'Pull distance, parry and riposte with the right timing.', '#c2410c', 2),
  ('saber', 'attack-in-preparation',     'Attack in preparation and counters','Catch the opponent''s preparation; stop cuts and countertime.', '#1d4ed8', 3),
  ('saber', 'box-and-start',             'The box and the start',            'Simultaneous actions, box timing and starts off the line.', '#7e22ce', 4),
  ('saber', 'speed-finishing',           'Speed and finishing',              'Flèche, flunge and finishing at the strip end.', '#0f766e', 5);--> statement-breakpoint
INSERT INTO "curriculum_categories" ("theme_id", "key", "name", "sort_order")
SELECT t."id", c."key", c."name", c."sort_order"
FROM (VALUES
  ('all',   'footwork-distance',         'rhythm',               'Rhythm and tempo changes',          1),
  ('all',   'footwork-distance',         'lunge-recovery',       'Lunge and recovery',                2),
  ('all',   'footwork-distance',         'acceleration',         'Acceleration and checks',           3),
  ('all',   'conditioning',              'strength',             'Strength',                          1),
  ('all',   'conditioning',              'plyometrics-speed',    'Plyometrics and speed',             2),
  ('all',   'conditioning',              'mobility',             'Mobility and warm-up',              3),
  ('all',   'bouting-competition',       'practice-bouts',       'Practice bouts',                    1),
  ('all',   'bouting-competition',       'refereeing-rules',     'Refereeing and rules',              2),
  ('all',   'bouting-competition',       'meet-prep',            'Meet preparation',                  3),
  ('foil',  'distance-first-attack',     'extension-lunge',      'Extension and lunge length',        1),
  ('foil',  'distance-first-attack',     'free-the-tip',         'Freeing the tip',                   2),
  ('foil',  'distance-first-attack',     'make-it-fall-short',   'Making the attack fall short',      3),
  ('foil',  'march-initiative',          'direct-finish',        'Direct finish',                     1),
  ('foil',  'march-initiative',          'compound-finish',      'Compound finish',                   2),
  ('foil',  'march-initiative',          'attack-on-preparation','Attack on preparation',             3),
  ('foil',  'beats-parries-ripostes',    'beat-attack',          'Beat attack',                       1),
  ('foil',  'beats-parries-ripostes',    'parry-riposte',        'Parry–riposte',                     2),
  ('foil',  'beats-parries-ripostes',    'counter-riposte',      'Counter-riposte',                   3),
  ('foil',  'counterattack-countertime', 'stop-hit',             'Stop hit and closing the line',     1),
  ('foil',  'counterattack-countertime', 'countertime',          'Countertime',                       2),
  ('foil',  'counterattack-countertime', 'deceive-the-take',     'Deceiving the take',                3),
  ('foil',  'close-work-renewals-line',  'infighting',           'Infighting and close work',         1),
  ('foil',  'close-work-renewals-line',  'renewals',             'Renewals (remise, redouble)',       2),
  ('foil',  'close-work-renewals-line',  'line',                 'Establishing or displacing line',   3),
  ('epee',  'distance-advanced-target',  'hand-arm',             'Hand and arm',                      1),
  ('epee',  'distance-advanced-target',  'foot-knee',            'Foot and knee',                     2),
  ('epee',  'distance-advanced-target',  'fall-short',           'Making the attack fall short',      3),
  ('epee',  'point-control',             'covered-extension',    'Covered extension',                 1),
  ('epee',  'point-control',             'target-changes',       'Changing targets',                  2),
  ('epee',  'blade-takes',               'beat',                 'Beats',                             1),
  ('epee',  'blade-takes',               'bind-envelopment',     'Binds and envelopments',            2),
  ('epee',  'blade-takes',               'croise',               'Croisé',                            3),
  ('epee',  'counterattack-doubles',     'stop-to-arm',          'Stop hit to the arm',               1),
  ('epee',  'counterattack-doubles',     'countertime',          'Countertime',                       2),
  ('epee',  'counterattack-doubles',     'doubles',              'Managing doubles',                  3),
  ('epee',  'tactics-clock',             'leading-trailing',     'Leading and trailing',              1),
  ('epee',  'tactics-clock',             'second-intention',     'Second intention',                  2),
  ('saber', 'attack-on-the-march',       'direct-attack',        'Direct attack',                     1),
  ('saber', 'attack-on-the-march',       'compound-attack',      'Compound attack',                   2),
  ('saber', 'attack-on-the-march',       'beat-attack',          'Beat attack',                       3),
  ('saber', 'defense-distance',          'parry-riposte',        'Parry–riposte',                     1),
  ('saber', 'defense-distance',          'distance-pull',        'Pull distance and riposte',         2),
  ('saber', 'attack-in-preparation',     'attack-in-prep',       'Attack in preparation',             1),
  ('saber', 'attack-in-preparation',     'stop-cut',             'Stop cut',                          2),
  ('saber', 'attack-in-preparation',     'countertime',          'Countertime',                       3),
  ('saber', 'box-and-start',             'box-timing',           'Box timing',                        1),
  ('saber', 'box-and-start',             'starts',               'Starts off the line',               2),
  ('saber', 'speed-finishing',           'fleche-flunge',        'Flèche and flunge',                 1),
  ('saber', 'speed-finishing',           'strip-end',            'Finishing at the strip end',        2)
) AS c("weapon", "theme_key", "key", "name", "sort_order")
JOIN "curriculum_themes" t ON t."weapon" = c."weapon" AND t."key" = c."theme_key" AND t."archived_at" IS NULL;
