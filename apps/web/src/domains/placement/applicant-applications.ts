import 'server-only';
import { schema } from '@jobbank/db';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { runCommand, type RequestContext } from '@/domains/shared/audit';
import { notifyBranchAdmins } from '@/domains/notifications';
import {
  ConflictError,
  ForbiddenError,
  isUniqueViolation,
  NotFoundError,
} from '@/domains/shared/errors';
import {
  assertCityAccess,
  assertPermission,
  assertRole,
  branchScope,
  type Actor,
} from '@/domains/shared/scope';
import { enforceRateLimit } from '@/domains/shared/rate-limit';
import { db } from '@/lib/db';
import { lockAndTransitionApplication } from './machine';

type SignedIn = RequestContext & { actor: Actor };
const applications = schema.applications;
const applicants = schema.applicants;
const jobs = schema.jobs;
const companies = schema.companies;
const branches = schema.branches;
const referrals = schema.jobApplicantReferrals;

export const applyToJobSchema = z.object({
  jobId: z.uuid(),
  referralId: z.uuid().optional(),
});
export type ApplyToJobInput = z.infer<typeof applyToJobSchema>;

export const reviewApplicantApplicationSchema = z.object({
  decision: z.enum(['SHORTLIST', 'REJECT']),
});
export type ReviewApplicantApplicationInput = z.infer<typeof reviewApplicantApplicationSchema>;

export interface SubmittedApplication {
  id: string;
  applicantId: string;
  applicantName: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  appliedAt: string;
}

export async function applyToJob(
  ctx: SignedIn,
  input: ApplyToJobInput,
): Promise<{ id: string; jobId: string; status: 'APPLIED'; referralId: string | null }> {
  if (ctx.actor.roles.length !== 1 || ctx.actor.roles[0] !== 'APPLICANT') {
    throw new ForbiddenError('Only a job seeker account can apply for public jobs');
  }
  assertPermission(ctx.actor, 'applicant:self');
  await enforceRateLimit(
    'applicant-job-apply',
    ctx.actor.userId,
    { limit: 10, windowSeconds: 3600 },
    'You have applied to too many jobs recently. Try again later.',
  );

  const [applicant] = await db
    .select({
      id: applicants.id,
      branchId: applicants.branchId,
      fullName: applicants.fullName,
      status: applicants.status,
      identityStatus: applicants.identityStatus,
    })
    .from(applicants)
    .where(eq(applicants.userId, ctx.actor.userId));
  if (!applicant) {
    throw new ConflictError('Create your applicant profile before applying for a job');
  }
  if (applicant.status !== 'ACTIVE' || applicant.identityStatus === 'REJECTED') {
    throw new ForbiddenError('Your applicant profile is not currently eligible to apply');
  }
  if (!applicant.branchId) {
    throw new ConflictError(
      'Complete your profile location and select a Job Bank branch before applying',
    );
  }

  const [job] = await db
    .select({
      id: jobs.id,
      branchId: jobs.branchId,
      title: jobs.title,
    })
    .from(jobs)
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(eq(jobs.id, input.jobId));
  if (!job) throw new NotFoundError('Job', input.jobId);

  const [applicantBranch, jobBranch] = await Promise.all([
    db.select({ city: branches.city }).from(branches).where(eq(branches.id, applicant.branchId)),
    db.select({ city: branches.city }).from(branches).where(eq(branches.id, job.branchId)),
  ]);
  if (!applicantBranch[0] || !jobBranch[0]) {
    throw new NotFoundError('Job Bank branch');
  }
  if (applicantBranch[0].city.trim().toLowerCase() !== jobBranch[0].city.trim().toLowerCase()) {
    throw new ForbiddenError(
      'This job is outside your Job Bank branch city. Contact your branch for help applying.',
    );
  }

  const [referral] = await db
    .select({ id: referrals.id })
    .from(referrals)
    .where(and(eq(referrals.jobId, job.id), eq(referrals.applicantId, applicant.id)));
  if (input.referralId && referral?.id !== input.referralId) {
    throw new NotFoundError('Job referral', input.referralId);
  }

  try {
    const applicationId = await runCommand(ctx, async ({ tx, audit }) => {
      const [lockedJob] = await tx
        .select({
          id: jobs.id,
          branchId: jobs.branchId,
          companyId: jobs.companyId,
          status: jobs.status,
          closesAt: jobs.closesAt,
          vacancies: jobs.vacancies,
          vacanciesFilled: jobs.vacanciesFilled,
        })
        .from(jobs)
        .where(eq(jobs.id, job.id))
        .for('update');
      if (!lockedJob) throw new NotFoundError('Job', job.id);
      if (
        lockedJob.status !== 'OPEN' ||
        (lockedJob.closesAt !== null && lockedJob.closesAt <= new Date()) ||
        lockedJob.vacanciesFilled >= lockedJob.vacancies
      ) {
        throw new ConflictError('This job is not accepting applications');
      }

      const [company] = await tx
        .select({ status: companies.status })
        .from(companies)
        .where(eq(companies.id, lockedJob.companyId));
      if (company?.status !== 'VERIFIED') {
        throw new ConflictError('This employer is not currently verified');
      }

      const [existing] = await tx
        .select({ id: applications.id })
        .from(applications)
        .where(and(eq(applications.applicantId, applicant.id), eq(applications.jobId, job.id)));
      if (existing) {
        throw new ConflictError(
          'You have already applied for this job. Check My Progress for updates.',
        );
      }

      const [row] = await tx
        .insert(applications)
        .values({
          applicantId: applicant.id,
          jobId: lockedJob.id,
          branchId: lockedJob.branchId,
          createdBy: ctx.actor.userId,
          status: 'APPLIED',
        })
        .returning({ id: applications.id });
      if (!row) throw new Error('Application insert did not return a row');

      audit({
        action: 'application.apply',
        entityType: 'application',
        entityId: row.id,
        branchId: lockedJob.branchId,
        metadata: {
          source: referral ? 'STAFF_REFERRAL' : 'PUBLIC_JOB',
          referralId: referral?.id ?? null,
        },
      });
      return row.id;
    });

    await notifyBranchAdmins(ctx, job.branchId, {
      title: 'New job application',
      body: `${applicant.fullName} applied for ${job.title}.`,
      data: {
        section: 'applications',
        applicationId,
        applicantId: applicant.id,
        jobId: job.id,
      },
    });
    return {
      id: applicationId,
      jobId: job.id,
      status: 'APPLIED',
      referralId: referral?.id ?? null,
    };
  } catch (error) {
    if (isUniqueViolation(error, 'applications_applicant_job_uq')) {
      throw new ConflictError(
        'You have already applied for this job. Check My Progress for updates.',
      );
    }
    throw error;
  }
}

