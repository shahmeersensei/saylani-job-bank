import { schema } from '@jobbank/db';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GET as getApplicant } from '@/app/api/v1/applicants/[id]/route';
import { POST as presignStaffDoc } from '@/app/api/v1/applicants/[id]/documents/route';
import { PUT as uploadStaffDoc } from '@/app/api/v1/applicants/[id]/documents/[docId]/upload/route';
import { POST as confirmStaffDoc } from '@/app/api/v1/applicants/[id]/documents/[docId]/confirm/route';
import { POST as verifyIdentity } from '@/app/api/v1/applicants/[id]/identity-verification/route';
import { POST as staffRegister } from '@/app/api/v1/applicants/route';
import { resetMemoryRateLimits } from '@/domains/shared/rate-limit';
import { db } from '@/lib/db';
import { BASE, call, randomPhone, signInWith2fa, type Jar } from '@/test/api-client';

/**
 * The staff-side CNIC path (QA issue 5.1/5.2): staff upload the two CNIC
 * images from the applicant detail page, then complete a document-review
 * identity check. Uploading both images must move the profile from 90% to
 * 100% and clear the "required documents" gap; the DOCUMENT_REVIEW check is
 * then accepted and marks the identity VERIFIED. All dummy data.
 */
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

const randomCnic = () => `42${String(Math.floor(Math.random() * 1e11)).padStart(11, '0')}`;

let khi: string;
let staff: Jar;

beforeAll(async () => {
  khi = (
    await db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(eq(schema.branches.code, 'KHI-GULSHAN'))
  )[0]!.id;
  staff = await signInWith2fa('staff.khi@jobbank.local');
});

beforeEach(() => resetMemoryRateLimits());

async function registerDummy(): Promise<string> {
  const created = await call(staffRegister, '/api/v1/applicants', {
    method: 'POST',
    body: {
      fullName: 'QA Dummy Applicant',
      fatherName: 'Dummy Father',
      cnic: randomCnic(),
      dateOfBirth: '1998-04-12',
      gender: 'FEMALE',
      phone: randomPhone(),
      email: '',
      branchId: khi,
      // Every section except documents, so the profile sits at 90% —
      // the same state Test Fatima Noor / Test Bilal Hussain are in.
      address: {
        addressLine: 'House 12, Block 13-D',
        cityCode: 'KARACHI',
        areaCode: 'KARACHI_GULSHAN_E_IQBAL',
        branchId: khi,
        location: { lat: 24.9256, lng: 67.0899 },
      },
      education: {
        items: [{ levelCode: 'MATRIC', completionYear: 2014, isCurrent: false }],
      },
      experience: { hasNoExperience: true, items: [] },
      skills: { items: [{ skillCode: 'COOKING', level: 'INTERMEDIATE', years: 3 }] },
      languages: { items: [{ languageCode: 'URDU', proficiency: 'NATIVE' }] },
      certifications: { items: [] },
      preferences: {
        categoryCodes: ['TEXTILE_GARMENTS'],
        minSalaryPkr: 30000,
        shifts: ['DAY'],
        jobTypes: ['FULL_TIME'],
        availableFrom: '2026-12-15',
      },
    },
    jar: staff,
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  // Issue 3.9: the registration response carries the reference, so the
  // success screen can show a real value.
  expect(created.body.data.registrationReference).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
  return created.body.data.id as string;
}

async function uploadCnicSide(
  applicantId: string,
  typeCode: 'CNIC_FRONT' | 'CNIC_BACK',
): Promise<number> {
  const presigned = await call(presignStaffDoc, `/api/v1/applicants/${applicantId}/documents`, {
    method: 'POST',
    body: {
      typeCode,
      fileName: `qa-dummy-${typeCode.toLowerCase()}.png`,
      contentType: 'image/png',
      sizeBytes: PNG.byteLength,
    },
    jar: staff,
    params: { id: applicantId },
  });
  expect(presigned.status, JSON.stringify(presigned.body)).toBe(201);
  const { documentId } = presigned.body.data as { documentId: string };

  const stored = await uploadStaffDoc(
    new Request(`${BASE}/api/v1/applicants/${applicantId}/documents/${documentId}/upload`, {
      method: 'PUT',
      headers: { 'content-type': 'image/png', cookie: staff.header() },
      body: PNG,
    }),
    { params: Promise.resolve({ id: applicantId, docId: documentId }) },
  );
  expect(stored.status).toBe(200);

  const confirmed = await call(
    confirmStaffDoc,
    `/api/v1/applicants/${applicantId}/documents/${documentId}/confirm`,
    {
      method: 'POST',
      jar: staff,
      params: { id: applicantId, docId: documentId },
    },
  );
  expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
  return (confirmed.body.data.completeness as { percent: number }).percent;
}

describe('staff CNIC upload and document-review identity check', () => {
  it('starts at 90% with required documents missing, then reaches 100% after both uploads and verifies', async () => {
    const applicantId = await registerDummy();

    const before = await call(getApplicant, `/api/v1/applicants/${applicantId}`, {
      jar: staff,
      params: { id: applicantId },
    });
    expect(before.status, JSON.stringify(before.body)).toBe(200);
    expect(before.body.data.completeness.percent).toBe(90);
    expect(before.body.data.completeness.activationMissing).toContain('documents');
    expect(before.body.data.documents).toHaveLength(0);

    // Front only: documents still incomplete.
    const afterFront = await uploadCnicSide(applicantId, 'CNIC_FRONT');
    expect(afterFront).toBe(90);

    // Both sides: 100%, the "required documents" gap closes.
    const afterBack = await uploadCnicSide(applicantId, 'CNIC_BACK');
    expect(afterBack).toBe(100);

    const detail = await call(getApplicant, `/api/v1/applicants/${applicantId}`, {
      jar: staff,
      params: { id: applicantId },
    });
    const codes = (detail.body.data.documents as { typeCode: string }[]).map((d) => d.typeCode);
    expect(codes).toContain('CNIC_FRONT');
    expect(codes).toContain('CNIC_BACK');
    expect(detail.body.data.completeness.activationMissing).toEqual([]);

    // The DOCUMENT_REVIEW check now succeeds (both images present).
    const checked = await call(
      verifyIdentity,
      `/api/v1/applicants/${applicantId}/identity-verification`,
      {
        method: 'POST',
        body: {
          outcome: 'VERIFIED',
          method: 'DOCUMENT_REVIEW',
          notes: 'QA dummy check — not a real person',
        },
        jar: staff,
        params: { id: applicantId },
      },
    );
    expect(checked.status, JSON.stringify(checked.body)).toBe(201);
    expect(checked.body.data.identityStatus).toBe('VERIFIED');
    expect(checked.body.data.identityHistory[0]).toMatchObject({
      method: 'DOCUMENT_REVIEW',
      outcome: 'VERIFIED',
    });
  });

  it('refuses a DOCUMENT_REVIEW verification while the CNIC images are missing', async () => {
    const applicantId = await registerDummy();

    const checked = await call(
      verifyIdentity,
      `/api/v1/applicants/${applicantId}/identity-verification`,
      {
        method: 'POST',
        body: {
          outcome: 'VERIFIED',
          method: 'DOCUMENT_REVIEW',
          notes: 'QA dummy check — not a real person',
        },
        jar: staff,
        params: { id: applicantId },
      },
    );
    expect(checked.status).toBe(409);
    expect(checked.body.error.message).toContain('uploaded both sides');
  });
});
