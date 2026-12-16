import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = path.resolve(appDir, '../..');
config({ path: path.join(rootDir, '.env'), quiet: true });

const database = process.env.TEST_DATABASE_NAME ?? 'jobbank_test';
function withDatabase(url) {
  if (!url) return undefined;
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

const runtimeUrl = process.env.TEST_DATABASE_URL ?? withDatabase(process.env.DATABASE_URL);
const migratorUrl =
  process.env.TEST_DATABASE_MIGRATOR_URL ??
  withDatabase(process.env.DATABASE_MIGRATOR_URL ?? process.env.DATABASE_URL);
if (!runtimeUrl || !migratorUrl) {
  throw new Error('DATABASE_URL and DATABASE_MIGRATOR_URL are required to run Jest safely');
}

const env = {
  ...process.env,
  DATABASE_URL: runtimeUrl,
  DATABASE_MIGRATOR_URL: migratorUrl,
  TEST_DATABASE_MIGRATOR_URL: migratorUrl,
  NODE_ENV: 'test',
};
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

function run(args, cwd, extraEnv = {}) {
  const result = spawnSync(pnpm, args, {
    cwd,
    env: { ...env, ...extraEnv },
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(['--filter', '@jobbank/db', 'db:migrate'], rootDir);
run(['--filter', '@jobbank/db', 'db:seed'], rootDir, { SEED_DEV_DATA: 'true' });
run(['exec', 'jest', '--config', 'jest.config.cjs', '--forceExit'], appDir);
