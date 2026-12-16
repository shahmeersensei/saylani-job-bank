import { beforeEach, describe, expect, it, vi } from 'vitest';

const { dbSelect, loadJob, assertCityAccess, assertPermission } = vi.hoisted(() => ({
  dbSelect: vi.fn(),
  loadJob: vi.fn(),
  assertCityAccess: vi.fn(),
  assertPermission: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ db: { select: dbSelect } }));
vi.mock('@/domains/shared/scope', () => ({
  assertCityAccess,
  assertPermission,
  cityScope: vi.fn(),
  hasRole: (actor: { roles: readonly string[] }, ...roles: string[]) =>
    actor.roles.some((role) => roles.includes(role)),
}));
vi.mock('./repository', () => ({
  loadJob,
  buildJobView: vi.fn(),
  j: {},
  jr: {},
}));

import {
  listJobApplicantReferrals,
  isReferrableApplicant,
  referJobToApplicantSchema,
} from './applicant-referrals';
import { ForbiddenError, NotFoundError, ScopeViolationError } from '@/domains/shared/errors';
import type { Actor } from '@/domains/shared/scope';

const companyId = 'company-1';
const job = { id: 'job-1', companyId, branchId: 'branch-1', title: 'Test job' };

function actor(roles: Actor['roles'], company: string | null = null): Actor {
  return {
    userId: 'user-1',
    roles,
    permissions: new Set(),
    branchIds: [],
    activeBranchId: null,
    companyId: company,
    applicantId: null,
    twoFactorPending: false,
  };
}

function mockEmptyReferrals() {
  const orderBy = vi.fn().mockResolvedValue([]);
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  dbSelect.mockReturnValue({ from });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockEmptyReferrals();
});

// Referrable applicant (workflow §5, interim rule 2026-11-09): any profile
// that is not RESTRICTED — ACTIVE or INACTIVE — with an identity that is
// VERIFIED or still UNVERIFIED. Only RESTRICTED profiles and REJECTED
// identities are not referrable.
describe('isReferrableApplicant', () => {
  it('ACTIVE + VERIFIED is referrable', () => {
    expect(isReferrableApplicant({ status: 'ACTIVE', identityStatus: 'VERIFIED' })).toBe(true);
  });

  it('ACTIVE + UNVERIFIED is referrable for now (interim rule)', () => {
    expect(isReferrableApplicant({ status: 'ACTIVE', identityStatus: 'UNVERIFIED' })).toBe(true);
  });

  it('an INACTIVE profile is referrable for now (interim rule)', () => {
    expect(isReferrableApplicant({ status: 'INACTIVE', identityStatus: 'VERIFIED' })).toBe(true);
  });

  it('a RESTRICTED profile is not referrable', () => {
    expect(isReferrableApplicant({ status: 'RESTRICTED', identityStatus: 'VERIFIED' })).toBe(false);
  });

  it('an ACTIVE profile with a REJECTED identity is not referrable', () => {
    expect(isReferrableApplicant({ status: 'ACTIVE', identityStatus: 'REJECTED' })).toBe(false);
  });
});

describe('referJobToApplicantSchema', () => {
  it('accepts a valid applicant id with an optional note', () => {
    const parsed = referJobToApplicantSchema.parse({
      applicantId: '123e4567-e89b-12d3-a456-426614174000',
      note: 'Good fit — night shift preferred.',
    });
    expect(parsed.applicantId).toBe('123e4567-e89b-12d3-a456-426614174000');
    expect(parsed.note).toBe('Good fit — night shift preferred.');
  });

  it('accepts a missing note', () => {
    const parsed = referJobToApplicantSchema.parse({
      applicantId: '123e4567-e89b-12d3-a456-426614174000',
    });
    expect(parsed.note).toBeUndefined();
  });

  it('trims the note', () => {
    const parsed = referJobToApplicantSchema.parse({
      applicantId: '123e4567-e89b-12d3-a456-426614174000',
      note: '  hello  ',
    });
    expect(parsed.note).toBe('hello');
  });

  it('rejects a non-uuid applicant id', () => {
    expect(() => referJobToApplicantSchema.parse({ applicantId: 'not-a-uuid' })).toThrow();
  });

  it('rejects a note over 500 characters', () => {
    expect(() =>
      referJobToApplicantSchema.parse({
        applicantId: '123e4567-e89b-12d3-a456-426614174000',
        note: 'x'.repeat(501),
      }),
    ).toThrow();
  });
});

describe('listJobApplicantReferrals access', () => {
  it('lets a pure employer with no branch assignments view their own company job', async () => {
    const employer = actor(['EMPLOYER'], companyId);
    loadJob.mockResolvedValue(job);

    await expect(listJobApplicantReferrals(employer, job.id)).resolves.toEqual([]);
    expect(assertCityAccess).not.toHaveBeenCalled();
  });

  it('hides another company job from a pure employer', async () => {
    const employer = actor(['EMPLOYER'], companyId);
    loadJob.mockResolvedValue({ ...job, companyId: 'company-2' });

    await expect(listJobApplicantReferrals(employer, job.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(assertCityAccess).not.toHaveBeenCalled();
  });

  it('does not let an employer without a company membership view a job', async () => {
    loadJob.mockResolvedValue(job);

    await expect(listJobApplicantReferrals(actor(['EMPLOYER']), job.id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(assertCityAccess).not.toHaveBeenCalled();
  });

  it('keeps city-scope enforcement for staff', async () => {
    const staff = actor(['STAFF']);
    loadJob.mockResolvedValue(job);
    assertCityAccess.mockRejectedValue(new ScopeViolationError());

    await expect(listJobApplicantReferrals(staff, job.id)).rejects.toBeInstanceOf(
      ScopeViolationError,
    );
    expect(assertCityAccess).toHaveBeenCalledWith(staff, job.branchId, {
      entityType: 'job',
      entityId: job.id,
    });
  });

  it('continues to deny pure applicants', async () => {
    await expect(listJobApplicantReferrals(actor(['APPLICANT']), job.id)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(loadJob).not.toHaveBeenCalled();
  });
});
