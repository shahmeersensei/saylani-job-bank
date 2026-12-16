# Super Admin Account Creation — Strict Policy

There are **exactly two ways** to create a Super Admin account. No other
registration, invitation, or account-creation mechanism may create one.

## Method 1 — An existing Super Admin, in the app

A signed-in Super Admin creates another Super Admin from the Staff pages
(Super Admin → Staff → Invite, or grant the role on an existing staff
account). Server-side enforcement, not UI-only:

- `POST /api/v1/users` (invite a new account) and
  `POST /api/v1/users/{id}/roles` (grant the role to an existing account)
  both call `canCreateSuperAdmin()` first
  (`apps/web/src/domains/user/policy.ts`): the actor must hold
  `user:manage` **and** the `SUPER_ADMIN` role. Branch Admins, Staff,
  Verifiers, Interviewer-Schedulers, Employers and Applicants are refused.
- `SUPER_ADMIN` is not branch-scoped, so `branchId` must be `null`
  (enforced again by `canGrantRole()` and by the database
  `user_roles_branch_scope` check constraint).
- Self-elevation is refused: a Super Admin cannot grant the role to their
  own account, and an invite cannot target their own email (invites reject
  any email that already has an account).
- The invite/grant schemas accept internal staff roles only
  (`EMPLOYER`/`APPLICANT` are rejected at validation).
- Auditing: a successful invite writes `user.super_admin_invite`, a
  successful grant writes `user.super_admin_grant` — the audit row records
  the creating Super Admin (`actorUserId`) and the creation timestamp
  (`occurredAt`), and `user_roles.grantedBy` stores the creator too.
  A refused attempt writes `user.super_admin_create_denied` with the
  actor, the attempted role and the reason.

## Method 2 — Direct database creation, by a DB administrator

`packages/db/src/scripts/create-super-admin.ts`
(`pnpm db:create-super-admin`, env `SUPER_ADMIN_EMAIL`,
`SUPER_ADMIN_NAME`, `SUPER_ADMIN_PASSWORD`):

- Refuses when the email already belongs to any user — it never updates,
  deletes or merges into an existing account. To make an existing user a
  Super Admin, use Method 1 instead.
- Ensures the `SUPER_ADMIN` reference row exists in the `roles` table
  (same values as the seed; a no-op when the database is already seeded),
  so it also works on a freshly migrated database before any seed has run.
- Inserts only: a new `users` row (`ACTIVE`, email verified), a
  `credential` account with the password stored as a hash (same rule as
  the app: 10+ characters, at least one letter and one number; never plain
  text, never printed), a `user_roles` row (`SUPER_ADMIN`, no branch,
  `grantedBy` null), and an audit row
  (`user.super_admin_created_direct_db`, actor `DIRECT_DB`).
- Requires confirmation: type `YES` at the prompt, or
  `SUPER_ADMIN_CONFIRM=YES` for non-interactive runs.
- The new account must enrol an authenticator app at first sign-in
  (`SUPER_ADMIN` is a 2FA-required role).

## What cannot create a Super Admin (verified)

- Public employer signup hardcodes `EMPLOYER`
  (`domains/auth/employer-signup.ts`); applicant registration and phone
  sign-in hardcode `APPLICANT`; invitation acceptance takes the role from
  the stored invitation, never from the request payload.
- `user:manage` is held only by `SUPER_ADMIN` and `BRANCH_ADMIN`
  (`packages/shared/src/permissions.ts`), and Branch Admins may only grant
  `VERIFIER`, `INTERVIEWER_SCHEDULER` and `STAFF` in their own branch.
- The dev seed (`packages/db/src/seed/dev-data.ts`, opt-in via
  `SEED_DEV_DATA=true`, never production) creates only the throwaway
  `superadmin@jobbank.local` test account.

## Removed: hidden seed Super Admin (2026-12-01)

The dev seed used to create a second Super Admin from
`INITIAL_SUPER_ADMIN_PASSWORD` for a hardcoded email — and on every
re-seed it wiped that email's existing roles, reset its password and
cleared its 2FA. That is the same destructive pattern as the old
`create-admin.sh`, which on 2026-11-12 silently converted an existing
Staff account into a Super Admin. The block was deleted; no script in
the repo may convert an existing account into a Super Admin.
