import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Role } from '@jobbank/shared';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { Database } from '../client';
import {
  accounts,
  branches,
  companyContacts,
  companyLocations,
  companyMembers,
  companies,
  jobs,
  twoFactors,
  userRoles,
  users,
} from '../schema';
import type { SeedStep } from '../scripts/seed';

/**
 * Local development data — NEVER seeded in production (see seed.ts).
 *
 * The dev accounts and their passwords come from `creds.txt` at the repo
 * root: a local, gitignored file that is never committed. Copy
 * `creds.example.txt` to `creds.txt`, choose a local password, then seed
 * with `SEED_DEV_DATA=true` — the accounts below are created with the
 * passwords from that file, so the credentials in `creds.txt` work locally
 * with nothing else to configure. There is no seed-password environment
 * variable and no hardcoded password in the repo.
 *
 * Expected line format (one account per line; a line may list two emails
 * sharing one password, e.g. the two staff accounts):
 *
 *   Super Admin: superadmin@jobbank.local / <local-password>
 *
 * Lines without an email/password pair (notes, the applicant phone line)
 * are ignored.
 */
export function parseDevCredentials(text: string): Map<string, string> {
  const credentials = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const emails = line.match(/[\w.+-]+@[\w.-]+/g);
    const password = line.match(/\/\s*(\S+)/)?.[1];
    if (!emails || !password) continue;
    if (password.length < 10 || password.includes('<') || password.includes('>')) {
      throw new Error(
        'creds.txt: every dev password must be at least 10 characters and ' +
          'not a placeholder. Copy creds.example.txt to creds.txt and choose ' +
          'a local password (local dev only, never production).',
      );
    }
    for (const email of emails) credentials.set(email.toLowerCase(), password);
  }
  if (credentials.size === 0) {
    throw new Error(
      'creds.txt: no "email / password" lines found. Copy creds.example.txt ' +
        'to creds.txt at the repo root and choose a local password.',
    );
  }
  return credentials;
}

let cachedCredentials: Map<string, string> | undefined;

export function readDevCredentials(): Map<string, string> {
  if (cachedCredentials) return cachedCredentials;
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = new Set<string>();
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    candidates.add(path.join(dir, 'creds.txt'));
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // packages/db/src/seed -> repo root
  candidates.add(path.resolve(moduleDir, '../../../../creds.txt'));
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      cachedCredentials = parseDevCredentials(readFileSync(candidate, 'utf8'));
      return cachedCredentials;
    }
  }
  throw new Error(
    'creds.txt not found at the repo root. Copy creds.example.txt to ' +
      'creds.txt and choose a local password, then seed again ' +
      '(local dev only, never production).',
  );
}

/**
 * Password for a seeded dev account, from the local creds.txt. Without an
 * email, returns the shared dev password (used by tests that only need a
 * valid password for a freshly invited account).
 */
export function getDevPassword(email?: string): string {
  const credentials = readDevCredentials();
  if (email) {
    const password = credentials.get(email.toLowerCase());
    if (password) return password;
    const distinct = [...new Set(credentials.values())];
    if (distinct.length === 1) return distinct[0]!;
    throw new Error(`creds.txt: no password line for ${email}.`);
  }
  return credentials.values().next().value as string;
}

export const DEV_BRANCHES = [
  {
    code: 'KHI-GULSHAN',
    name: 'Karachi — Gulshan-e-Iqbal',
    city: 'Karachi',
    address: 'Block 13-D, Gulshan-e-Iqbal, Karachi',
    location: { lat: 24.9204, lng: 67.0932 },
  },
  {
    code: 'LHR-JOHAR',
    name: 'Lahore — Johar Town',
    city: 'Lahore',
    address: 'Block G1, Johar Town, Lahore',
    location: { lat: 31.4697, lng: 74.2728 },
  },
] as const;

type BranchCode = (typeof DEV_BRANCHES)[number]['code'];

interface DevUser {
  email: string;
  name: string;
  roles: { role: Role; branch?: BranchCode }[];
  phone?: string;
  password?: boolean;
  status?: 'ACTIVE' | 'DISABLED';
}