export async function listApplicationsToReview(actor: Actor): Promise<SubmittedApplication[]> {
  assertPermission(actor, 'match_case:manage');
  assertRole(actor, 'STAFF', 'BRANCH_ADMIN');

  return db
    .select({
      id: applications.id,
      applicantId: applicants.id,
      applicantName: applicants.fullName,
      jobId: jobs.id,
      jobTitle: jobs.title,
      companyName: schema.companies.tradeName,
      legalName: schema.companies.legalName,
      appliedAt: applications.createdAt,
    })
    .from(applications)
    .innerJoin(applicants, eq(applicants.id, applications.applicantId))
    .innerJoin(jobs, eq(jobs.id, applications.jobId))
    .innerJoin(companies, eq(companies.id, jobs.companyId))
    .where(and(eq(applications.status, 'APPLIED'), branchScope(actor, applications.branchId)))
    .orderBy(desc(applications.createdAt))
    .limit(200)
    .then((rows) =>
      rows.map((row) => ({
        id: row.id,
        applicantId: row.applicantId,
        applicantName: row.applicantName,
        jobId: row.jobId,
        jobTitle: row.jobTitle,
        companyName: row.companyName?.trim() || row.legalName,
        appliedAt: row.appliedAt.toISOString(),
      })),
    );
}

export async function reviewApplicantApplication(
  ctx: SignedIn,
  applicationId: string,
  input: ReviewApplicantApplicationInput,
): Promise<{ id: string; status: 'SHORTLISTED' | 'REJECTED' }> {
  assertPermission(ctx.actor, 'match_case:manage');
  assertRole(ctx.actor, 'STAFF', 'BRANCH_ADMIN');

  const [current] = await db
    .select({
      id: applications.id,
      applicantBranchId: applicants.branchId,
      jobBranchId: applications.branchId,
    })
    .from(applications)
    .innerJoin(applicants, eq(applicants.id, applications.applicantId))
    .where(eq(applications.id, applicationId));
  if (!current) throw new NotFoundError('Application', applicationId);
  await assertCityAccess(ctx.actor, current.applicantBranchId, {
    entityType: 'applicant',
    entityId: applicationId,
  });
  await assertCityAccess(ctx.actor, current.jobBranchId, {
    entityType: 'application',
    entityId: applicationId,
  });

  const event = input.decision === 'SHORTLIST' ? 'REVIEW_SHORTLIST' : 'REVIEW_REJECT';
  return runCommand(ctx, async ({ tx, audit }) => {
    const { row, to } = await lockAndTransitionApplication(tx, applicationId, event);
    if (!['SHORTLISTED', 'REJECTED'].includes(to)) {
      throw new Error(`Unexpected application review result: ${to}`);
    }
    await tx
      .update(applications)
      .set({ status: to, updatedAt: new Date() })
      .where(eq(applications.id, applicationId));
    audit({
      action:
        input.decision === 'SHORTLIST'
          ? 'application.review_shortlist'
          : 'application.review_reject',
      entityType: 'application',
      entityId: row.id,
      branchId: row.branchId,
      metadata: { from: row.status, to },
    });
    return { id: row.id, status: to as 'SHORTLISTED' | 'REJECTED' };
  });
}
