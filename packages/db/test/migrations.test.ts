import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APPLICATION_STATUSES } from '../src/schema/applications';
import { migrationsFolder } from '../src/scripts/migrate';

describe('migration files', () => {
  it('registers every SQL migration in the journal', () => {
    const journal = JSON.parse(readFileSync(`${migrationsFolder}/meta/_journal.json`, 'utf8')) as {
      entries: { idx: number; tag: string }[];
    };
    const migrationFiles = readdirSync(migrationsFolder)
      .filter((file) => file.endsWith('.sql'))
      .map((file) => file.slice(0, -'.sql'.length))
      .sort();
    const journalTags = journal.entries.map((entry) => entry.tag).sort();

    expect(journalTags).toEqual(migrationFiles);
    expect(journal.entries.map((entry) => entry.idx)).toEqual(
      journal.entries.map((_, index) => index),
    );
  });

  // The schema list in applications.ts is NOT the only source of truth —
  // Postgres also enforces applications_status_check. Keep the newest
  // status migration in sync to prevent constraint failures at runtime.
  it('applications_status_check covers every APPLICATION_STATUSES value', () => {
    const sql = readFileSync(`${migrationsFolder}/0055_applied_application_status.sql`, 'utf8');
    for (const status of APPLICATION_STATUSES) {
      expect(sql, `applications_status_check is missing ${status}`).toContain(`'${status}'`);
    }
  });

  // drizzle-kit quotes custom types like geography(Point, 4326) as identifiers, which
  // Postgres rejects. Every generated migration must be fixed by hand — this catches it.
  it('never quote the PostGIS geography type', () => {
    const offenders = readdirSync(migrationsFolder)
      .filter((file) => file.endsWith('.sql'))
      .filter((file) => /"geography\(/.test(readFileSync(`${migrationsFolder}/${file}`, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
