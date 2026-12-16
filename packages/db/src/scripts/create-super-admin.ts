import { hashPassword } from 'better-auth/crypto';
import { BRANCH_SCOPED_ROLES, passwordSchema, ROLE_LABELS } from '@jobbank/shared';
import { eq, sql } from 'drizzle-orm';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createDb, type Database } from '../client';
import { accounts, auditLogs, roles, userRoles, users } from '../schema';
import { loadRootEnv, requireEnv } from './env';

/**
 * Direct-database Super Admin creation — method 2 of the strict policy.
 *
 * There are exactly two ways to create a Super Admin account:
 *   1. An existing Super Admin creates one in the app (invite or role grant).
 *   2. This script, run by an authorised database administrator.
 * No public sign-up, invitation, or self-service path may create one.
 *
 * Guards (the old create-admin script had none of these, and on 2026-11-12
 * it silently converted an existing Staff account into a Super Admin by
 * deleting all of its roles, resetting its password and clearing its 2FA):
 *   - The email must not belong to any existing user. If it does, the
 *     script refuses and prints that account's roles/status — use the app
 *     instead (an existing Super Admin grants SUPER_ADMIN to that account).
 *   - Nothing is ever updated or deleted: no role is removed, no password
 *     is reset, no 2FA is cleared, no session is touched. The script only
 *     inserts a brand-new user, credential, role row and audit row.
 *   - The password is validated against the app's own rule (10+ chars,
 *     at least one letter and one number) and stored only as a hash —
 *     never in plain text, never printed, never logged.
 *   - The operator must confirm: type YES at the prompt, or set
 *     SUPER_ADMIN_CONFIRM=YES for non-interactive runs.
 *
 * Usage (from the repo root):
 *   SUPER_ADMIN_EMAIL=a@example.com SUPER_ADMIN_NAME="A Example" \
 *   SUPER_ADMIN_PASSWORD='...' pnpm db:create-super-admin
 *
 * The new account is ACTIVE with a verified email. SUPER_ADMIN is a
 * 2FA-required role, so the first sign-in enrols an authenticator app
 * before the account can be used.
 */

export interface CreateSuperAdminInput {
  email: string;
  name: string;
  password: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateInput(input: CreateSuperAdminInput): CreateSuperAdminInput {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!EMAIL_RE.test(email)) throw new Error(`Invalid email: ${input.email}`);
  if (name.length < 2 || name.length > 120) {
    throw new Error('Name must be between 2 and 120 characters');
  }
  // Same rule as the app's passwordSchema; throws a readable message.
  passwordSchema.parse(input.password);
  return { email, name, password: input.password };
}

export async function createSuperAdminDirectDb(
  db: Database,
  rawInput: CreateSuperAdminInput,
): Promise<{ userId: string; email: string }> {
  const input = validateInput(rawInput);

  const created = await db.transaction(async (tx) => {
    // Refuse outright when the email already exists — never convert,
    // overwrite, or merge into an existing account.
    const [existing] = await tx
      .select({ id: users.id, name: users.name, status: users.status })
      .from(users)
      .where(eq(sql`lower(${users.email})`, input.email));
    if (existing) {
      const roles = await tx
        .select({ role: userRoles.roleCode, branchId: userRoles.branchId })
        .from(userRoles)
        .where(eq(userRoles.userId, existing.id));
      const roleList = roles.map((r) => r.role).join(', ') || '(no roles)';
      throw new Error(
        `Refusing: ${input.email} already exists (${existing.name}, status ${existing.status}, roles: ${roleList}). ` +
          'This script never changes an existing account. Ask an existing Super Admin to grant ' +
          'SUPER_ADMIN to that account in the app instead.',
      );
    }

    const passwordHash = await hashPassword(input.password);
    const [user] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        emailVerified: true,
        status: 'ACTIVE',
      })
      .returning({ id: users.id });
    const userId = user!.id;
    await tx.insert(accounts).values({
      userId,
      providerId: 'credential',
      accountId: userId,
      password: passwordHash,
    });
    // user_roles.role_code references roles(code), and roles is reference
    // data populated by the seed — on a freshly migrated database it may
    // not exist yet. Ensure it with the same values the seed uses; a no-op
    // when the database is already seeded. (Verified 2026-12-01: without
    // this the insert failed with a foreign-key violation on a migrated
    // but unseeded database.)
    await tx
      .insert(roles)
      .values({
        code: 'SUPER_ADMIN',
        name: ROLE_LABELS.SUPER_ADMIN,
        isBranchScoped: BRANCH_SCOPED_ROLES.includes('SUPER_ADMIN'),
      })
      .onConflictDoNothing();
    await tx.insert(userRoles).values({
      userId,
      roleCode: 'SUPER_ADMIN',
      branchId: null,
      grantedBy: null, // No app actor: created directly in the database.
    });
    await tx.insert(auditLogs).values({
      actorUserId: null,
      actorRole: 'DIRECT_DB',
      branchId: null,
      action: 'user.super_admin_created_direct_db',
      entityType: 'user',
      entityId: userId,
      before: null,
      after: { method: 'direct-db', role: 'SUPER_ADMIN' },
      reason: null,
      metadata: { script: 'packages/db/src/scripts/create-super-admin.ts' },
      ip: null,
      userAgent: null,
      correlationId: null,
    });
    return { userId, email: input.email };
  });

  return created;
}

async function confirmInteractive(email: string): Promise<void> {
  if (!process.stdin.isTTY) {
    if (process.env.SUPER_ADMIN_CONFIRM !== 'YES') {
      throw new Error(
        'Non-interactive run: set SUPER_ADMIN_CONFIRM=YES to confirm creating this Super Admin.',
      );
    }
    return;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await new Promise<string>((resolve) =>
      rl.question(`Create a new Super Admin account for ${email}? Type YES to confirm: `, resolve),
    );
    if (answer.trim() !== 'YES') throw new Error('Aborted: confirmation not given.');
  } finally {
    rl.close();
  }
}

const isEntrypoint = process.argv[1] === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  loadRootEnv();
  const input: CreateSuperAdminInput = {
    email: requireEnv('SUPER_ADMIN_EMAIL'),
    name: requireEnv('SUPER_ADMIN_NAME'),
    password: requireEnv('SUPER_ADMIN_PASSWORD'),
  };
  const { db, client } = createDb(requireEnv('DATABASE_MIGRATOR_URL'), {
    max: 1,
    applicationName: 'jobbank-create-super-admin',
  });
  confirmInteractive(input.email)
    .then(() => createSuperAdminDirectDb(db, input))
    .then(({ userId, email }) => {
      console.info(`✔ Super Admin created: ${email} (id ${userId})`);
      console.info('  The account must enrol an authenticator app at first sign-in.');
    })
    .catch((error: unknown) => {
      // Drizzle wraps the database error, so print the underlying cause too
      // — otherwise a failure reads as a bare "Failed query: insert into …"
      // with no hint of which constraint rejected it.
      const cause = error instanceof Error ? (error as { cause?: unknown }).cause : undefined;
      console.error('✘ create-super-admin failed:', error instanceof Error ? error.message : error);
      if (cause instanceof Error) console.error('  Cause:', cause.message);
      process.exitCode = 1;
    })
    .finally(() => client.end());
}
