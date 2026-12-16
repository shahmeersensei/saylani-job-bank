import { schema } from '@jobbank/db';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GET as listJobs, POST as createStaffJob } from '@/app/api/v1/jobs/route';
import { POST as createOwnJob } from '@/app/api/v1/jobs/me/route';
import { resetMemoryRateLimits } from '@/domains/shared/rate-limit';
import { db } from '@/lib/db';
import { call, signInWith2fa, type Jar } from '@/test/api-client';

const us = schema.users;
const co = schema.companies;
const j = schema.jobs;
const jl = schema.jobLocations;
const mo = schema.matchOutbox;

const tag = Date.now().toString(36);

let KHI: string;
let companyId: string;
let staffJar: Jar;
let verifierJar: Jar;
let employerJar: Jar;
let jobA: string;
let jobB: string;
let jobC: string;

beforeAll(async () => {
  KHI = (
    await db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(eq(schema.branches.code, 'KHI-GULSHAN'))
  )[0]!.id;

  const employerUserId = (
    await db.select({ id: us.id }).from(us).where(eq(us.email, 'employer@jobbank.local'))
  )[0]!.id;

  const company = (
    await db
      .insert(co)
      .values({
        branchId: KHI,
        legalName: `Search Filter Traders ${tag}`,
        legalStructure: 'PRIVATE_LIMITED',
        ntn: String(Math.floor(1e6 + Math.random() * 9e6)),
        industryCode: 'RETAIL',
        sizeBand: '1_10',
        status: 'VERIFIED',
        verifiedAt: new Date(),
        createdBy: employerUserId,
      })
      .returning({ id: co.id })
  )[0]!;
  companyId = company.id;

  staffJar = await signInWith2fa('staff.khi@jobbank.local');
  verifierJar = await signInWith2fa('verifier.khi@jobbank.local');
  employerJar = await signInWith2fa('employer@jobbank.local');

  const [a] = await db
    .insert(j)
    .values({
      companyId,
      branchId: KHI,
      title: `Delivery Rider ${tag}`,
      categoryCode: 'DRIVING_DELIVERY',
      description: 'Deliver parcels across Gulshan.',
      jobType: 'FULL_TIME',
      shift: 'DAY',
      vacancies: 3,
      salaryMin: 50000,
      salaryMax: 80000,
      status: 'OPEN',
      createdBy: employerUserId,
    })
    .returning({ id: j.id });
  jobA = a!.id;
  await db.insert(jl).values({
    jobId: jobA,
    addressLine: 'Gulshan-e-Iqbal, Karachi',
    cityCode: 'KARACHI',
    location: sql`ST_SetSRID(ST_MakePoint(67.0899, 24.9256), 4326)::geography`,
  });

  const [b] = await db
    .insert(j)
    .values({
      companyId,
      branchId: KHI,
      title: `Night Security Guard ${tag}`,
      categoryCode: 'SECURITY',
      description: 'Guard the warehouse overnight.',
      jobType: 'PART_TIME',
      shift: 'NIGHT',
      vacancies: 2,
      // Minimum salary PKR 41,700 (2026-11-10) — the old 30,000/40,000
      // range would violate the jobs_salary_min_floor check.
      salaryMin: 41700,
      salaryMax: 44000,
      status: 'PAUSED',
      createdBy: employerUserId,
    })
    .returning({ id: j.id });
  jobB = b!.id;
  await db.insert(jl).values({
    jobId: jobB,
    addressLine: 'Johar Town, Lahore',
    cityCode: 'LAHORE',
    location: sql`ST_SetSRID(ST_MakePoint(74.2728, 31.4697), 4326)::geography`,
  });

  // No salary listed at all: a salary filter must never match it.
  const [c] = await db
    .insert(j)
    .values({
      companyId,
      branchId: KHI,
      title: `Day Shift Helper ${tag}`,
      categoryCode: 'DRIVING_DELIVERY',
      description: 'Help load parcels during the day.',
      jobType: 'FULL_TIME',
      shift: 'DAY',
      vacancies: 1,
      status: 'OPEN',
      createdBy: employerUserId,
    })
    .returning({ id: j.id });
  jobC = c!.id;
  await db.insert(jl).values({
    jobId: jobC,
    addressLine: 'Gulshan-e-Iqbal, Karachi',
    cityCode: 'KARACHI',
    location: sql`ST_SetSRID(ST_MakePoint(67.0899, 24.9256), 4326)::geography`,
  });
});

beforeEach(() => resetMemoryRateLimits());

