import { describe, expect, it } from 'vitest';
import { parseDevCredentials } from '../src/seed/dev-data';

describe('parseDevCredentials (local creds.txt)', () => {
  it('parses email / password lines, including two emails sharing one password', () => {
    const credentials = parseDevCredentials(
      [
        'Super Admin: superadmin@jobbank.local / local-test-password-1',
        'Staff: staff.khi@jobbank.local or staff.lhr@jobbank.local / local-test-password-1',
        'Applicant: sign in with a mobile number; the SMS code is printed in the log.',
      ].join('\n'),
    );
    expect(credentials.get('superadmin@jobbank.local')).toBe('local-test-password-1');
    expect(credentials.get('staff.khi@jobbank.local')).toBe('local-test-password-1');
    expect(credentials.get('staff.lhr@jobbank.local')).toBe('local-test-password-1');
    expect(credentials.size).toBe(3);
  });

  it('rejects placeholders and short passwords', () => {
    expect(() =>
      parseDevCredentials('Super Admin: superadmin@jobbank.local / <choose-a-local-password>'),
    ).toThrow(/placeholder/);
    expect(() => parseDevCredentials('Staff: staff.khi@jobbank.local / short')).toThrow(
      /at least 10/,
    );
  });

  it('rejects a file with no credential lines', () => {
    expect(() => parseDevCredentials('no accounts here')).toThrow(/no "email \/ password" lines/);
  });
});
