import { describe, expect, it } from 'vitest';
import { navigationFor } from './navigation';

describe('navigationFor', () => {
  it('does not expose Referrals or Applications to review for staff (2026-12-03)', () => {
    // Referring and scheduling are the interviewer's job (Option B, 0052);
    // the review queue left the staff sidebar too. Staff keep overview,
    // applicants and jobs.
    const staff = navigationFor('STAFF');
    const items = staff.flatMap((section) => section.items);
    expect(items.find((item) => item.label === 'Referrals')).toBeUndefined();
    expect(items.find((item) => item.label === 'Applications to review')).toBeUndefined();
    expect(items.map((item) => item.label)).toEqual(['Overview', 'Applicants', 'Jobs']);
  });

  it('does not expose Applications to review for branch admins (2026-12-03)', () => {
    const branchAdmin = navigationFor('BRANCH_ADMIN');
    const items = branchAdmin.flatMap((section) => section.items);
    expect(items.find((item) => item.label === 'Applications to review')).toBeUndefined();
    // Calls left the branch admin sidebar too (2026-12-03).
    expect(items.find((item) => item.label === 'Calls')).toBeUndefined();
    expect(items.map((item) => item.label)).toEqual([
      'Overview',
      'Companies',
      'Applicants',
      'Jobs',
      'Staff',
      'Branch settings',
    ]);
  });

  it('does not expose Referrals for employers (the workflow was retired)', () => {
    const employer = navigationFor('EMPLOYER');
    const items = employer.flatMap((section) => section.items);
    expect(items.find((item) => item.label === 'Referrals')).toBeUndefined();
  });

  it('does not expose Referrals for roles that cannot review them', () => {
    for (const role of ['BRANCH_ADMIN', 'VERIFIER', 'SUPER_ADMIN', 'APPLICANT'] as const) {
      const items = navigationFor(role).flatMap((section) => section.items);
      expect(items.find((item) => item.label === 'Referrals')).toBeUndefined();
    }
  });

  it('does not expose Calls to Verifier because no Verifier calls route exists', () => {
    const verifier = navigationFor('VERIFIER');
    const items = verifier.flatMap((section) => section.items);
    expect(items.find((item) => item.label === 'Calls')).toBeUndefined();
  });

  it('does not expose Calls to Branch Admin (2026-12-03)', () => {
    const branchAdmin = navigationFor('BRANCH_ADMIN');
    const items = branchAdmin.flatMap((section) => section.items);
    expect(items.find((item) => item.label === 'Calls')).toBeUndefined();
  });
});