export const DEV_USERS: DevUser[] = [
  {
    email: 'superadmin@jobbank.local',
    name: 'Saima Super Admin',
    roles: [{ role: 'SUPER_ADMIN' }],
    password: true,
  },
  {
    email: 'branchadmin.khi@jobbank.local',
    name: 'Bilal Branch Admin',
    roles: [{ role: 'BRANCH_ADMIN', branch: 'KHI-GULSHAN' }],
    password: true,
  },
  {
    email: 'verifier.khi@jobbank.local',
    name: 'Ayesha Verifier',
    roles: [{ role: 'VERIFIER', branch: 'KHI-GULSHAN' }],
    password: true,
  },
  {
    email: 'staff.khi@jobbank.local',
    name: 'Sana Staff (Karachi)',
    roles: [{ role: 'STAFF', branch: 'KHI-GULSHAN' }],
    password: true,
  },
  {
    email: 'staff.lhr@jobbank.local',
    name: 'Usman Staff (Lahore)',
    roles: [{ role: 'STAFF', branch: 'LHR-JOHAR' }],
    password: true,
  },
  {
    email: 'employer@jobbank.local',
    name: 'Hamza Employer',
    roles: [{ role: 'EMPLOYER' }],
    password: true,
  },
  {
    email: 'disabled.staff@jobbank.local',
    name: 'Danish Disabled',
    roles: [{ role: 'STAFF', branch: 'KHI-GULSHAN' }],
    password: true,
    status: 'DISABLED',
  },
  // Applicants sign in with phone + SMS code (the code is printed in the dev server log).
  {
    email: '923001234567@phone.jobbank.invalid',
    name: 'Ahmed Applicant',
    phone: '+923001234567',
    roles: [{ role: 'APPLICANT' }],
  },
];

