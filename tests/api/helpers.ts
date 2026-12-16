/**
 * Helpers for the Jest backend suite: routes are invoked in-process exactly the way
 * Next.js invokes them, so no HTTP server or browser is needed.
 */
import { afterAll } from '@jest/globals';
import * as OTPAuth from 'otpauth';
import postgres from 'postgres';
import { POST as loginRoute } from '@/app/api/v1/auth/login/route';
import { POST as enrollTwoFactorRoute } from '@/app/api/v1/account/2fa/enroll/route';
import { POST as confirmTwoFactorRoute } from '@/app/api/v1/account/2fa/confirm/route';
import { POST as verifyTwoFactorRoute } from '@/app/api/v1/auth/2fa/verify/route';
import { GET as authMeRoute } from '@/app/api/v1/auth/me/route';
import { POST as otpRequestRoute } from '@/app/api/v1/auth/otp/request/route';
import { POST as otpVerifyRoute } from '@/app/api/v1/auth/otp/verify/route';
import { resetMemoryRateLimits } from '@/domains/shared/rate-limit';
import { normalizePkMobile } from '@/lib/format/phone';
import { getRedis } from '@/lib/redis/client';
import { devOutbox } from '@/lib/sms/sms';

export const BASE = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
import { getDevPassword } from '@jobbank/db/seed/dev-data';

export { getDevPassword };
/** Seeded phone sign-in account (Ahmed Applicant). */
export const SEEDED_APPLICANT_PHONE = '3001234567';

const RL_PREFIX = process.env.RATE_LIMIT_PREFIX ?? 'rl';
const totpSecrets = new Map<string, string>();
const owner = postgres(process.env.TEST_DATABASE_MIGRATOR_URL!, {
  max: 1,
  onnotice: () => {},
});

afterAll(() => owner.end());

export type RouteContext = {
  params: Promise<Record<string, string | string[] | undefined>>;
};

export type RouteHandler = (request: Request, context: RouteContext) => Promise<Response>;

export interface CallOptions {
  method?: string;
  /** JSON-serialised as the request body (unless `raw` is given). */
  body?: unknown;
  /** Raw request text, bypassing JSON.stringify (malformed-JSON tests). */
  raw?: string;
  headers?: Record<string, string>;
  jar?: Jar;
  params?: Record<string, string>;
}

