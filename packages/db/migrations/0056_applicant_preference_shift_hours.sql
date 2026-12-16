ALTER TABLE "applicant_preferences"
ADD COLUMN "shift_hours" jsonb NOT NULL DEFAULT '{}'::jsonb;