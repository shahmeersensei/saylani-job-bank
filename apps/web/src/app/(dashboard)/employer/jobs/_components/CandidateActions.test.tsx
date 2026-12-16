import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CandidateActions } from './CandidateActions';

const apiFetch = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn() }),
}));
vi.mock('@/lib/api/client', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  friendlyApiError: (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong'),
}));

describe('CandidateActions (employer decision on referred candidate)', () => {
  beforeEach(() => {
    apiFetch.mockReset();
    apiFetch.mockResolvedValue({ data: {} });
    refresh.mockReset();
  });

  it('extend offer posts ACCEPT to the employer-decision API', async () => {
    render(<CandidateActions applicationId="app-1" status="FORWARDED" />);
    await userEvent.click(screen.getByRole('button', { name: /extend offer/i }));
    expect(apiFetch).toHaveBeenCalledWith('/api/v1/applications/app-1/employer-decision', {
      method: 'POST',
      body: { decision: 'ACCEPT', note: undefined },
    });
  });

  it('reject without a reason is blocked client-side', async () => {
    render(<CandidateActions applicationId="app-1" status="FORWARDED" />);
    await userEvent.click(screen.getByRole('button', { name: /not selected/i }));
    expect(apiFetch).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/give a reason/i);
  });

  it('reject with a reason posts REJECT with the note', async () => {
    render(<CandidateActions applicationId="app-1" status="ON_HOLD" />);
    await userEvent.type(
      screen.getByPlaceholderText(/start immediately/i),
      'Needs more experience',
    );
    await userEvent.click(screen.getByRole('button', { name: /not selected/i }));
    expect(apiFetch).toHaveBeenCalledWith('/api/v1/applications/app-1/employer-decision', {
      method: 'POST',
      body: { decision: 'REJECT', note: 'Needs more experience' },
    });
  });

  it('offer-extended state shows waiting text and no decision buttons', () => {
    render(<CandidateActions applicationId="app-1" status="OFFER_EXTENDED" />);
    expect(screen.getByText(/waiting for the candidate/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /extend offer/i })).not.toBeInTheDocument();
  });
});