/** Calls a route handler with a fabricated Request (no server involved). */
export async function call(
  handler: RouteHandler,
  path: string,
  options: CallOptions = {},
): Promise<Response> {
  const headers = new Headers(options.headers);
  if ((options.body !== undefined || options.raw !== undefined) && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (options.jar) {
    const cookie = options.jar.header();
    if (cookie) headers.set('cookie', cookie);
  }
  const text = options.raw !== undefined ? options.raw : JSON.stringify(options.body ?? undefined);
  const request = new Request(`${BASE}${path}`, {
    method:
      options.method ?? (options.body === undefined && options.raw === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined && options.raw === undefined ? undefined : text,
  });
  return handler(request, { params: Promise.resolve(options.params ?? {}) });
}

/** Minimal cookie jar for round-tripping session cookies between calls. */
export class Jar {
  private readonly cookies = new Map<string, string>();

  absorb(response: Response): this {
    for (const raw of response.headers.getSetCookie()) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return this;
  }

  header(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  get(name: string): string | undefined {
    return this.cookies.get(name);
  }
}

export interface ErrorBody {
  error: {
    code: string;
    message: string;
    correlation_id: string;
    issues?: unknown[];
    details?: { reason?: string; retryAfterSeconds?: number };
  };
}

/** Awaits a response body as JSON and returns it typed. */
export async function bodyOf<T = unknown>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export async function errorOf(response: Response): Promise<ErrorBody['error']> {
  return (await bodyOf<ErrorBody>(response)).error;
}

/** Deletes Redis rate-limit counters (`rl:<name>:<subject>`) so reruns start clean. */
export async function clearRateLimits(
  ...pairs: Array<[name: string, subject: string]>
): Promise<void> {
  resetMemoryRateLimits();
  const redis = getRedis();
  if (!redis || pairs.length === 0) return;
  await redis.del(...pairs.map(([name, subject]) => `${RL_PREFIX}:${name}:${subject}`));
}

export interface SignInSuccess {
  jar: Jar;
  status: number;
  data: { kind: string; roles: string[]; homePath: string };
}

export async function resetTwoFactor(email: string): Promise<void> {
  const [user] = await owner`SELECT id FROM users WHERE email = ${email}`;
  if (user) {
    await owner`DELETE FROM two_factors WHERE user_id = ${user.id}`;
    await owner`UPDATE users SET two_factor_enabled = false WHERE id = ${user.id}`;
    await clearRateLimits(['2fa-confirm-user', user.id]);
  }
  totpSecrets.delete(email);
}

function totpCode(email: string): string {
  const secret = totpSecrets.get(email);
  if (!secret) throw new Error(`no authenticator enrolled for ${email} in this test file`);
  return new OTPAuth.TOTP({
    secret: OTPAuth.Secret.fromBase32(secret),
    digits: 6,
    period: 30,
    algorithm: 'SHA1',
  }).generate();
}

async function signedInData(jar: Jar): Promise<SignInSuccess['data']> {
  const response = await call(authMeRoute, '/api/v1/auth/me', { jar });
  const body = await bodyOf<{ data?: { roles?: string[]; homePath?: string } }>(response);
  if (response.status !== 200 || !body.data?.roles || !body.data.homePath) {
    throw new Error(`session was not established: ${response.status} ${JSON.stringify(body)}`);
  }
  return { kind: 'signed_in', roles: body.data.roles, homePath: body.data.homePath };
}

/** Password sign-in, completing the required authenticator setup/challenge for seeded users. */
export async function signIn(
  email: string,
  password: string = getDevPassword(),
  jar: Jar = new Jar(),
): Promise<SignInSuccess> {
  await clearRateLimits(
    ['login-email', email.trim().toLowerCase()],
    ['login-ip', 'untrusted'],
    ['two-factor-ip', 'untrusted'],
    ['2fa-confirm-ip', 'untrusted'],
  );
  if (!totpSecrets.has(email)) await resetTwoFactor(email);
  const response = await call(loginRoute, '/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    jar,
  });
  jar.absorb(response);
  const body = await bodyOf<{
    data?: Partial<SignInSuccess['data']> & { setupToken?: string; manualKey?: string };
    error?: unknown;
  }>(response);
  const data = body.data;
  if (response.status !== 200 || !data?.kind) {
    throw new Error(`sign-in failed for ${email}: ${response.status} ${JSON.stringify(body)}`);
  }
  if (data.kind === 'two_factor_setup_required') {
    if (!data.setupToken) throw new Error(`2FA setup token missing for ${email}`);
    const enrollment = await call(enrollTwoFactorRoute, '/api/v1/account/2fa/enroll', {
      method: 'POST',
      body: { password, setupToken: data.setupToken },
      jar,
    });
    jar.absorb(enrollment);
    const enrollmentBody = await bodyOf<{ data?: { manualKey?: string } }>(enrollment);
    const secret = enrollmentBody.data?.manualKey;
    if (enrollment.status !== 200 || !secret) {
      throw new Error(`2FA enrollment failed for ${email}: ${enrollment.status}`);
    }
    totpSecrets.set(email, secret);
    const confirmation = await call(confirmTwoFactorRoute, '/api/v1/account/2fa/confirm', {
      method: 'POST',
      body: { code: totpCode(email) },
      jar,
    });
    jar.absorb(confirmation);
    if (confirmation.status !== 200) {
      throw new Error(`2FA confirmation failed for ${email}: ${confirmation.status}`);
    }
    return { jar, status: 200, data: await signedInData(jar) };
  }
  if (data.kind === 'two_factor_required') {
    const verification = await call(verifyTwoFactorRoute, '/api/v1/auth/2fa/verify', {
      method: 'POST',
      body: { code: totpCode(email) },
      jar,
    });
    jar.absorb(verification);
    if (verification.status !== 200) {
      throw new Error(`2FA verification failed for ${email}: ${verification.status}`);
    }
    return { jar, status: 200, data: await signedInData(jar) };
  }
  if (data.kind !== 'signed_in' || !data.roles || !data.homePath) {
    throw new Error(`sign-in failed for ${email}: ${response.status} ${JSON.stringify(body)}`);
  }
  return {
    jar,
    status: response.status,
    data: { kind: data.kind, roles: data.roles, homePath: data.homePath },
  };
}

/** Reads the newest 6-digit code sent to `phone` out of the in-process SMS outbox. */
export function latestOtpCode(phone: string): string {
  const canonical = normalizePkMobile(phone) ?? phone;
  const entry = [...devOutbox]
    .reverse()
    .find((message) => message.to === canonical || message.to === phone);
  if (!entry) throw new Error(`no SMS was sent to ${phone}`);
  const match = entry.message.match(/\b(\d{6})\b/);
  if (!match) throw new Error(`SMS for ${phone} contains no 6-digit code: ${entry.message}`);
  return match[1];
}

export { loginRoute, otpRequestRoute, otpVerifyRoute };
