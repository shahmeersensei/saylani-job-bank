import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CompanyOnboarding, CompanyView } from '@/domains/company';
import { CompanyRegistrationFormPrint } from './CompanyRegistrationFormPrint';

vi.mock('next/image', () => ({
  default: () => <span>Logo</span>,
}));
vi.mock('../applicants/RegistrationTokenQr', () => ({
  RegistrationTokenQr: () => <span>QR</span>,
}));

describe('CompanyRegistrationFormPrint', () => {
  afterEach(() => vi.useRealTimers());

  it('settles the print fallback even if logo and QR callbacks never arrive', () => {
    vi.useFakeTimers();
    const onReady = vi.fn();

    render(
      <CompanyRegistrationFormPrint
        company={
          {
            id: '00000000-0000-4000-8000-000000000001',
            details: {},
            contacts: [],
          } as unknown as CompanyView
        }
        onboarding={{ notes: {} } as unknown as CompanyOnboarding}
        onReady={onReady}
      />,
    );

    vi.advanceTimersByTime(1501);
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
