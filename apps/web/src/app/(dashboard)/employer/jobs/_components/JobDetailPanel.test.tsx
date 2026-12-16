import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { JobView } from '@/domains/job';
import { JobDetailPanel } from './JobDetailPanel';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const job: JobView = {
  id: 'a8bc712f-98b9-4813-82c7-a6379090fc6e',
  companyId: '00000000-0000-4000-8000-000000000001',
  branchId: '00000000-0000-4000-8000-000000000002',
  title: 'TEST Employer Recheck',
  categoryCode: 'IT_SOFTWARE',
  description: 'Test job',
  jobType: 'FULL_TIME',
  shift: 'NIGHT',
  shiftHours: null,
  designationCode: null,
  genderPreference: 'ANY',
  vacancies: 1,
  vacanciesFilled: 0,
  salaryMin: 50000,
  salaryMax: 50000,
  status: 'DRAFT',
  closesAt: null,
  publishedAt: null,
  closedAt: null,
  reopenedAt: null,
  fuelAllowance: false,
  flexibleHours: false,
  annualLeaveDays: null,
  sickLeaveDays: null,
  casualLeaveDays: null,
  medicalCoverage: 'NONE',
  opdLimit: null,
  ipdLimit: null,
  medicalCoverageScope: null,
  bonusTier: 'NONE',
  bonusBasis: null,
  bonusAmountPkr: null,
  bonusFrequency: null,
  workFromHome: false,
  providentFund: false,
  transportAllowance: false,
  eobi: false,
  lifeInsurance: false,
  locations: [
    {
      id: '00000000-0000-4000-8000-000000000010',
      companyLocationId: null,
      addressLine: 'Shahrah-e-Faisal, Karachi',
      cityCode: 'KARACHI',
      location: { lat: 24.8607, lng: 67.0011 },
    },
  ],
  requirements: null,
  skills: [],
  createdBy: '00000000-0000-4000-8000-000000000003',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
};

describe('Employer JobDetailPanel', () => {
  it('renders salary, work location, referral candidates and a disabled draft shortlist', () => {
    render(
      <JobDetailPanel
        job={job}
        categoryLabel="IT & Software"
        cityLabels={{ KARACHI: 'Karachi' }}
        referrals={[
          {
            id: '00000000-0000-4000-8000-000000000020',
            applicantId: '00000000-0000-4000-8000-000000000021',
            applicantName: 'Fatima Noor',
            jobId: job.id,
            jobTitle: job.title,
            companyName: 'Test Company',
            companyId: job.companyId,
            branchId: job.branchId,
            status: 'FORWARDED',
            note: 'Strong match',
            interviewAt: null,
            interviewLocation: null,
            interviewNote: null,
            interviewAttendance: null,
            interviewResult: null,
            interviewFeedback: null,
            interviewOutcomeAt: null,
            interviewOutcomeBy: null,
            employerInterviewAt: null,
            employerInterviewLocation: null,
            employerInterviewNote: null,
            employerDecision: null,
            employerDecisionNote: null,
            applicantRefusalReason: null,
            createdAt: '2026-11-30T12:00:00.000Z',
            updatedAt: '2026-11-30T12:00:00.000Z',
          },
        ]}
      />,
    );

    expect(screen.getByText('PKR 50,000 – 50,000')).toBeInTheDocument();
    expect(screen.getByText('Shahrah-e-Faisal, Karachi')).toBeInTheDocument();
    expect(screen.getByText('Referred candidates')).toBeInTheDocument();
    expect(screen.getByText('Fatima Noor')).toBeInTheDocument();
    expect(screen.getByText('Referred')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view candidate/i })).toHaveAttribute(
      'href',
      `/employer/jobs/${job.id}/candidates/00000000-0000-4000-8000-000000000020`,
    );
    expect(screen.getByRole('button', { name: 'Shortlist' })).toBeDisabled();
  });
});
