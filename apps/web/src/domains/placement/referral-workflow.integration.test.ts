/**
 * 2026-12-15 — complete referral workflow, end to end through the real
 * API routes: Staff refers an applicant to the employer → FORWARDED +
 * notifications → employer list/detail shows the candidate (PII stripped)
 * → employer schedules an interview → hold → extend offer → applicant
 * accepts → HIRED with the vacancy filled. Plus the reject path, the
 * vacancy cap on offers, and the permission/visibility guards.
 *
 * Needs a live Postgres test database (integration project globalSetup
 * seeds it). Run with:
 *   pnpm --filter @jobbank/web exec vitest run --project integration \
 *     src/domains/placement/referral-workflow.integration.test.ts
 */
import { schema } from '@jobbank/db';
import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POST as acceptRoute } from '@/app/api/v1/applications/[id]/accept/route';
import { POST as decisionRoute } from '@/app/api/v1/applications/[id]/employer-decision/route';
import { POST as employerInterviewRoute } from '@/app/api/v1/applications/[id]/employer-interview/route';
import { POST as candidateReferralsRoute } from '@/app/api/v1/jobs/[id]/candidate-referrals/route';
import { POST as registerCounter } from '@/app/api/v1/applicants/counter/route';
import { POST as shortlistRoute } from '@/app/api/v1/applications/route';
import { loadActor } from '@/domains/auth';
import { getApplicationForEmployer, listReferralsForJob } from '@/domains/placement';
import { NotFoundError } from '@/domains/shared/errors';
import { resetMemoryRateLimits } from '@/domains/shared/rate-limit';
import { db } from '@/lib/db';
import { call, randomPhone, signInApplicant, signInWith2fa, type Jar } from '@/test/api-client';

let staff: Jar;
let employer: Jar;
let employerId: string;
let khiId: string;
let companyId: string;

const randomCnic = () => '4' + String(Math.floor(1e11 + Math.random() * 8.99e11));
const futureIso = (hours: number) => new Date(Date.now() + hours * 60 * 60_000).toISOString();

async function makeJob(vacancies: number): Promise<string> {
  const [job] = await db
    .insert(schema.jobs)
    .values({
      companyId,
      branchId: khiId,
      title: 'Referral Workflow Test Job',
      categoryCode: 'CALL_CENTRE',
      description: 'Job used by the referral-workflow integration tests.',
      jobType: 'FULL_TIME',
      shift: 'ROTATING',
      shiftHours: 8,
      vacancies,
      status: 'OPEN',
      createdBy: employerId,
    })
    .returning();
  return job!.id;
}

