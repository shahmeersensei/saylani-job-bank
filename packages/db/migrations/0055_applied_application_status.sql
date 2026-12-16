-- Custom SQL migration file, put your code below! --
-- 0055 — allow public applicant-submitted applications to await staff review.
ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
--> statement-breakpoint
ALTER TABLE applications ADD CONSTRAINT applications_status_check
  CHECK (status IN (
    'APPLIED',
    'SHORTLISTED',
    'INTERVIEW_SCHEDULED',
    'INTERVIEW_POSTPONED',
    'INTERVIEW_CANCELLED',
    'INTERVIEW_PASSED',
    'INTERVIEW_FAILED',
    'FORWARDED',
    'EMPLOYER_INTERVIEW_SCHEDULED',
    'EMPLOYER_INTERVIEW_POSTPONED',
    'EMPLOYER_INTERVIEW_CANCELLED',
    'ON_HOLD',
    'OFFER_EXTENDED',
    'EMPLOYER_REJECTED',
    'APPLICANT_REFUSED',
    'HIRED',
    'REJECTED'
  ));