export const devData: SeedStep = {
  name: 'dev branches & users',
  async run(db: Database) {
    const passwordHashes = new Map<string, string>();
    const hashFor = async (email: string) => {
      const password = getDevPassword(email);
      let hash = passwordHashes.get(password);
      if (!hash) {
        hash = await hashPassword(password);
        passwordHashes.set(password, hash);
      }
      return hash;
    };

    await db.transaction(async (tx) => {
      const branchIds = new Map<string, string>();
      for (const branch of DEV_BRANCHES) {
        const [row] = await tx
          .insert(branches)
          .values({ ...branch, location: { ...branch.location } })
          .onConflictDoUpdate({
            target: branches.code,
            set: { name: branch.name, city: branch.city, address: branch.address, isActive: true },
          })
          .returning({ id: branches.id });
        branchIds.set(branch.code, row!.id);
      }

      for (const user of DEV_USERS) {
        const [row] = await tx
          .insert(users)
          .values({
            email: user.email,
            name: user.name,
            emailVerified: Boolean(user.password),
            phoneNumber: user.phone ?? null,
            phoneNumberVerified: Boolean(user.phone),
            status: user.status ?? 'ACTIVE',
          })
          .onConflictDoUpdate({
            target: users.email,
            set: { name: user.name, status: user.status ?? 'ACTIVE', twoFactorEnabled: false },
          })
          .returning({ id: users.id });
        const userId = row!.id;

        // Clear any enrolled TOTP secret so the account starts without 2FA on every seed.
        await tx.delete(twoFactors).where(eq(twoFactors.userId, userId));

        if (user.password) {
          const passwordHash = await hashFor(user.email);
          await tx
            .insert(accounts)
            .values({ userId, providerId: 'credential', accountId: userId, password: passwordHash })
            .onConflictDoUpdate({
              target: [accounts.providerId, accounts.accountId],
              set: { password: passwordHash },
            });
        }

        // Reset this user's roles to exactly what is declared above.
        await tx.delete(userRoles).where(eq(userRoles.userId, userId));
        await tx.insert(userRoles).values(
          user.roles.map(({ role, branch }) => ({
            userId,
            roleCode: role,
            branchId: branch ? branchIds.get(branch)! : null,
          })),
        );
      }

      // Strict Super Admin policy: the seed must NOT create Super Admins
      // beyond the dev account above (superadmin@jobbank.local). A previous
      // block here created a second Super Admin from
      // INITIAL_SUPER_ADMIN_PASSWORD and — on a re-seed — wiped that email's
      // existing roles, reset its password and cleared its 2FA, silently
      // converting whatever account held that email into a Super Admin
      // (the same destructive pattern as the old create-admin script that
      // converted a Staff account on 2026-11-12). Removed 2026-12-01.
      // To create a real Super Admin, use an existing Super Admin in the
      // app, or packages/db/src/scripts/create-super-admin.ts (direct DB).

      // A pre-VERIFIED company for the seeded employer, so local testing can go
      // straight to posting jobs (PRD rule 2: only verified companies post).
      const [employer] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, 'employer@jobbank.local'));
      if (employer) {
        const companyId = '00000000-0000-4000-8000-00000000c001';
        await tx
          .insert(companies)
          .values({
            id: companyId,
            branchId: branchIds.get('KHI-GULSHAN')!,
            legalName: 'Hamza Traders (Pvt) Ltd',
            tradeName: 'Hamza Traders',
            legalStructure: 'PRIVATE_LIMITED',
            ntn: '1234567-8',
            industryCode: 'RETAIL',
            sizeBand: '1_10',
            website: 'https://hamzatraders.example',
            description: 'Dev-seeded verified company for local testing.',
            status: 'VERIFIED',
            verifiedAt: new Date(),
            createdBy: employer.id,
          })
          .onConflictDoNothing({ target: companies.id });
        await tx
          .insert(companyMembers)
          .values({ companyId, userId: employer.id, role: 'OWNER' })
          .onConflictDoNothing();
        await tx
          .insert(companyContacts)
          .values({
            companyId,
            name: 'Hamza Employer',
            designation: 'Owner',
            phone: '+923001112223',
            email: 'employer@jobbank.local',
            isPrimary: true,
          })
          .onConflictDoNothing();
        await tx
          .insert(companyLocations)
          .values({
            companyId,
            kind: 'HQ',
            label: 'Head office',
            addressLine: 'Block 13-D, Gulshan-e-Iqbal, Karachi',
            cityCode: 'KARACHI',
            areaCode: 'GULSHAN_E_IQBAL',
            location: { lat: 24.9204, lng: 67.0932 },
          })
          .onConflictDoNothing();

        const demoCompanies = [
          [
            '00000000-0000-4000-8000-00000000c002',
            'TechNova Solutions',
            '2234567-8',
            'IT_SOFTWARE',
          ],
          [
            '00000000-0000-4000-8000-00000000c003',
            'Pakistan Digital Services',
            '3234567-8',
            'IT_SOFTWARE',
          ],
          [
            '00000000-0000-4000-8000-00000000c004',
            'BrightPath Technologies',
            '4234567-8',
            'EDUCATION',
          ],
          [
            '00000000-0000-4000-8000-00000000c005',
            'Global Business Solutions',
            '5234567-8',
            'RETAIL',
          ],
        ] as const;
        for (const [id, legalName, ntn, industryCode] of demoCompanies) {
          await tx
            .insert(companies)
            .values({
              id,
              branchId: branchIds.get(id.endsWith('4') ? 'LHR-JOHAR' : 'KHI-GULSHAN')!,
              legalName,
              legalStructure: 'PRIVATE_LIMITED',
              ntn,
              industryCode,
              sizeBand: '11_50',
              description: 'Development company for testing company-specific job management.',
              status: 'VERIFIED',
              verifiedAt: new Date(),
              createdBy: employer.id,
            })
            .onConflictDoNothing({ target: companies.id });
          await tx
            .insert(companyContacts)
            .values({
              companyId: id,
              name: 'Development Contact',
              designation: 'HR Manager',
              phone: '+923001112224',
              email: 'employer@jobbank.local',
              isPrimary: true,
            })
            .onConflictDoNothing();
        }

        const demoJobs = [
          [
            '00000000-0000-4000-8000-00000000d001',
            companyId,
            'Retail Sales Associate',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d002',
            companyId,
            'Customer Support Executive',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d003',
            companyId,
            'Inventory Assistant',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d004',
            '00000000-0000-4000-8000-00000000c002',
            'Frontend Developer',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d005',
            '00000000-0000-4000-8000-00000000c002',
            'Backend Developer',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d006',
            '00000000-0000-4000-8000-00000000c002',
            'QA Engineer',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d007',
            '00000000-0000-4000-8000-00000000c003',
            'Data Analyst',
            'EDUCATION',
          ],
          [
            '00000000-0000-4000-8000-00000000d008',
            '00000000-0000-4000-8000-00000000c003',
            'Software Engineer Intern',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d009',
            '00000000-0000-4000-8000-00000000c003',
            'UI UX Designer',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d010',
            '00000000-0000-4000-8000-00000000c004',
            'Teaching Assistant',
            'EDUCATION',
          ],
          [
            '00000000-0000-4000-8000-00000000d011',
            '00000000-0000-4000-8000-00000000c004',
            'Admissions Officer',
            'EDUCATION',
          ],
          [
            '00000000-0000-4000-8000-00000000d012',
            '00000000-0000-4000-8000-00000000c004',
            'Office Coordinator',
            'EDUCATION',
          ],
          [
            '00000000-0000-4000-8000-00000000d013',
            '00000000-0000-4000-8000-00000000c005',
            'Business Development Executive',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d014',
            '00000000-0000-4000-8000-00000000c005',
            'Operations Coordinator',
            'RETAIL_SALES',
          ],
          [
            '00000000-0000-4000-8000-00000000d015',
            '00000000-0000-4000-8000-00000000c005',
            'Security Supervisor',
            'SECURITY',
          ],
        ] as const;
        for (const [id, jobCompanyId, title, categoryCode] of demoJobs) {
          const [jobCompany] = await tx
            .select({ branchId: companies.branchId })
            .from(companies)
            .where(eq(companies.id, jobCompanyId));
          await tx
            .insert(jobs)
            .values({
              id,
              companyId: jobCompanyId,
              branchId: jobCompany!.branchId!,
              title,
              categoryCode,
              description: `Development vacancy for ${title}.`,
              jobType: 'FULL_TIME',
              shift: 'DAY',
              vacancies: 3,
              status: 'DRAFT',
              createdBy: employer.id,
            })
            .onConflictDoNothing({ target: jobs.id });
        }
      }
    });
  },
};
