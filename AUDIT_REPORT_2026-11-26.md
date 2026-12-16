# Saylani Job Bank audit — 2026-11-26

## Executive summary

- **Verdict: No — not merge-ready or deploy-ready based on this evidence.** The audit is partial, and a high-impact placement-state bypass remains in the code.
- Snapshot: branch `dev`, HEAD `067ff2e7036db4d20a077908731c5bd2bb8c1617` (log begins with merge of PR #5, then PR #3).
- One known high-severity state-machine bypass and one known role-permission gap were confirmed.
- The DB-independent component/unit run failed: 581 passed, 2 failed across 84 files; typecheck passed and lint passed with one warning.
- No complete route-by-route, migration-by-migration, form-by-form, or production-readiness conclusion is claimed; see **Unverified list**.

## Snapshot and validation

`git log --oneline -10` began:

```text
067ff2e Merge pull request #5 from mmuizahmed/final/job-bank-updates
5b12dde Merge pull request #3 from Sadiq-313/dev
b7c753e Merge pull request #1 from mmuizahmed/fix/branch-admin-companies-all-filter
aaa5d4d chore: remove session artifacts and generated reports
78bfb4c feat(web): merge public landing site into job bank app
7ef2691 fix(web): default Branch Admin companies to All statuses and fix dark-mode filter
1fe292a Merge pull request #4 from MuhammadRafeh819/final/job-bank-updates
d5756c1 test(auth): fix two-factor reset test for mandatory Verifier 2FA
858704e fix(auth): require two-factor enrolment for Verifier and Interviewer-Scheduler
3b69ec7 Merge pull request #3 from MuhammadRafeh819/final/job-bank-updates
```

Initial `git status --short --branch`: `## dev...origin/dev`, plus two pre-existing untracked files: `jobbank-before-clean-applicants.dump` and `saylani-job-bank-clean-applicants.sql`. They were not opened, altered, or included in this audit.

Validation commands and results:

| Command                                                                                                  | Result                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck` (invoked as `pnpm.cmd typecheck` because PowerShell blocked `pnpm.ps1`)                 | Pass; Turbo reported 3/3 packages successful.                                                                                                                                               |
| `pnpm lint` (invoked as `pnpm.cmd lint`)                                                                 | Pass; 0 errors and 1 warning: unused ESLint-disable directive at `apps/web/src/domains/placement/placement-guards.test.ts:160`.                                                             |
| `pnpm --filter @jobbank/web exec vitest run --project unit --project components` (invoked as `pnpm.cmd`) | Fail; 84 test files, 581 passed / 2 failed. Failures reproduced individually: stale print-photo accessible-name expectation and CompanyWizard test timeout. No integration project was run. |

No database migration, seed, reset, integration-test, or production operation was run.

## Counts

| Severity  | Total |   New | Known from 2026-11-15 |
| --------- | ----: | ----: | --------------------: |
| Critical  |     0 |     0 |                     0 |
| High      |     1 |     0 |                     1 |
| Medium    |     1 |     0 |                     1 |
| Low       |     6 |     6 |                     0 |
| **Total** | **8** | **6** |                 **2** |

“Known” labels above use the prior-audit items explicitly named in the supplied request. The prior audit artifact itself was not independently reviewed in this pass.

## Findings

| ID  | Severity | Area                    | Title                                                                                          | File(s), evidence, and impact                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Fix                                                                                                                                                                                                                                             | Status                                                         |
| --- | -------- | ----------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| H-1 | High     | Placement state machine | Match-based hire bypasses the application machine and can overwrite terminal interview failure | [`apps/web/src/domains/matching/service.ts:210-228`](apps/web/src/domains/matching/service.ts#L210): `syncMatchHire` directly updates an existing application to `HIRED` whenever its status is not already `HIRED`. The hiring pre-check at `:322-337` rejects declined/rejected states but does not reject `INTERVIEW_FAILED`. [`apps/web/src/domains/placement/machine.ts:70-90`](apps/web/src/domains/placement/machine.ts#L70) makes `INTERVIEW_FAILED` terminal and has no transition from it to `HIRED`. A user allowed to mark a match HIRED can therefore cause a failed-interview application to become HIRED, bypassing the defined placement transitions. The match audit at `matching/service.ts:378-384` records the match decision, not an application before/after transition. | In the same locked transaction, apply an explicit machine event only from allowed application states; reject failed/terminal applications and write an application status audit with before/after values. Preserve the job/vacancy transaction. | Known from 2026-11-15 (H-N2); still present.                   |
| M-1 | Medium   | RBAC / administration   | SUPER_ADMIN lacks verification, matching, and interview permissions                            | [`packages/shared/src/permissions.ts:68-90`](packages/shared/src/permissions.ts#L68) lists the `SUPER_ADMIN` grant set without `company:verify`, `match_case:manage`, or `interview:schedule_jobbank`. [`apps/web/src/domains/company/machine.ts:99-101`](apps/web/src/domains/company/machine.ts#L99) permits only `BRANCH_ADMIN` to fire `VERIFY`; match review requires `match_case:manage` at `apps/web/src/domains/matching/service.ts:276-280`, and interview commands require their interview permission. If the intended Super Admin oversight described in the prior finding remains a requirement, the role cannot perform those tasks through the server-authorized flows.                                                                                                          | Confirm the intended Super Admin responsibility matrix. If oversight is intended, add the appropriate permission grants and machine actors, then cover the authorized and forbidden cases with tests.                                           | Known from 2026-11-15 (Super Admin locked out); still present. |
| L-1 | Low      | QA / registration print | Print-photo test asserts an obsolete alt text and layout                                       | [`apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.test.tsx:133-156`](apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.test.tsx#L133) expects `Applicant passport photo` and describes a top-right photo. The current component renders `alt="Applicant photo"` at `RegistrationPrintClient.tsx:328-344` and says the photo belongs once in the Personal information section at `:196-199`. The test fails at `findByAltText`; this is a stale test expectation, not evidence that the actual photo is absent.                                                                                                                                                                                                                           | Update the test’s accessible-name and layout expectations to the intended current UI; keep the assertion that the refreshed link is used before printing.                                                                                       | New.                                                           |
| L-2 | Low      | QA / company onboarding | CompanyWizard location test exceeds its test timeout                                           | [`apps/web/src/app/(dashboard)/employer/company/_components/CompanyWizard.test.tsx:454-490`](<apps/web/src/app/(dashboard)/employer/company/_components/CompanyWizard.test.tsx#L454>) failed with Vitest’s 5-second test timeout, including when run alone. The code at `CompanyWizard.tsx:652-660` debounces address search by 500 ms; the test types into two fields, waits for a suggestion, clicks it, saves, and then waits on another asynchronous lookup. The standalone component test remains red; the product outcome is not established by this timeout.                                                                                                                                                                                                                            | Make the test deterministic with controlled timers/mocks and an explicit test timeout that accounts for the complete interaction; assert that the final request contains the typed city.                                                        | New.                                                           |
| L-3 | Low      | Lint hygiene            | Unused ESLint suppression                                                                      | `apps/web/src/domains/placement/placement-guards.test.ts:160` contains an unused `eslint-disable` directive. The repository lint command reports this as its only warning.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Remove the unused directive and rerun lint.                                                                                                                                                                                                     | New.                                                           |
| L-4 | Low      | Dead/repeated code      | Duplicate comment in registration print component                                              | [`apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx:196-199`](apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx#L196) repeats the same two-line explanation verbatim. It does not change runtime behavior but makes the recent photo-layout note harder to maintain.                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Delete the duplicated pair of comment lines.                                                                                                                                                                                                    | New.                                                           |
| L-5 | Low      | Dead code               | `photoSettled` state is written but never read                                                 | [`apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx:74-80`](apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx#L74) declares the state while retaining only its setter; calls at `:134-135`, `:142-143`, and `:157-160` update it. The photo state no longer gates printing (`readyToPrint` is defined at `:201` using logo/QR state only), so these writes have no observable effect.                                                                                                                                                                                                                                                                                                                                              | Remove the unused state and its setter calls, after confirming no intended loading indicator depends on it.                                                                                                                                     | New.                                                           |
| L-6 | Low      | Company workflow copy   | Submitted status still tells users to wait for a verifier                                      | [`packages/shared/src/company.ts:16,36`](packages/shared/src/company.ts#L36) says “only verifiers and Super Admin see unverified companies” and labels `SUBMITTED` as “Waiting for a verifier”. The current workflow comment in [`apps/web/src/domains/company/machine.ts:26-29`](apps/web/src/domains/company/machine.ts#L26) says verification belongs to the Branch Admin; the label can misdirect staff/employers about who acts next.                                                                                                                                                                                                                                                                                                                                                     | Update the stale comment and status label to reflect Branch Admin review, after confirming the product wording.                                                                                                                                 | New.                                                           |

### Prior-audit items rechecked from current code

- **H-N1 (employer decisions dead / OFFER_EXTENDED unreachable): fixed in the inspected paths.** The placement machine maps employer accept to `OFFER_EXTENDED` (`placement/machine.ts:117-120`); employer decision commands check `decision:employer` (`placement/employer.ts:398-432, 558-616`); refusal/accept handlers require `OFFER_EXTENDED` (`:684-685, 782-814`); the referral detail renders the offer response at `apps/web/src/app/(dashboard)/employer/referrals/_components/ReferralDetail.tsx:237`. This confirms code paths exist, not end-to-end live behavior.
- **H-N2 (syncMatchHire bypass): still open.** See H-1.
- **Backup codes stored plaintext:** **UNVERIFIED** in this pass; no storage representation was confirmed.
- **Super Admin locked out of verify/match/interview:** still open if those capabilities remain required; see M-1.
- **`/employer/referrals` has no navigation entry:** **UNVERIFIED**; route presence was observed, but the complete navigation configuration was not checked.

## State-machine appendix

This appendix transcribes the inspected machine definitions; it does not assert that every write path in the repository uses them.

### Placement / applications

States in `packages/db/src/schema/applications.ts:3-25`: `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `INTERVIEW_POSTPONED`, `INTERVIEW_CANCELLED`, `INTERVIEW_PASSED`, `INTERVIEW_FAILED`, `FORWARDED`, `EMPLOYER_INTERVIEW_SCHEDULED`, `EMPLOYER_INTERVIEW_POSTPONED`, `EMPLOYER_INTERVIEW_CANCELLED`, `ON_HOLD`, `OFFER_EXTENDED`, `EMPLOYER_REJECTED`, `APPLICANT_REFUSED`, `HIRED`, `REJECTED`.

Allowed machine transitions in `apps/web/src/domains/placement/machine.ts:71-126`:

- `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `INTERVIEW_POSTPONED`, or `INTERVIEW_CANCELLED` → `INTERVIEW_SCHEDULED` (schedule).
- Any of those three interview states → `INTERVIEW_SCHEDULED` (reschedule), `INTERVIEW_POSTPONED` (postpone), or `INTERVIEW_CANCELLED` (cancel).
- `INTERVIEW_SCHEDULED` or `INTERVIEW_POSTPONED` → `INTERVIEW_PASSED` or `INTERVIEW_FAILED`.
- `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `INTERVIEW_POSTPONED`, or `INTERVIEW_PASSED` → `FORWARDED`.
- `FORWARDED`, `EMPLOYER_INTERVIEW_POSTPONED`, or `EMPLOYER_INTERVIEW_CANCELLED` → `EMPLOYER_INTERVIEW_SCHEDULED`.
- Any employer interview state (`SCHEDULED`, `POSTPONED`, `CANCELLED`) → `EMPLOYER_INTERVIEW_SCHEDULED` (reschedule), `EMPLOYER_INTERVIEW_POSTPONED` (postpone), or `EMPLOYER_INTERVIEW_CANCELLED` (cancel).
- `FORWARDED`, any employer interview state, or `ON_HOLD` → `ON_HOLD`, `OFFER_EXTENDED`, or `EMPLOYER_REJECTED`.
- `OFFER_EXTENDED` → `APPLICANT_REFUSED` or `HIRED`.
- `HIRED` → `APPLICANT_REFUSED` only, on offer decline.
- Terminal states declared by the machine: `REJECTED`, `EMPLOYER_REJECTED`, `APPLICANT_REFUSED`, and `INTERVIEW_FAILED`.

**Bypass:** `matching/service.ts:210-228` directly writes `applications.status = 'HIRED'` in `syncMatchHire` rather than calling `lockAndTransitionApplication`; see H-1. No other placement bypass was established in this partial pass.

### Companies

States in `packages/shared/src/company.ts:22-31`: `DRAFT`, `SUBMITTED`, `UNDER_VERIFICATION`, `INFO_REQUESTED`, `RESUBMITTED`, `VERIFIED`, `REJECTED`, `SUSPENDED`.

Allowed machine transitions in `apps/web/src/domains/company/machine.ts:44-130`:

- `DRAFT` or `REJECTED` → `SUBMITTED` (submit).
- `SUBMITTED` → `UNDER_VERIFICATION` (legacy verifier claim or Super Admin assignment).
- `UNDER_VERIFICATION` or `RESUBMITTED` → `SUBMITTED` (verifier release/conflict).
- `UNDER_VERIFICATION` → `UNDER_VERIFICATION`; `RESUBMITTED` → `RESUBMITTED`; `INFO_REQUESTED` → `INFO_REQUESTED` (Super Admin assignment).
- `DRAFT`, `SUBMITTED`, `UNDER_VERIFICATION`, or `RESUBMITTED` → `INFO_REQUESTED` (Branch Admin request-info).
- `INFO_REQUESTED` → `RESUBMITTED` (employer, staff, Branch Admin, Super Admin, or verifier resubmits; submission guard applies).
- `DRAFT`, `SUBMITTED`, `UNDER_VERIFICATION`, or `RESUBMITTED` → `VERIFIED` or `REJECTED` (Branch Admin; verification guard requires no missing submission fields or unaccepted required documents).
- `VERIFIED` → `SUSPENDED` and `SUSPENDED` → `VERIFIED` (Branch Admin or Super Admin).

### Jobs

States in `packages/shared/src/job.ts:6`: `DRAFT`, `OPEN`, `PAUSED`, `FILLED`, `CLOSED`, `EXPIRED`.

Allowed machine transitions in `apps/web/src/domains/job/machine.ts:14-47`: `DRAFT` → `OPEN` (employer publish); `OPEN` → `PAUSED` (employer pause); `OPEN` or `PAUSED` → `CLOSED` (employer close, staff archive, or role-scoped force-close); `PAUSED` → `OPEN` (employer resume); `CLOSED` → `OPEN` (employer reopen); `OPEN` or `PAUSED` → `FILLED` (system fill); `FILLED` → `OPEN` (system unfill); `OPEN` or `PAUSED` → `EXPIRED` (system expiry). `EXPIRED` is terminal.

### Applicant registration tokens

States in `packages/shared/src/applicant.ts:506`: `ISSUED`, `COMPLETED`, `CANCELLED`. Observed paths in `apps/web/src/domains/applicant/tokens.ts:95-125, 452-535`: issue creates `ISSUED`; explicit cancel, expiry, or supersession changes `ISSUED` → `CANCELLED`; registration changes `ISSUED` → `COMPLETED` in the registration transaction. Completed tokens cannot be cancelled. No general token machine abstraction was found in the inspected token service.

## Unverified list

- **Complete API authorization/input audit:** there are 145 `route.ts` files under `apps/web/src/app/api` including a catch-all. They were inventoried, not individually checked for method, Zod parsing, role/permission, branch/city scope, IDOR, transactions, rate limiting, and error mapping.
- **Database migration safety and drift:** 54 migration SQL files were inventoried, but migrations 0000–0053 were not all read, replayed, or tested against a disposable database. No integration tests were run because a safe test database was not independently confirmed.
- **Auth and 2FA details:** backup-code storage, trust-device behavior across password/TOTP/recovery paths, session revocation, rate limits, lockout, and Better Auth cookie configuration remain unverified. A security-review subagent returned no vulnerability findings for its reviewed changes, but did not provide the requested full route-by-route evidence; this is not a clean bill of health for the full application.
- **Frontend and form coverage:** all dashboard forms, public pages, accessibility, mobile behavior, links, Enter-to-submit behavior, field-by-field client/server validation, and real browser behavior were not audited.
- **Matching service:** Python service scoring, API authorization, pgvector fallback, test status, and runtime behavior were not reviewed beyond file inventory and radius-related search results.
- **Operational/configuration checks:** CI, dependency/import dead-code analysis, assets, performance/N+1 behavior, upload content validation/storage, secret scanning, and production headers were not exhaustively checked. No live server or production environment was contacted.
- **Historical comparison:** the known/new labels follow the prior-audit items in the request; the 2026-11-15 report itself was not independently located and compared.
- **Untracked database exports:** the two pre-existing untracked dump/SQL files were deliberately not inspected; their contents and sensitivity are unknown.

## Top 10 fix / verification priorities

The first seven are evidence-backed cleanup or remediation items. Items 8–10 are verification gates, not confirmed defects.

1. **Close the `syncMatchHire` transition bypass**; reject terminal/failed applications and audit the application before/after state. `apps/web/src/domains/matching/service.ts`, `apps/web/src/domains/placement/machine.ts`.
2. **Confirm the Super Admin permission contract** and, if oversight is intended, add the missing role grants and machine actors. `packages/shared/src/permissions.ts`, `apps/web/src/domains/company/machine.ts`, relevant match/interview commands.
3. **Repair the print-photo test** to assert the current accessible name and current photo placement. `apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.test.tsx`.
4. **Stabilize the CompanyWizard city test** with deterministic debounced-search timers/mocks and an appropriate test timeout. `apps/web/src/app/(dashboard)/employer/company/_components/CompanyWizard.test.tsx`.
5. **Remove the unused photo-settled state and writes** after confirming no consumer exists. `apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx`.
6. **Remove the duplicated photo-layout comment.** `apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx`.
7. **Correct the stale submitted-status wording and comment** to match Branch Admin review. `packages/shared/src/company.ts`.
8. **Remove the unused ESLint suppression and rerun lint.** `apps/web/src/domains/placement/placement-guards.test.ts`.
9. **Run migration and DB integration suites only against a verified disposable test database**; retain migration logs/results for 0000–0053. No migration defect is asserted here.
10. **Complete route-by-route API authorization and validation plus focused 2FA/trusted-device verification**, including branch/city scope, ownership/IDOR, backup-code hashing/single-use, and mandatory-2FA bypasses. No additional vulnerability is asserted here.

## Little things appendix

All items below are evidence-backed observations from the inspected files, not a claim that every repository typo or dead file has been found.

- Duplicate two-line photo-layout comment: `apps/web/src/app/print/applicants/[id]/registration/RegistrationPrintClient.tsx:196-199`.
- Unread `photoSettled` state with setter-only writes: same file `:74-80, 134-160`.
- Stale print test accessible name (`Applicant passport photo`) versus component (`Applicant photo`): `RegistrationPrintClient.test.tsx:148`, `RegistrationPrintClient.tsx:335`.
- CompanyWizard location test times out at the default 5-second test limit: `apps/web/src/app/(dashboard)/employer/company/_components/CompanyWizard.test.tsx:454-490`.
- Unused ESLint-disable directive warning: `apps/web/src/domains/placement/placement-guards.test.ts:160`.
- Stale `SUBMITTED` label (“Waiting for a verifier”) and stale visibility comment conflict with Branch Admin verification: `packages/shared/src/company.ts:16,36`; current workflow note: `apps/web/src/domains/company/machine.ts:26-29`.
- Radius references remain in matching-radius policy schema/settings and related DB tests despite radius being absent from the matching service’s scoring path; this may be intentional retained configuration and was not classified as a defect. Examples: `packages/db/src/schema/settings.ts:83-117`, `packages/shared/src/settings.ts:87-91`, `packages/db/test/settings-tables.integration.test.ts:31-66`.
