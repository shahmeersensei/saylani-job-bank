-- Saylani Job Bank — Clean ALL applicants (SAFE, review-first version)
-- ------------------------------------------------------------------
-- DO NOT run blindly. Run ONLY on the database the user confirms
-- (laptop dev DB OR VPS live DB — never both from one run).
-- Run as the DB OWNER / migrator user (DATABASE_MIGRATOR_URL),
-- NOT as app_rw: identity_verifications + employer_decisions are
-- append-only (BEFORE DELETE trigger + REVOKE), so app_rw cannot
-- delete them at all.
--
-- STEP 0 (before this file): take a backup first.
--   Laptop: pg_dump -Fc -f jobbank-before-clean-applicants.dump <db>
--   VPS:    same pg_dump inside ~/saylani-job-bank / ~/jobbank-deploy
--           before running psql.
--
-- STEP 1: run the COUNT query in the laptop steps FIRST, check the
-- numbers, and take a backup — then run THIS file. The whole file
-- is one transaction and ends with COMMIT, so if any step fails
-- (run with -v ON_ERROR_STOP=1) everything rolls back — but the
-- backup is still the only real undo after a successful COMMIT.
-- LAPTOP ONLY: docker compose exec -T postgres psql -U jobbank -d jobbank
-- ------------------------------------------------------------------

BEGIN;

-- ---------- STEP 1: COUNTS (what will be deleted) ----------
SELECT 'applicants' AS tbl, count(*) FROM applicants
UNION ALL SELECT 'identity_verifications', count(*) FROM identity_verifications
UNION ALL SELECT 'employer_decisions', count(*) FROM employer_decisions
UNION ALL SELECT 'applications', count(*) FROM applications
UNION ALL SELECT 'job_matches', count(*) FROM job_matches
UNION ALL SELECT 'job_applicant_referrals', count(*) FROM job_applicant_referrals
UNION ALL SELECT 'applicant_documents', count(*) FROM applicant_documents
UNION ALL SELECT 'applicant_verification_tokens', count(*) FROM applicant_verification_tokens
UNION ALL SELECT 'branch_applicant_tokens', count(*) FROM branch_applicant_tokens;

-- Collect the applicant ids once, so every delete below uses the same set.
CREATE TEMP TABLE _clean_applicant_ids ON COMMIT DROP AS
SELECT id FROM applicants;

CREATE TEMP TABLE _clean_application_ids ON COMMIT DROP AS
SELECT id FROM applications
WHERE applicant_id IN (SELECT id FROM _clean_applicant_ids);

CREATE TEMP TABLE _clean_match_ids ON COMMIT DROP AS
SELECT id FROM job_matches
WHERE applicant_id IN (SELECT id FROM _clean_applicant_ids);

-- ---------- STEP 2: DELETE, in FK-safe order ----------
-- 2a. Append-only tables: temporarily disable their DELETE guard.
--     (Re-enabled in 2g. Only the table owner can do this.)
ALTER TABLE identity_verifications DISABLE TRIGGER jobbank_append_only;
ALTER TABLE employer_decisions DISABLE TRIGGER jobbank_append_only;

-- 2b. History / decisions that have NO FK to applicants (would orphan).
DELETE FROM identity_verifications
 WHERE applicant_id IN (SELECT id FROM _clean_applicant_ids);
DELETE FROM employer_decisions
 WHERE applicant_id IN (SELECT id FROM _clean_applicant_ids);

-- 2c. Applications + their messages, and matches + their factors.
--     application_messages links via application_id (check in your DB
--     if the table name differs; if this errors, stop and inspect).
DELETE FROM application_messages
 WHERE application_id IN (SELECT id FROM _clean_application_ids);
DELETE FROM applications
 WHERE id IN (SELECT id FROM _clean_application_ids);

DELETE FROM job_match_factors
 WHERE job_match_id IN (SELECT id FROM _clean_match_ids);
DELETE FROM job_matches
 WHERE id IN (SELECT id FROM _clean_match_ids);

-- 2d. Referrals + embeddings (no FK, would orphan).
DELETE FROM job_applicant_referrals
 WHERE applicant_id IN (SELECT id FROM _clean_applicant_ids);
-- embeddings only exists when pgvector is installed (migration 0019).
-- On the laptop Postgres pgvector is missing, so the table does not
-- exist at all — a plain DELETE would abort the whole transaction.
-- Guard it so the script works on both laptop and VPS.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'embeddings') THEN
    DELETE FROM embeddings
     WHERE entity_type = 'applicant'
       AND entity_id IN (SELECT id FROM _clean_applicant_ids);
  END IF;
END $$;

-- 2e. The applicants themselves. This CASCADE-deletes:
--     applicant_addresses, applicant_permanent_addresses,
--     applicant_education, applicant_experience, applicant_skills,
--     applicant_languages, applicant_certifications,
--     applicant_preferences, applicant_documents,
--     applicant_verification_tokens.
--     branch_applicant_tokens.applicant_id is SET NULL (tokens stay).
DELETE FROM applicants
 WHERE id IN (SELECT id FROM _clean_applicant_ids);

-- 2f. OPTIONAL, OFF by default — also delete the applicant login accounts
--     (users rows). Uncomment ONLY if the user confirms this too.
--     Deleting a user also needs its sessions / accounts / verifications
--     removed first (Better Auth tables), otherwise it fails on RESTRICT.
-- DELETE FROM sessions WHERE user_id IN (SELECT user_id FROM _clean_applicant_ids ... );
-- (Do NOT uncomment without the full user-cleanup list — ask first.)

-- 2g. Re-enable the append-only guards BEFORE committing.
ALTER TABLE identity_verifications ENABLE TRIGGER jobbank_append_only;
ALTER TABLE employer_decisions ENABLE TRIGGER jobbank_append_only;

-- ---------- STEP 3: VERIFY, then COMMIT ----------
SELECT 'applicants_left' AS check_name, count(*) FROM applicants
UNION ALL SELECT 'identity_verifications_left', count(*) FROM identity_verifications
UNION ALL SELECT 'applications_left', count(*) FROM applications
UNION ALL SELECT 'job_matches_left', count(*) FROM job_matches;

-- If every count above is 0, the cleanup worked. If any is not 0,
-- DO NOT re-run blindly — stop and report the output.
COMMIT;
