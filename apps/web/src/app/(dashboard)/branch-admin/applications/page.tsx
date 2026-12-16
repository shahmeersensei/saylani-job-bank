import { ApplicationsToReviewPage } from '../../_components/applicants/ApplicationsToReviewPage';

export const metadata = { title: 'Applications to Review — Saylani Job Bank' };

export default function BranchAdminApplicationsPage() {
  return <ApplicationsToReviewPage role="BRANCH_ADMIN" applicantPath="/branch-admin/applicants" />;
}
