import { ApplicationsToReviewPage } from '../../_components/applicants/ApplicationsToReviewPage';

export const metadata = { title: 'Applications to Review — Saylani Job Bank' };

export default function StaffApplicationsPage() {
  return <ApplicationsToReviewPage role="STAFF" applicantPath="/staff/applicants" />;
}
