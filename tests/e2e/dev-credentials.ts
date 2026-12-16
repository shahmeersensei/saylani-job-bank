import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Shared dev password from the local, gitignored `creds.txt` at the repo
 * root — the same file the dev seed reads (see
 * packages/db/src/seed/dev-data.ts). Copy `creds.example.txt` to
 * `creds.txt` and choose a local password before seeding/running e2e.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const text = readFileSync(path.resolve(here, '../../creds.txt'), 'utf8');

function passwordFor(email: string): string {
  for (const line of text.split(/\r?\n/)) {
    if (line.includes(email)) {
      const password = line.match(/\/\s*(\S+)/)?.[1];
      if (password && password.length >= 10) return password;
    }
  }
  throw new Error(
    `creds.txt: no password line for ${email}. Copy creds.example.txt to ` +
      'creds.txt at the repo root (local dev only, never production).',
  );
}

export const DEV_PASSWORD = passwordFor('staff.khi@jobbank.local');
