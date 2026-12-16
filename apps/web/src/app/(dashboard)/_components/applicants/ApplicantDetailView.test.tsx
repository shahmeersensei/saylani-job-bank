import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiClientModule from '@/lib/api/client';
import { ApiClientError } from '@/lib/api/client';
import type { ApplicantStaffView } from '@/domains/applicant';
import {
  IdentityCheckDialog,
  MatchedJobsForReferralCard,
  StaffDocumentUpload,
} from './ApplicantDetailView';

const { apiFetchMock, refreshMock, putWithProgressMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
  refreshMock: vi.fn(),
  putWithProgressMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: refreshMock }),
}));

vi.mock('@/lib/upload/put-with-progress', () => ({
  putWithProgress: putWithProgressMock,
}));

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof ApiClientModule>();
  return { ...actual, apiFetch: apiFetchMock };
});

vi.mock('@/components/molecules', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, toast: { success: vi.fn(), error: vi.fn() } };
});

const applicant: ApplicantStaffView = {
  id: 'aa1e7541-1eda-41bc-925d-66e28c9751d5',
  registrationReference: '3GA9BDH5',
  registrationSource: 'STAFF_ASSISTED',
  registeredAt: '2026-11-30T00:00:00.000Z',
  status: 'ACTIVE',
  identityStatus: 'UNVERIFIED',
  identityNote: null,
  branch: null,
  counterRegistered: false,
  personal: {
    fullName: 'Test Fatima Noor',
    fatherName: 'Test Parent',
    cnic: '4210122222222',
    dateOfBirth: '1998-04-12',
    gender: 'FEMALE',
    email: null,
    phone: '+923001111111',
  },
  address: {
    addressLine: 'House 1, Test Street',
    cityCode: 'KARACHI',
    areaCode: null,
    location: null,
  },
  education: [],
  experience: [],
  hasNoExperience: true,
  skills: [],
  languages: [],
  certifications: [],
  recordIds: { education: [], experience: [], certifications: [] },
  preferences: null,
  documents: [],
  completeness: { percent: 90, sections: [], activationMissing: ['documents'] },
  identityLocked: false,
  branchLocked: false,
  permanentAddress: null,
  additionalNotes: null,
  registrationVerifiedSignedAt: null,
  registrationVerifiedSignedBy: null,
  activatedAt: null,
  createdAt: '2026-11-30T00:00:00.000Z',
  userId: '6062ad58-cc05-451e-a7db-d8a5afcc6e37',
  statusReason: null,
  createdByStaff: null,
  identityHistory: [],
  can: {
    verifyIdentity: true,
    manage: true,
    transfer: false,
    shortlist: false,
    scheduleInterview: false,
    referToEmployer: false,
    recordInterviewOutcome: false,
    referPassedOnly: false,
  },
};

const cnicDocuments = [
  {
    id: 'doc-front',
    typeCode: 'CNIC_FRONT' as const,
    fileName: 'cnic-front.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 1000,
    status: 'ACCEPTED' as const,
    reviewNote: null,
    uploadedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'doc-back',
    typeCode: 'CNIC_BACK' as const,
    fileName: 'cnic-back.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 1000,
    status: 'ACCEPTED' as const,
    reviewNote: null,
    uploadedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('IdentityCheckDialog', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it('disables the CNIC-image method and points to the Documents card when images are missing', async () => {
    const user = userEvent.setup();
    render(<IdentityCheckDialog applicant={applicant} />);

    await user.click(screen.getByRole('button', { name: 'Check identity' }));

    const imageOption = screen.getByRole('radio', {
      name: /Checked the uploaded CNIC images/,
    });
    expect(imageOption).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Saw the original CNIC in person/ })).toBeEnabled();
    expect(
      screen.getByText(/Upload both CNIC images in the Documents card first, then use this method/),
    ).toBeInTheDocument();
  });

  it('enables the CNIC-image method and preselects it once both images exist', async () => {
    const user = userEvent.setup();
    render(<IdentityCheckDialog applicant={{ ...applicant, documents: cnicDocuments }} />);

    await user.click(screen.getByRole('button', { name: 'Check identity' }));

    const imageOption = screen.getByRole('radio', {
      name: /Checked the uploaded CNIC images/,
    });
    expect(imageOption).toBeEnabled();
    expect(imageOption).toBeChecked();
    expect(
      screen.queryByText(/Upload both CNIC images in the Documents card first/),
    ).not.toBeInTheDocument();
  });

  it('shows server field errors under Result and How did you check?', async () => {
    const user = userEvent.setup();
    apiFetchMock.mockRejectedValueOnce(
      new ApiClientError(422, {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Some fields are invalid',
          issues: [
            { path: 'outcome', message: 'Outcome is required.' },
            { path: 'method', message: 'Method is required.' },
          ],
          correlation_id: 'test',
        },
      }),
    );
    render(<IdentityCheckDialog applicant={applicant} />);

    await user.click(screen.getByRole('button', { name: 'Check identity' }));
    await user.click(screen.getByRole('button', { name: 'Save result' }));

    await waitFor(() => expect(screen.getByText('Outcome is required.')).toBeInTheDocument());
    expect(screen.getByText('Method is required.')).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });
});

describe('StaffDocumentUpload', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
    refreshMock.mockReset();
    putWithProgressMock.mockReset().mockResolvedValue(undefined);
    apiFetchMock.mockImplementation(async (url: string) => {
      if (String(url).endsWith('/confirm')) return { data: {} };
      if (String(url).includes('/documents'))
        return {
          data: {
            documentId: '55555555-5555-4555-8555-555555555555',
            upload: { url: 'https://storage.test/cnic', headers: {} },
          },
        };
      return { data: {} };
    });
  });

  it('uploads CNIC front and back through the staff document endpoints', async () => {
    const user = userEvent.setup();
    render(<StaffDocumentUpload applicant={applicant} />);

    await user.upload(
      screen.getByLabelText('Upload CNIC front'),
      new File(['dummy-front'], 'cnic-front.jpg', { type: 'image/jpeg' }),
    );
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith(
        `/api/v1/applicants/${applicant.id}/documents`,
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({ typeCode: 'CNIC_FRONT', contentType: 'image/jpeg' }),
        }),
      ),
    );
    expect(putWithProgressMock).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://storage.test/cnic' }),
    );

    await user.upload(
      screen.getByLabelText('Upload CNIC back'),
      new File(['dummy-back'], 'cnic-back.jpg', { type: 'image/jpeg' }),
    );
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith(
        `/api/v1/applicants/${applicant.id}/documents`,
        expect.objectContaining({
          method: 'POST',
          body: expect.objectContaining({ typeCode: 'CNIC_BACK' }),
        }),
      ),
    );
    await waitFor(() =>
      expect(apiFetchMock).toHaveBeenCalledWith(
        `/api/v1/applicants/${applicant.id}/documents/55555555-5555-4555-8555-555555555555/confirm`,
        expect.objectContaining({ method: 'POST' }),
      ),
    );
    expect(refreshMock).toHaveBeenCalled();
  });
});

describe('MatchedJobsForReferralCard', () => {
  it('shows staff copy and a visible refresh control when there are no matches', async () => {
    const user = userEvent.setup();
    refreshMock.mockReset();
    render(<MatchedJobsForReferralCard applicantId={applicant.id} jobs={[]} />);

    expect(screen.getByText(/No AI-matched jobs yet/)).toBeInTheDocument();
    expect(screen.getByText(/the matching worker must be running/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh matches' }));
    expect(refreshMock).toHaveBeenCalled();
  });
});
