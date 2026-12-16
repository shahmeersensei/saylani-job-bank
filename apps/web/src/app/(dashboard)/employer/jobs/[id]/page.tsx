import { requireRole } from '@/domains/auth';
import { getEmployerJob } from '@/domains/job';
import { listReferralsForJob } from '@/domains/placement';
import { masterDataLabels } from '@/domains/settings';
import { NotFoundError } from '@/domains/shared/errors';
import { notFound } from 'next/navigation';
import { JobDetailPanel } from '../_components/JobDetailPanel';

export const metadata = { title: 'Job' };

export default async function EmployerJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { actor } = await requireRole('EMPLOYER');
  const { id } = await params;

  try {
    const [job, labels, referrals] = await Promise.all([
      getEmployerJob(actor, id),
      masterDataLabels(['JOB_CATEGORY', 'DESIGNATION', 'CITY']),
      listReferralsForJob(actor, id),
    ]);
    return (
      <JobDetailPanel
        job={job}
        categoryLabel={labels['JOB_CATEGORY']?.[job.categoryCode] ?? job.categoryCode}
        designationLabel={
          job.designationCode
            ? (labels['DESIGNATION']?.[job.designationCode] ?? job.designationCode)
            : null
        }
        referrals={referrals}
        cityLabels={labels['CITY']}
      />
    );
  } catch (e) {
    if (e instanceof NotFoundError) return notFound();
    throw e;
  }
}
