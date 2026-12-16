-- Company documents removed entirely (2026-12-09, owner decision):
-- no document is required, uploaded or reviewed for a company any more,
-- and the verifier's visit-note address is the head office address for
-- field-visit companies. Both tables go, with their indexes, checks,
-- foreign keys and the migration-0012 updated_at trigger (DROP TABLE
-- removes those with the table). Nothing else references these tables.
-- Storage objects already uploaded stay orphaned in the bucket: nothing
-- ever serves them again (the download routes are gone), and the sweep
-- that used to retire their rows now covers applicants only.
DROP TABLE "company_documents";--> statement-breakpoint
DROP TABLE "company_document_requirements";