describe('job search and filtering', () => {
  const find = async (qs: string) =>
    (await call(listJobs, `/api/v1/jobs?${qs}`, { jar: staffJar })).body.data.items as {
      id: string;
      companyName: string | null;
      cityLabel: string | null;
    }[];
  const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

  it('searches titles, descriptions and company names', async () => {
    expect(ids(await find(`q=${encodeURIComponent(`Delivery Rider ${tag}`)}`))).toEqual([jobA]);
    expect(ids(await find('q=warehouse'))).toContain(jobB);
    expect(ids(await find('q=warehouse'))).not.toContain(jobA);
    expect(ids(await find(`q=${encodeURIComponent(`Search Filter Traders ${tag}`)}`))).toEqual(
      expect.arrayContaining([jobA, jobB]),
    );
  });

  it('rejects direct job inserts for unverified companies', async () => {
    const employerUserId = (
      await db.select({ id: us.id }).from(us).where(eq(us.email, 'employer@jobbank.local'))
    )[0]!.id;
    const [company] = await db
      .insert(co)
      .values({
        branchId: KHI,
        legalName: `Unverified Job Insert ${tag}`,
        legalStructure: 'PRIVATE_LIMITED',
        industryCode: 'RETAIL',
        sizeBand: '1_10',
        status: 'DRAFT',
        createdBy: employerUserId,
      })
      .returning({ id: co.id });

    try {
      await expect(
        db.insert(j).values({
          companyId: company!.id,
          branchId: KHI,
          title: `Blocked Job ${tag}`,
          categoryCode: 'DRIVING_DELIVERY',
          description: 'This posting must be rejected.',
          jobType: 'FULL_TIME',
          shift: 'DAY',
          vacancies: 1,
          createdBy: employerUserId,
        }),
      ).rejects.toMatchObject({ cause: { constraint_name: 'jobs_company_verified' } });
    } finally {
      await db.delete(co).where(eq(co.id, company!.id));
    }
  });

  it('filters by status, type, category, shift and location city', async () => {
    expect(ids(await find('status=PAUSED'))).toContain(jobB);
    expect(ids(await find('status=PAUSED'))).not.toContain(jobA);
    expect(ids(await find('status=OPEN'))).toContain(jobA);
    expect(ids(await find('jobType=PART_TIME'))).toContain(jobB);
    expect(ids(await find('jobType=PART_TIME'))).not.toContain(jobA);
    expect(ids(await find('categoryCode=SECURITY'))).toContain(jobB);
    expect(ids(await find('categoryCode=SECURITY'))).not.toContain(jobA);
    expect(ids(await find('shift=NIGHT'))).toContain(jobB);
    expect(ids(await find('shift=NIGHT'))).not.toContain(jobA);
    expect(ids(await find('cityCode=LAHORE'))).toContain(jobB);
    expect(ids(await find('cityCode=LAHORE'))).not.toContain(jobA);
    expect(ids(await find('cityCode=KARACHI'))).toContain(jobA);
    expect(ids(await find('cityCode=KARACHI'))).not.toContain(jobB);
  });

  it('combines filters, and returns company and city on each row', async () => {
    const openKhi = await find('status=OPEN&cityCode=KARACHI');
    expect(ids(openKhi)).toContain(jobA);
    expect(ids(await find('status=OPEN&cityCode=LAHORE'))).not.toContain(jobA);
    expect(ids(await find('status=OPEN&cityCode=LAHORE'))).not.toContain(jobB);

    const rowA = openKhi.find((r) => r.id === jobA)!;
    expect(rowA.companyName).toContain(`Search Filter Traders ${tag}`);
    expect(rowA.cityLabel).toEqual(expect.any(String));
  });

  it('accepts several values for one filter, like sidebar checkboxes', async () => {
    expect(ids(await find('status=OPEN&status=PAUSED'))).toEqual(
      expect.arrayContaining([jobA, jobB]),
    );
    expect(ids(await find('jobType=FULL_TIME&jobType=PART_TIME'))).toEqual(
      expect.arrayContaining([jobA, jobB]),
    );
    expect(ids(await find('cityCode=KARACHI&cityCode=LAHORE'))).toEqual(
      expect.arrayContaining([jobA, jobB]),
    );
    // A single value still works exactly as before.
    expect(ids(await find('status=OPEN'))).toContain(jobA);
    expect(ids(await find('status=OPEN'))).not.toContain(jobB);
  });

  it('filters by salary range overlap, and skips jobs with no salary listed', async () => {
    expect(ids(await find('salaryMin=45000'))).toContain(jobA);
    expect(ids(await find('salaryMin=45000'))).not.toContain(jobB);
    expect(ids(await find('salaryMin=45000'))).not.toContain(jobC);
    expect(ids(await find('salaryMax=43000'))).toContain(jobB);
    expect(ids(await find('salaryMax=43000'))).not.toContain(jobA);
    expect(ids(await find('salaryMin=35000&salaryMax=55000'))).toEqual(
      expect.arrayContaining([jobA, jobB]),
    );
    expect(ids(await find('salaryMin=35000&salaryMax=55000'))).not.toContain(jobC);
    expect(
      (await call(listJobs, '/api/v1/jobs?salaryMin=90000&salaryMax=10000', { jar: staffJar }))
        .status,
    ).toBe(422);
    expect(
      (await call(listJobs, '/api/v1/jobs?salaryMin=not-a-number', { jar: staffJar })).status,
    ).toBe(422);
  });

  it('rejects an unknown filter value instead of silently returning everything', async () => {
    expect((await call(listJobs, '/api/v1/jobs?jobType=BOGUS', { jar: staffJar })).status).toBe(
      422,
    );
  });
});