async function registerApplicant(name: string) {
  const phone = randomPhone();
  const created = await call(registerCounter, '/api/v1/applicants/counter', {
    method: 'POST',
    jar: staff,
    headers: { 'idempotency-key': crypto.randomUUID() },
    body: {
      fullName: name,
      fatherName: 'Workflow Father',
      cnic: randomCnic(),
      dateOfBirth: '1992-05-20',
      gender: 'FEMALE',
      phone,
      consentConfirmed: true,
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return { applicantId: created.body.data.id as string, phone };
}

const refer = (jobId: string, applicantId: string, jar: Jar = staff) =>
  call(candidateReferralsRoute, `/api/v1/jobs/${jobId}/candidate-referrals`, {
    method: 'POST',
    jar,
    params: { id: jobId },
    body: { applicantId, note: 'Strong match, available immediately.' },
  });

const decide = (applicationId: string, body: unknown, jar: Jar = employer) =>
  call(decisionRoute, `/api/v1/applications/${applicationId}/employer-decision`, {
    method: 'POST',
    jar,
    params: { id: applicationId },
    body,
  });

beforeAll(async () => {
  staff = await signInWith2fa('staff.khi@jobbank.local');
  employer = await signInWith2fa('employer@jobbank.local');
  const [khi] = await db
    .select()
    .from(schema.branches)
    .where(eq(schema.branches.code, 'KHI-GULSHAN'));
  khiId = khi!.id;
  const [owner] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, 'employer@jobbank.local'));
  employerId = owner!.id;
  const [member] = await db
    .select()
    .from(schema.companyMembers)
    .where(eq(schema.companyMembers.userId, employerId));
  companyId = member!.companyId;
});

beforeEach(() => resetMemoryRateLimits());

describe('complete referral workflow (2026-12-15)', () => {
  it('staff refers → employer sees, interviews, holds, offers → applicant accepts → HIRED', async () => {
    const jobId = await makeJob(1);
    const { applicantId, phone } = await registerApplicant('Workflow Candidate');

    // Staff refers straight from the job (one step).
    const referred = await refer(jobId, applicantId);
    expect(referred.status, JSON.stringify(referred.body)).toBe(201);
    expect(referred.body.data.status).toBe('FORWARDED');
    const applicationId = referred.body.data.id as string;

    // Both sides notified.
    const [applicantRow] = await db
      .select({ userId: schema.applicants.userId })
      .from(schema.applicants)
      .where(eq(schema.applicants.id, applicantId));
    const applicantNotes = await db
      .select()
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, applicantRow!.userId),
          eq(schema.notifications.type, 'APPLICANT_REFERRED'),
        ),
      );
    expect(applicantNotes.length).toBeGreaterThan(0);
    const employerNotes = await db
      .select()
      .from(schema.notifications)
      .where(
        and(
          eq(schema.notifications.userId, employerId),
          eq(schema.notifications.type, 'APPLICANT_REFERRED'),
        ),
      );
    expect(employerNotes.length).toBeGreaterThan(0);

    // Employer list + detail show the candidate, PII stripped.
    const employerActor = await loadActor(employerId);
    const list = await listReferralsForJob(employerActor, jobId);
    expect(list.map((r) => r.id)).toContain(applicationId);
    expect(list.find((r) => r.id === applicationId)?.applicantName).toBe('Workflow Candidate');
    const detail = await getApplicationForEmployer(employerActor, applicationId);
    expect(detail.applicant.fullName).toBe('Workflow Candidate');
    expect(detail.applicant).not.toHaveProperty('cnic');
    expect(detail.applicant).not.toHaveProperty('fatherName');
    expect(detail.applicant).not.toHaveProperty('dateOfBirth');
    expect(detail.applicant).not.toHaveProperty('email');
    expect(detail.applicant).not.toHaveProperty('phone');

    // Employer schedules their interview.
    const interview = await call(
      employerInterviewRoute,
      `/api/v1/applications/${applicationId}/employer-interview`,
      {
        method: 'POST',
        jar: employer,
        params: { id: applicationId },
        body: { interviewAt: futureIso(48), interviewLocation: 'Head office, Karachi' },
      },
    );
    expect(interview.status, JSON.stringify(interview.body)).toBe(201);
    expect(interview.body.data.status).toBe('EMPLOYER_INTERVIEW_SCHEDULED');

    // Hold, then extend the offer from ON_HOLD.
    const held = await decide(applicationId, { decision: 'HOLD', note: 'Waiting on budget.' });
    expect(held.status, JSON.stringify(held.body)).toBe(200);
    expect(held.body.data.status).toBe('ON_HOLD');

    const offered = await decide(applicationId, { decision: 'ACCEPT' });
    expect(offered.status, JSON.stringify(offered.body)).toBe(200);
    expect(offered.body.data.status).toBe('OFFER_EXTENDED');
    expect(offered.body.data.employerDecision).toBe('ACCEPTED');

    // A second candidate cannot be offered the same single vacancy.
    const second = await registerApplicant('Second Candidate');
    const secondReferred = await refer(jobId, second.applicantId);
    expect(secondReferred.status, JSON.stringify(secondReferred.body)).toBe(201);
    const overOffer = await decide(secondReferred.body.data.id as string, { decision: 'ACCEPT' });
    expect(overOffer.status).toBe(409);

    // Applicant accepts → HIRED, vacancy filled, job FILLED.
    const applicantJar = await signInApplicant(phone);
    const accepted = await call(acceptRoute, `/api/v1/applications/${applicationId}/accept`, {
      method: 'POST',
      jar: applicantJar,
      params: { id: applicationId },
      body: {},
    });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    expect(accepted.body.data.status).toBe('HIRED');
    const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId));
    expect(job!.vacanciesFilled).toBe(1);
    expect(job!.status).toBe('FILLED');
  });

  it('employer rejects with a reason; reject without a reason is refused', async () => {
    const jobId = await makeJob(2);
    const { applicantId } = await registerApplicant('Rejected Candidate');
    const referred = await refer(jobId, applicantId);
    expect(referred.status, JSON.stringify(referred.body)).toBe(201);
    const applicationId = referred.body.data.id as string;

    const noReason = await decide(applicationId, { decision: 'REJECT' });
    expect(noReason.status).toBe(422);

    const rejected = await decide(applicationId, {
      decision: 'REJECT',
      note: 'Needs more experience for this role.',
    });
    expect(rejected.status, JSON.stringify(rejected.body)).toBe(200);
    expect(rejected.body.data.status).toBe('EMPLOYER_REJECTED');
    expect(rejected.body.data.employerDecision).toBe('REJECTED');

    // A decided candidate cannot be decided again.
    const again = await decide(applicationId, { decision: 'ACCEPT' });
    expect(again.status).toBe(409);
  });

  it('guards: staff cannot decide, pre-referral candidates are invisible to employers', async () => {
    const jobId = await makeJob(2);
    const { applicantId } = await registerApplicant('Guarded Candidate');

    // Shortlisted only — not referred yet, so the employer must not see it.
    const shortlisted = await call(shortlistRoute, '/api/v1/applications', {
      method: 'POST',
      jar: staff,
      body: { applicantId, jobId },
    });
    expect(shortlisted.status, JSON.stringify(shortlisted.body)).toBe(201);
    const applicationId = shortlisted.body.data.id as string;

    const employerActor = await loadActor(employerId);
    await expect(getApplicationForEmployer(employerActor, applicationId)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    const list = await listReferralsForJob(employerActor, jobId);
    expect(list.map((r) => r.id)).not.toContain(applicationId);

    // Refer, then staff (not the employer) tries to decide → 403.
    const referred = await refer(jobId, applicantId);
    expect(referred.status, JSON.stringify(referred.body)).toBe(201);
    const staffDecision = await decide(applicationId, { decision: 'ACCEPT' }, staff);
    expect(staffDecision.status).toBe(403);
  });
});
