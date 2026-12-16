import { config } from 'dotenv';
import path from 'node:path';

// One .env at the monorepo root serves the app, the db scripts and the tests.
config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const testDatabase = process.env.TEST_DATABASE_NAME ?? 'jobbank_test';
function withTestDatabase(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const parsed = new URL(url);
  parsed.pathname = `/${testDatabase}`;
  return parsed.toString();
}

const runtimeUrl = withTestDatabase(process.env.DATABASE_URL);
const migratorUrl = withTestDatabase(process.env.DATABASE_MIGRATOR_URL ?? process.env.DATABASE_URL);
if (runtimeUrl) process.env.DATABASE_URL = runtimeUrl;
if (migratorUrl) {
  process.env.DATABASE_MIGRATOR_URL = migratorUrl;
  process.env.TEST_DATABASE_MIGRATOR_URL = migratorUrl;
}

// Validation deliberately runs (no SKIP_ENV_VALIDATION): zod coerces values like
// S3_FORCE_PATH_STYLE to a real boolean, which the AWS SDK endpoint rules require.
process.env.LOG_LEVEL ??= 'silent';
// Deterministic auth secret (mirrors the Vitest integration project).
process.env.BETTER_AUTH_SECRET ??= 'jest-secret-jest-secret-jest-secret-jest';
