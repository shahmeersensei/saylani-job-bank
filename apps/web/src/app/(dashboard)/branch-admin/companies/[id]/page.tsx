import { getCompanyDetail, getCompanyOnboarding } from '@/domains/company';
import { listCompanyJobs } from '@/domains/job';
import { requireRole } from '@/domains/auth';
import { listMasterData } from '@/domains/settings';
import { StaffCompanyPanel } from './_components/StaffCompanyPanel';

export const metadata = { title: 'Company detail' };

export default async function BranchAdminCompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ actor }, { id }] = await Promise.all([requireRole('BRANCH_ADMIN'), params]);
  const [categories, company, jobs, onboarding] = await Promise.all([
    listMasterData(actor, { type: 'JOB_CATEGORY' }),
    getCompanyDetail(actor, id),
    listCompanyJobs(actor, id),
    getCompanyOnboarding(actor, id),
  ]);
  return (
    <StaffCompanyPanel
      company={company}
      onboarding={onboarding}
      canSuspend={actor.permissions.has('company:suspend')}
      canManage={actor.permissions.has('company:manage')}
      canOnboard
      canVerify={
        actor.permissions.has('company:verify') &&
        company.branch !== null &&
        actor.branchIds.includes(company.branch.id)
      }
      jobs={jobs}
      // BA-4: Branch Admin holds job:manage, but staffCreateJob rejects
      // Branch Admin ("Only Verifier can post jobs", 2026-11-12).
      // Hide the Add job UI so the panel matches the server rule.
      canManageJobs={false}
      categories={categories.map((item) => ({ code: item.code, label: item.label }))}
    />
  );
}
