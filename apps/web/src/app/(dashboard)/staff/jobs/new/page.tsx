import { redirect } from 'next/navigation';

/**
 * Staff can no longer post jobs (2026-12-09): the verifier posts on behalf
 * of companies, and staff job creation was removed entirely (the API
 * refuses staff posts too). A bookmarked /staff/jobs/new lands back on
 * the staff Jobs list instead of a dead form.
 */
export default function StaffPostJobPage() {
  redirect('/staff/jobs');
}
