import type { Role } from '@jobbank/shared';

/**
 * Derive a target page for a notification so list items can be real links.
 * Only routes that exist per role are returned; null means "no navigation"
 * (the item still marks as read on click).
 */
export interface NotificationLinkItem {
  type: string;
  data: Record<string, unknown>;
}

function stringValue(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function notificationHref(
  item: NotificationLinkItem,
  role: Role | null | undefined,
): string | null {
  if (!role) return null;
  const data = item.data ?? {};
  const jobId = stringValue(data, 'jobId');
  const companyId = stringValue(data, 'companyId');
  const applicationId = stringValue(data, 'applicationId');
  const applicantId = stringValue(data, 'applicantId');
  const referralId = stringValue(data, 'referralId');

  switch (role) {
    case 'EMPLOYER':
      if (jobId) return `/employer/jobs/${jobId}#referred-candidates`;
      if (companyId || applicationId) return '/employer/jobs';
      return null;
    case 'APPLICANT':
      return jobId || referralId || applicationId ? '/applicant/jobs' : null;
    case 'STAFF':
      if (applicantId) return `/staff/applicants/${applicantId}`;
      if (jobId) return `/staff/jobs/${jobId}`;
      if (referralId) return '/staff/referrals';
      return null;
    case 'BRANCH_ADMIN':
      if (item.type === 'BRANCH_ACTIVITY') {
        switch (stringValue(data, 'section')) {
          case 'applicants':
            return applicantId
              ? `/branch-admin/applicants/${applicantId}`
              : '/branch-admin/applicants';
          case 'applications':
            return '/branch-admin/applications';
          case 'companies':
            return companyId ? `/branch-admin/companies/${companyId}` : '/branch-admin/companies';
          case 'jobs':
            return jobId ? `/branch-admin/jobs/${jobId}` : '/branch-admin/jobs';
          case 'staff':
            return '/branch-admin/staff';
          default:
            return null;
        }
      }
      if (applicantId) return `/branch-admin/applicants/${applicantId}`;
      if (companyId) return `/branch-admin/companies/${companyId}`;
      if (jobId) return `/branch-admin/jobs/${jobId}`;
      return null;
    case 'SUPER_ADMIN':
      if (applicantId) return `/super-admin/applicants/${applicantId}`;
      if (companyId) return `/super-admin/companies/${companyId}`;
      if (jobId) return `/super-admin/jobs/${jobId}`;
      return null;
    case 'VERIFIER':
      if (companyId) return `/verifier/companies/${companyId}`;
      if (jobId) return `/verifier/jobs/${jobId}`;
      return null;
    case 'INTERVIEWER_SCHEDULER':
      if (applicantId) return `/interviewer-scheduler/applicants/${applicantId}`;
      return null;
    default:
      return null;
  }
}
