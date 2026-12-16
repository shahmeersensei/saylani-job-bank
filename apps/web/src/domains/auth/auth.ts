import 'server-only';
import { schema } from '@jobbank/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { phoneNumber, twoFactor } from 'better-auth/plugins';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { verifyOtpCode } from './otp';
import { getAuthSecret } from './secret';

export const SESSION_COOKIE_PREFIX = 'jb';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

/** Applicants registering by phone get this placeholder email (Better Auth needs one). */
export const placeholderEmailFor = (e164: string) =>
  `${e164.replace('+', '')}@${schema.PLACEHOLDER_EMAIL_DOMAIN}`;
export const isPlaceholderEmail = (email: string) =>
  email.endsWith(`@${schema.PLACEHOLDER_EMAIL_DOMAIN}`);

function privateLanOrigin(request?: Request): string | undefined {
  const host = request?.headers.get('host');
  if (!request || !host) return undefined;

  try {
    const requestUrl = new URL(request.url);
    const hostUrl = new URL(`${requestUrl.protocol}//${host}`);
    const octets = hostUrl.hostname.split('.').map(Number);
    const [first, second] = octets;
    if (
      !['http:', 'https:'].includes(requestUrl.protocol) ||
      hostUrl.username ||
      hostUrl.password ||
      hostUrl.pathname !== '/' ||
      hostUrl.search ||
      hostUrl.hash ||
      octets.length !== 4 ||
      first === undefined ||
      second === undefined ||
      octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
    ) {
      return undefined;
    }

    const isPrivate =
      first === 10 ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168);
    return isPrivate ? hostUrl.origin : undefined;
  } catch {
    return undefined;
  }
}

function createAuth() {
  return betterAuth({
    appName: 'Saylani Job Bank',
    baseURL: env.NEXT_PUBLIC_APP_URL,
    secret: getAuthSecret(),
    trustedOrigins:
      env.NODE_ENV === 'production'
        ? [env.NEXT_PUBLIC_APP_URL]
        : (request) => [env.NEXT_PUBLIC_APP_URL, privateLanOrigin(request)],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
        twoFactor: schema.twoFactors,
      },
    }),
    advanced: {
      cookiePrefix: SESSION_COOKIE_PREFIX,
      useSecureCookies: env.NEXT_PUBLIC_APP_URL.startsWith('https://'),
      database: { generateId: 'uuid' },
    },
    // Our /api/v1/auth endpoints apply their own (Redis-backed) limits.
    rateLimit: { enabled: false },
    // One log pipeline: redaction, JSON in production, and LOG_LEVEL (silent in tests).
    logger: {
      log: (level, message, ...args) =>
        logger[level](`[better-auth] ${message}`, args.length ? { details: args } : undefined),
    },
    session: {
      expiresIn: SESSION_TTL_SECONDS,
      updateAge: 60 * 60 * 24,
    },
    user: {
      additionalFields: {
        status: { type: 'string', required: false, defaultValue: 'ACTIVE', input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      // Staff are invited (M4) and employers register through /companies/register (M7);
      // Better Auth's own HTTP handler is never mounted, so there is no public sign-up.
      minPasswordLength: 10,
      maxPasswordLength: 128,
    },
    plugins: [
      // Authenticator-app 2FA: required for every password role (Super Admin,
      // Branch Admin, Verifier, Interviewer-Scheduler, Staff, Employer —
      // see TWO_FACTOR_REQUIRED_ROLES in @jobbank/shared).
      // (Employer email-code sign-in was retired with mandatory employer 2FA
      // 2026-11-15: a passwordless emailed code would bypass the authenticator,
      // so the emailOTP plugin was removed rather than left as a back door.)
      twoFactor({
        issuer: 'Saylani Job Bank',
        backupCodeOptions: { amount: 10, length: 10 },
        twoFactorCookieMaxAge: 600,
        // 30 days — kept as the plugin's ceiling, but inert for 2FA-required
        // roles: domains/auth/service.ts never grants trust for them (it
        // clears pre-existing trust rows at password sign-in and forces
        // trustDevice: false at the 2FA step), so no trust cookie is ever
        // written for a password sign-in. The cookie is Secure whenever
        // NEXT_PUBLIC_APP_URL is https (useSecureCookies above).
        trustDeviceMaxAge: 30 * 24 * 60 * 60,
      }),
      phoneNumber({
        otpLength: 6,
        // Our own challenge table stores only an HMAC of the code (the plugin stores codes in
        // plain text). Codes are issued by /api/v1/auth/otp/request, not by the plugin.
        sendOTP: () => {
          throw new Error('OTP sending is handled by domains/auth/otp.ts');
        },
        verifyOTP: async ({ phoneNumber: phone, code }) => {
          const result = await verifyOtpCode(phone, code);
          if (result === 'locked') {
            throw new APIError('FORBIDDEN', {
              code: 'OTP_LOCKED',
              message: 'Too many incorrect attempts. Request a new code.',
            });
          }
          if (result !== 'ok') return false;
          const [user] = await db
            .select({ status: schema.users.status })
            .from(schema.users)
            .where(eq(schema.users.phoneNumber, phone));
          if (user && user.status !== 'ACTIVE') {
            throw new APIError('FORBIDDEN', {
              code: 'ACCOUNT_DISABLED',
              message: 'This account is disabled.',
            });
          }
          return true;
        },
        signUpOnVerification: {
          getTempEmail: placeholderEmailFor,
          getTempName: () => 'New applicant',
        },
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          // Phone sign-ups are applicants by definition.
          after: async (user) => {
            if (isPlaceholderEmail(user.email)) {
              await db
                .insert(schema.userRoles)
                .values({ userId: user.id, roleCode: 'APPLICANT' })
                .onConflictDoNothing();
            }
          },
        },
      },
      session: {
        create: {
          // Defence in depth: services already refuse disabled users before signing in.
          before: async (session) => {
            const [user] = await db
              .select({ status: schema.users.status })
              .from(schema.users)
              .where(eq(schema.users.id, session.userId));
            if (!user || user.status !== 'ACTIVE') return false;
            return { data: session };
          },
          after: async (session) => {
            await db
              .update(schema.users)
              .set({ lastLoginAt: sql`now()` })
              .where(eq(schema.users.id, session.userId));
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

// Module-scoped (not globalThis): it holds no connections, and must be rebuilt after a hot
// reload so it picks up the fresh drizzle wrapper (see lib/db).
let instance: Auth | undefined;

/** Lazily created so importing this module never needs env/DB (tests, build). */
export function getAuth(): Auth {
  return (instance ??= createAuth());
}
