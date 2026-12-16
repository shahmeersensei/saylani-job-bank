import { describe, expect, it } from 'vitest';
import { notificationHref } from './href';

describe('notificationHref', () => {
  it('links an employer notification about a job to that job', () => {
    expect(
      notificationHref(
        { type: 'APPLICANT_REFERRED', data: { applicationId: 'app-1', jobId: 'job-1' } },
        'EMPLOYER',
      ),
    ).toBe('/employer/jobs/job-1#referred-candidates');
  });

  it('falls back to the employer jobs page when only an application is known', () => {
    expect(
      notificationHref(
        { type: 'APPLICANT_REFERRED', data: { applicationId: 'app-1' } },
        'EMPLOYER',
      ),
    ).toBe('/employer/jobs');
  });

  it('links staff notifications to the applicant page', () => {
    expect(
      notificationHref({ type: 'APPLICANT_REFERRED', data: { applicantId: 'app-1' } }, 'STAFF'),
    ).toBe('/staff/applicants/app-1');
  });

  it('routes Branch Admin activity to its corresponding section', () => {
    expect(
      notificationHref(
        { type: 'BRANCH_ACTIVITY', data: { section: 'applicants', applicantId: 'app-1' } },
        'BRANCH_ADMIN',
      ),
    ).toBe('/branch-admin/applicants/app-1');
    expect(
      notificationHref(
        { type: 'BRANCH_ACTIVITY', data: { section: 'applications' } },
        'BRANCH_ADMIN',
      ),
    ).toBe('/branch-admin/applications');
    expect(
      notificationHref(
        { type: 'BRANCH_ACTIVITY', data: { section: 'companies', companyId: 'company-1' } },
        'BRANCH_ADMIN',
      ),
    ).toBe('/branch-admin/companies/company-1');
  });

  it('returns null for unknown roles and no data', () => {
    expect(notificationHref({ type: 'APPLICANT_REFERRED', data: {} }, 'EMPLOYER')).toBeNull();
    expect(notificationHref({ type: 'APPLICANT_REFERRED', data: {} }, null)).toBeNull();
  });
});
