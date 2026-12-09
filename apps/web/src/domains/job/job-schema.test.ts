import { describe, expect, it } from 'vitest';
import {
  createJobSchema,
  deriveMedicalCoverage,
  experienceLevelToMinYears,
  jobLocationSchema,
  jobRequirementsSchema,
  jobSkillsSchema,
  suggestMasterDataCode,
  updateJobSchema,
} from '@jobbank/shared';
import { jobMachine, publishReadinessIssues } from './machine';

// Regression test for the H9 finding: updateJobSchema used to be
// createJobSchema.partial(), and zod defaults survive .partial() — so a
// PATCH that only changed the title silently reset gender preference and
// every benefit/perk field to its default.
describe('job schemas', () => {
  const validCreate = {
    title: 'Driver',
    categoryCode: 'TRANSPORT',
    description: 'Drives the delivery van.',
    jobType: 'FULL_TIME',
    shift: 'ROTATING',
    shiftHours: 8,
    vacancies: 2,
  } as const;
  it('a partial update carries only the fields the caller sent', () => {
    const parsed = updateJobSchema.parse({ title: 'New title' });
    expect(parsed).toEqual({ title: 'New title' });
    expect('genderPreference' in parsed).toBe(false);
    expect('fuelAllowance' in parsed).toBe(false);
    expect('medicalCoverage' in parsed).toBe(false);
    expect('workFromHome' in parsed).toBe(false);
  });

  it('an explicit benefit value still passes through an update', () => {
    expect(
      updateJobSchema.parse({ fuelAllowance: true, medicalCoverage: 'COMPREHENSIVE' }),
    ).toEqual({
      fuelAllowance: true,
      medicalCoverage: 'COMPREHENSIVE',
    });
  });

  it('create still fills defaults for omitted fields', () => {
    const parsed = createJobSchema.parse({
      title: 'Driver',
      categoryCode: 'TRANSPORT',
      description: 'Drives the delivery van.',
      jobType: 'FULL_TIME',
      shift: 'ROTATING',
      shiftHours: 8,
      vacancies: 2,
    });
    expect(parsed.genderPreference).toBe('ANY');
    expect(parsed.fuelAllowance).toBe(false);
    expect(parsed.medicalCoverage).toBe('NONE');
    // Standard leave entitlement (2026-11-10): Annual 14 / Sick 10 / Casual 10.
    expect(parsed.annualLeaveDays).toBe(14);
    expect(parsed.sickLeaveDays).toBe(10);
    expect(parsed.casualLeaveDays).toBe(10);
  });

  // Job posting form fields (2026-11-10).
  it('create rejects a salary below the PKR 41,700 minimum', () => {
    expect(createJobSchema.safeParse({ ...validCreate, salaryMin: 41_699 }).success).toBe(false);
    expect(createJobSchema.safeParse({ ...validCreate, salaryMin: 41_700 }).success).toBe(true);
    expect(createJobSchema.safeParse({ ...validCreate, salaryMax: 40_000 }).success).toBe(false);
  });

  it('create accepts all shift types', () => {
    expect(createJobSchema.safeParse({ ...validCreate, shift: 'DAY' }).success).toBe(true);
    expect(createJobSchema.safeParse({ ...validCreate, shift: 'EVENING' }).success).toBe(true);
    expect(createJobSchema.safeParse({ ...validCreate, shift: 'NIGHT' }).success).toBe(true);
    expect(createJobSchema.safeParse({ ...validCreate, shift: 'FLEXIBLE' }).success).toBe(true);
  });

  it('create requires shift hours when the shift is Rotating', () => {
    const { shiftHours: _omitted, ...withoutHours } = validCreate;
    // Non-rotating shifts need no hours.
    expect(createJobSchema.safeParse({ ...withoutHours, shift: 'DAY' }).success).toBe(true);
    // Rotating needs hours.
    expect(createJobSchema.safeParse({ ...withoutHours, shift: 'ROTATING' }).success).toBe(false);
    expect(
      createJobSchema.safeParse({ ...validCreate, shift: 'ROTATING', shiftHours: 0 }).success,
    ).toBe(false);
    expect(
      createJobSchema.safeParse({ ...validCreate, shift: 'ROTATING', shiftHours: 25 }).success,
    ).toBe(false);
    expect(
      createJobSchema.safeParse({ ...validCreate, shift: 'ROTATING', shiftHours: 12 }).success,
    ).toBe(true);
  });

  it('create requires a bonus basis when a bonus tier is set', () => {
    expect(createJobSchema.safeParse({ ...validCreate, bonusTier: 'TIER_1' }).success).toBe(false);
    expect(
      createJobSchema.safeParse({
        ...validCreate,
        bonusTier: 'TIER_1',
        bonusBasis: 'GROSS',
      }).success,
    ).toBe(true);
    expect(createJobSchema.safeParse({ ...validCreate, bonusBasis: 'BASIC' }).success).toBe(false);
  });

  it('experience bands map to whole years for matching', () => {
    expect(experienceLevelToMinYears('FRESHER')).toBe(0);
    expect(experienceLevelToMinYears('BEGINNER')).toBe(0);
    expect(experienceLevelToMinYears('INTERMEDIATE')).toBe(1);
    expect(experienceLevelToMinYears('EXPERT')).toBe(3);
  });

  it('requirements reject months outside the chosen experience band', () => {
    expect(
      jobRequirementsSchema.safeParse({ experienceLevel: 'BEGINNER', minExperienceMonths: 12 })
        .success,
    ).toBe(false);
    expect(
      jobRequirementsSchema.safeParse({ experienceLevel: 'BEGINNER', minExperienceMonths: 6 })
        .success,
    ).toBe(true);
    expect(
      jobRequirementsSchema.safeParse({ experienceLevel: 'FRESHER', minExperienceMonths: 3 })
        .success,
    ).toBe(false);
  });

  it('requirements only allow English and Urdu', () => {
    expect(jobRequirementsSchema.safeParse({ languageCodes: ['URDU', 'ENGLISH'] }).success).toBe(
      true,
    );
    expect(jobRequirementsSchema.safeParse({ languageCodes: ['SINDHI'] }).success).toBe(false);
    expect(jobRequirementsSchema.safeParse({ languageCodes: ['ARABIC'] }).success).toBe(false);
  });

  it('medical cover is derived from the OPD / IPD limits', () => {
    expect(deriveMedicalCoverage(undefined, undefined)).toBe('NONE');
    expect(deriveMedicalCoverage(50_000, undefined)).toBe('BASIC');
    expect(deriveMedicalCoverage(undefined, 200_000)).toBe('BASIC');
    expect(deriveMedicalCoverage(50_000, 200_000)).toBe('COMPREHENSIVE');
  });

  // C4/M16: salary range and closing date guards on create.
  it('create rejects an inverted salary range', () => {
    const result = createJobSchema.safeParse({
      ...validCreate,
      salaryMin: 100_000,
      salaryMax: 50_000,
    });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual(['salaryMin']);
  });

  it('create rejects a salary above the 10,000,000 cap', () => {
    expect(createJobSchema.safeParse({ ...validCreate, salaryMin: 10_000_001 }).success).toBe(
      false,
    );
    expect(createJobSchema.safeParse({ ...validCreate, salaryMax: 10_000_000 }).success).toBe(true);
  });

  it('create rejects a closing date in the past', () => {
    const result = createJobSchema.safeParse({
      ...validCreate,
      closesAt: '2020-01-01T00:00:00.000Z',
    });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual(['closesAt']);
  });

  it('create accepts a future closing date and an equal salary range', () => {
    expect(
      createJobSchema.safeParse({
        ...validCreate,
        salaryMin: 50_000,
        salaryMax: 50_000,
        closesAt: '2999-01-01T00:00:00.000Z',
      }).success,
    ).toBe(true);
  });

  // M16: the field-level cap also applies to PATCH (the merged-range check
  // lives in updateJob, which needs a stored row, so it is not unit-tested
  // here).
  it('update rejects a salary above the 10,000,000 cap', () => {
    expect(updateJobSchema.safeParse({ salaryMin: 10_000_001 }).success).toBe(false);
    expect(updateJobSchema.safeParse({ salaryMax: 10_000_000 }).success).toBe(true);
  });

  // C5: a location update must carry something to save.
  it('location rejects an empty body', () => {
    expect(jobLocationSchema.safeParse({}).success).toBe(false);
  });

  // 2026-12-09: the map pin is optional — the address text is the
  // location, so an address + city without a pin is accepted.
  it('location accepts an address without a pin', () => {
    const result = jobLocationSchema.safeParse({
      addressLine: '123 Main Street',
      cityCode: 'KARACHI',
    });
    expect(result.success).toBe(true);
  });

  it('location accepts a saved company location on its own', () => {
    expect(
      jobLocationSchema.safeParse({
        companyLocationId: '00000000-0000-4000-8000-000000000000',
      }).success,
    ).toBe(true);
  });

  it('location accepts a full ad-hoc address with a pin in Pakistan', () => {
    expect(
      jobLocationSchema.safeParse({
        addressLine: '123 Main Street',
        cityCode: 'KARACHI',
        location: { lat: 24.8607, lng: 67.0011 },
      }).success,
    ).toBe(true);
  });

  it('location rejects a pin outside Pakistan', () => {
    // London — in range for lat/lng, outside the Pakistan bounds.
    const result = jobLocationSchema.safeParse({
      addressLine: '10 Downing Street',
      cityCode: 'KARACHI',
      location: { lat: 51.5034, lng: -0.1276 },
    });
    expect(result.success).toBe(false);
  });

  // L15: duplicate skill codes are rejected, like applicant skills.
  it('job skills reject a duplicate skillCode', () => {
    const result = jobSkillsSchema.safeParse({
      skills: [
        { skillCode: 'DRIVING', required: true, minLevel: 'BEGINNER' },
        { skillCode: 'DRIVING', required: false, minLevel: 'INTERMEDIATE' },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('job skills accept distinct skill codes', () => {
    expect(
      jobSkillsSchema.safeParse({
        skills: [
          { skillCode: 'DRIVING', required: true, minLevel: 'BEGINNER' },
          { skillCode: 'WELDING', required: false, minLevel: 'INTERMEDIATE' },
        ],
      }).success,
    ).toBe(true);
  });

  // 2026-12-02: skills are manual free text — "React" / "Next.js" are
  // not in the seeded master-data list, yet the job must save. The
  // schema accepts any typed value; saveJobSkills normalises it to a
  // master-data code and auto-creates the SKILL entry.
  it('job skills accept free-text skills not in the seeded list', () => {
    expect(
      jobSkillsSchema.safeParse({
        skills: [
          { skillCode: 'React', required: false, minLevel: 'INTERMEDIATE' },
          { skillCode: 'Next.js', required: false, minLevel: 'BEGINNER' },
        ],
      }).success,
    ).toBe(true);
  });

  it('free-text skills normalise to master-data codes', () => {
    expect(suggestMasterDataCode('React')).toBe('REACT');
    expect(suggestMasterDataCode('Next.js')).toBe('NEXT_JS');
    expect(suggestMasterDataCode('MS Excel')).toBe('MS_EXCEL');
    expect(suggestMasterDataCode('react')).toBe('REACT');
  });
});

// H16: the staff FORCE_CLOSE transition — the old CLOSE event was
// EMPLOYER-only, so staff force-close could never succeed.
describe('job publish readiness', () => {
  it('allows a valid DRAFT with a saved location and future close date', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    expect(
      publishReadinessIssues({
        hasLocation: true,
        closesAt: new Date('2027-01-01T12:00:00Z'),
        now,
      }),
    ).toEqual([]);
    expect(jobMachine.check('DRAFT', 'PUBLISH', {}, ['EMPLOYER'])).toMatchObject({
      ok: true,
      to: 'OPEN',
    });
  });

  it('returns specific issues for missing location and past close date', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    expect(
      publishReadinessIssues({
        hasLocation: false,
        closesAt: new Date('2026-11-01T12:00:00Z'),
        now,
      }),
    ).toEqual([
      {
        path: 'closesAt',
        message: 'Closing date has passed; set a future date before publishing',
      },
      { path: 'location', message: 'Add a work location before publishing' },
    ]);
  });
});

describe('job machine FORCE_CLOSE', () => {
  it('a verifier can force-close an OPEN job', () => {
    expect(jobMachine.check('OPEN', 'FORCE_CLOSE', {}, ['VERIFIER'])).toMatchObject({
      ok: true,
      to: 'CLOSED',
    });
  });

  it('a branch admin and a super admin can force-close a PAUSED job', () => {
    expect(jobMachine.check('PAUSED', 'FORCE_CLOSE', {}, ['BRANCH_ADMIN'])).toMatchObject({
      ok: true,
      to: 'CLOSED',
    });
    expect(jobMachine.check('PAUSED', 'FORCE_CLOSE', {}, ['SUPER_ADMIN'])).toMatchObject({
      ok: true,
      to: 'CLOSED',
    });
  });

  it('staff and employers cannot force-close', () => {
    expect(jobMachine.check('OPEN', 'FORCE_CLOSE', {}, ['STAFF']).ok).toBe(false);
    expect(jobMachine.check('OPEN', 'FORCE_CLOSE', {}, ['EMPLOYER']).ok).toBe(false);
  });

  it('a DRAFT job cannot be force-closed', () => {
    expect(jobMachine.check('DRAFT', 'FORCE_CLOSE', {}, ['VERIFIER']).ok).toBe(false);
  });

  it('the employer CLOSE transition is unchanged (EMPLOYER-only)', () => {
    expect(jobMachine.check('OPEN', 'CLOSE', {}, ['EMPLOYER'])).toMatchObject({
      ok: true,
      to: 'CLOSED',
    });
    expect(jobMachine.check('OPEN', 'CLOSE', {}, ['VERIFIER']).ok).toBe(false);
  });
});

// 2026-11-12: the employer field restrictions were LIFTED — the company
// may fully edit its own job in any editable status (DRAFT / OPEN /
// PAUSED). The restriction helpers (employerRestrictedUpdateFields et al.)
// were deleted from rules.ts; the only remaining server gates are
// jobEditability and the suspension freeze (profile.ts, needs a DB). What
// is pinned here DB-free: the PATCH / requirements schemas still accept
// every formerly staff-only field, and the company is still never
// changeable via the employer PATCH.
describe('employer job editing (restrictions lifted 2026-11-12)', () => {
  it('the PATCH schema accepts every formerly staff-only field', () => {
    const parsed = updateJobSchema.parse({
      title: 'Driver',
      categoryCode: 'TRANSPORT',
      jobType: 'FULL_TIME',
      shift: 'ROTATING',
      shiftHours: 8,
      designationCode: 'DRIVER',
      genderPreference: 'ANY',
      vacancies: 2,
      salaryMin: 50_000,
      salaryMax: 80_000,
      closesAt: '2999-01-01T00:00:00.000Z',
      medicalCoverage: 'BASIC',
      opdLimit: 50_000,
      ipdLimit: 200_000,
      medicalCoverageScope: 'FAMILY',
      bonusTier: 'TIER_1',
      bonusBasis: 'GROSS',
      bonusAmountPkr: 25_000,
      bonusFrequency: 'ANNUAL',
    });
    expect(parsed.title).toBe('Driver');
    expect(parsed.salaryMin).toBe(50_000);
    expect(parsed.closesAt).toBe('2999-01-01T00:00:00.000Z');
    expect(parsed.bonusTier).toBe('TIER_1');
  });

  it('the requirements schema accepts the formerly staff-only fields', () => {
    const parsed = jobRequirementsSchema.parse({
      educationLevelCode: 'BACHELORS',
      minExperienceYears: 3,
      experienceLevel: 'EXPERT',
      minExperienceMonths: 36,
      languageCodes: ['URDU'],
      otherRequirements: 'Must hold a valid licence.',
    });
    expect(parsed.educationLevelCode).toBe('BACHELORS');
    expect(parsed.languageCodes).toEqual(['URDU']);
  });

  it('the company is never changeable via the employer PATCH: companyId is stripped', () => {
    const parsed = updateJobSchema.parse({
      companyId: '00000000-0000-4000-8000-000000000001',
      title: 'New title',
    });
    expect('companyId' in parsed).toBe(false);
    expect(parsed).toEqual({ title: 'New title' });
  });
});
