import { requireRole } from '@/domains/auth';
import { getJobDetail, listJobApplicantReferrals, listReferrableApplicants } from '@/domains/job';
import { listReferredCandidatesForJob } from '@/domains/placement';
import { ReferApplicantToEmployerPanel } from '../../../_components/jobs/ReferApplicantToEmployerPanel';
import { ReferJobToApplicantPanel } from '../../../_components/jobs/ReferJobToApplicantPanel';
import { masterDataLabels } from '@/domains/settings';
import { NotFoundError, ScopeViolationError } from '@/domains/shared/errors';
import { notFound, redirect } from 'next/navigation';
import { JobDetailView } from '@/app/(dashboard)/_components/jobs/JobDetailView';

export const metadata = { title: 'Job detail — Branch Admin' };

export default async function BranchAdminJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { actor } = await requireRole('BRANCH_ADMIN');
  const { id } = await params;

  try {
    // BA-10: Branch Admin holds job:refer and match_case:refer, but the
    // detail page only rendered the job view — no referral or applicant
    // section. Load and render the same panels the Staff page uses.
    const [job, applicantReferrals, referrableApplicants, candidateReferrals] = await Promise.all([
      getJobDetail(actor, id),
      listJobApplicantReferrals(actor, id),
      listReferrableApplicants(actor),
      listReferredCandidatesForJob(actor, id),
    ]);
    // Audit 2026-11-11 (M-30): the rendering lives in JobDetailView, shared
    // with the company-job page — one implementation, labels resolved.
    const labels = await masterDataLabels([
      'EDUCATION_LEVEL',
      'JOB_CATEGORY',
      'LANGUAGE',
      'SKILL',
      'CITY',
    ]);
    const targets = referrableApplicants.map((t) => ({
      value: t.id,
      label: t.identityStatus === 'UNVERIFIED' ? `${t.fullName} (unverified)` : t.fullName,
    }));
    return (
      <div className="grid w-full gap-6">
        <JobDetailView
          job={job}
          backHref="/branch-admin/jobs"
          backLabel="Back to jobs"
          labels={labels}
        />
        {job.status === 'OPEN' ? (
          <>
            <ReferJobToApplicantPanel
              jobId={job.id}
              targets={targets}
              initialReferrals={applicantReferrals}
            />
            <ReferApplicantToEmployerPanel
              jobId={job.id}
              jobTitle={job.title}
              targets={targets}
              initialReferrals={candidateReferrals}
            />
          </>
        ) : null}
      </div>
    );
  } catch (e) {
    if (e instanceof NotFoundError) return notFound();
    // Audit 2026-11-11 (M-29): a cross-city job URL throws ScopeViolationError
    // from assertCityAccess — send the user to /forbidden instead of the
    // default Next.js error screen.
    if (e instanceof ScopeViolationError) redirect('/forbidden');
    throw e;
  }
}
