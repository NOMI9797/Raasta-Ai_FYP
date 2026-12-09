-- Pause and resume for campaign workflow jobs. The columns were defined in libs/schema.{js,ts}
-- without a migration, so databases built from the SQL files lacked them and Drizzle queries
-- on workflow_jobs (start, pause, resume, status of a campaign workflow) failed. Idempotent.
ALTER TABLE "workflow_jobs" ADD COLUMN IF NOT EXISTS "paused_at" timestamp;
ALTER TABLE "workflow_jobs" ADD COLUMN IF NOT EXISTS "resumed_at" timestamp;
ALTER TABLE "workflow_jobs" ADD COLUMN IF NOT EXISTS "pause_count" integer DEFAULT 0;