// 2026-12-09: a verifier-posted job goes live (OPEN) at creation, staff can
// no longer post jobs at all, and an employer-posted job is still a draft.
describe('verifier job posting', () => {
  const staffPostBody = (title: string) => ({
    companyId,
    title,
    categoryCode: 'DRIVING_DELIVERY',
    description: 'Deliver parcels across Gulshan for a verified company.',
    jobType: 'FULL_TIME',
    shift: 'DAY',
    vacancies: 2,
    salaryMin: 50000,
    salaryMax: 80000,
    location: {
      addressLine: 'Gulshan-e-Iqbal, Karachi',
      cityCode: 'KARACHI',
      location: { lat: 24.9256, lng: 67.0899 },
    },
  });

  it('a verifier-posted job goes live (OPEN) with matching enqueued', async () => {
    const { status, body } = await call(createStaffJob, '/api/v1/jobs', {
      jar: verifierJar,
      method: 'POST',
      body: staffPostBody(`Verifier Rider ${tag}`),
    });
    expect(status).toBe(201);
    expect(body.data.status).toBe('OPEN');
    expect(body.data.publishedAt).toBeTruthy();
    const [outbox] = await db.select().from(mo).where(eq(mo.dedupeKey, body.data.id));
    expect(outbox).toBeDefined();
    expect(outbox!.eventType).toBe('JOB_MATCH_REQUESTED');
    expect(outbox!.status).toBe('PENDING');
    const [savedLocation] = await db.select().from(jl).where(eq(jl.jobId, body.data.id));
    expect(savedLocation).toBeDefined();
  });

  // 2026-12-09: the map pin is optional — the address text the verifier
  // typed is the location. A job posted with address + city only (the
  // geocoder found no match, so no pin) still goes live, keeps a
  // job_locations row with a NULL pin, and still enqueues matching.
  it('a verifier-posted job goes live with address text only (no pin)', async () => {
    const { status, body } = await call(createStaffJob, '/api/v1/jobs', {
      jar: verifierJar,
      method: 'POST',
      body: {
        ...staffPostBody(`Verifier No-Pin Rider ${tag}`),
        location: {
          addressLine: 'Millennium Mall, Gulshan-e-Iqbal',
          cityCode: 'KARACHI',
        },
      },
    });
    expect(status).toBe(201);
    expect(body.data.status).toBe('OPEN');
    expect(body.data.publishedAt).toBeTruthy();
    const [savedLocation] = await db.select().from(jl).where(eq(jl.jobId, body.data.id));
    expect(savedLocation).toBeDefined();
    expect(savedLocation!.addressLine).toBe('Millennium Mall, Gulshan-e-Iqbal');
    expect(savedLocation!.cityCode).toBe('KARACHI');
    expect(savedLocation!.location).toBeNull();
    const [outbox] = await db.select().from(mo).where(eq(mo.dedupeKey, body.data.id));
    expect(outbox).toBeDefined();
    expect(outbox!.eventType).toBe('JOB_MATCH_REQUESTED');
    expect(outbox!.status).toBe('PENDING');
  });

  it('staff can no longer post jobs', async () => {
    const { status } = await call(createStaffJob, '/api/v1/jobs', {
      jar: staffJar,
      method: 'POST',
      body: staffPostBody(`Staff Rider ${tag}`),
    });
    expect(status).toBe(403);
  });

  it('an employer-posted job is still a draft', async () => {
    const { status, body } = await call(createOwnJob, '/api/v1/jobs/me', {
      jar: employerJar,
      method: 'POST',
      body: {
        title: `Employer Rider ${tag}`,
        categoryCode: 'DRIVING_DELIVERY',
        description: 'Deliver parcels across Gulshan for our own company.',
        jobType: 'FULL_TIME',
        shift: 'DAY',
        vacancies: 1,
        salaryMin: 50000,
        salaryMax: 60000,
      },
    });
    expect(status).toBe(200);
    expect(body.data.status).toBe('DRAFT');
  });
});
