import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as apiClientModule from '@/lib/api/client';
import { ApiClientError } from '@/lib/api/client';
import { NotificationsClient } from './NotificationsClient';

const { apiFetchMock } = vi.hoisted(() => ({
  apiFetchMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof apiClientModule>();
  return { ...actual, apiFetch: apiFetchMock };
});

describe('NotificationsClient empty state', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener() {}
        close() {}
        set onerror(_value: unknown) {}
      },
    );
  });

  it('uses staff-appropriate copy instead of applicant/job-seeker language', () => {
    render(
      <NotificationsClient
        items={[]}
        unread={0}
        offers={[]}
        refusalReasons={[]}
        role="STAFF"
        emptyDescription="Updates about applicant registrations, referrals, applications, companies and branch activity will show here."
      />,
    );

    expect(screen.getByText('No updates yet')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Updates about applicant registrations, referrals, applications, companies and branch activity will show here.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/employer shortlists, hires or responds to you/i),
    ).not.toBeInTheDocument();
  });
});

describe('NotificationsClient decline offer (C10)', () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  const offer = { jobId: 'job-1', jobTitle: 'Delivery Driver', score: null, hiredAt: null };
  const reasons = [{ code: 'OTHER', label: 'Other', requiresNote: false }];

  function openDeclineModal() {
    render(<NotificationsClient items={[]} unread={0} offers={[offer]} refusalReasons={reasons} />);
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Reason' }), {
      target: { value: 'OTHER' },
    });
  }

  it('renders a decline 422 under the reason and note fields instead of the banner', async () => {
    openDeclineModal();
    apiFetchMock.mockRejectedValueOnce(
      new ApiClientError(422, {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Invalid request body',
          issues: [
            { path: 'reasonCode', message: 'Choose a valid reason' },
            { path: 'note', message: 'Note must be at least 5 characters' },
          ],
          correlation_id: 'test-ref',
        },
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Decline offer' }));

    expect(await screen.findByText('Choose a valid reason')).toBeVisible();
    expect(screen.getByText('Note must be at least 5 characters')).toBeVisible();
    expect(document.getElementById('decline-reason-error')).toHaveTextContent(
      'Choose a valid reason',
    );
    expect(document.getElementById('decline-note-error')).toHaveTextContent(
      'Note must be at least 5 characters',
    );
    // No banner + toast duplication: only the two inline field errors exist.
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });
});
