import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster, toast as sonnerToast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as apiClientModule from '@/lib/api/client';
import type * as moleculesModule from '@/components/molecules';
import { ApiClientError } from '@/lib/api/client';
import { MatchesShortlist } from './MatchesShortlist';

const { apiFetchMock, errorToastMock, loadingToastMock, refreshMock, successToastMock } =
  vi.hoisted(() => ({
    apiFetchMock: vi.fn(),
    errorToastMock: vi.fn(),
    loadingToastMock: vi.fn(),
    refreshMock: vi.fn(),
    successToastMock: vi.fn(),
  }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/employer/jobs/job-1/matches',
  useRouter: () => ({ push: vi.fn(), refresh: refreshMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof apiClientModule>();
  return { ...actual, apiFetch: apiFetchMock };
});

vi.mock('@/components/molecules', async (importOriginal) => {
  const actual = await importOriginal<typeof moleculesModule>();
  const realToast = actual.toast;
  return {
    ...actual,
    toast: {
      ...realToast,
      loading: (...args: Parameters<typeof realToast.loading>) => {
        loadingToastMock(...args);
        return realToast.loading(...args);
      },
      error: (...args: Parameters<typeof realToast.error>) => {
        errorToastMock(...args);
        return realToast.error(...args);
      },
      success: (...args: Parameters<typeof realToast.success>) => {
        successToastMock(...args);
        return realToast.success(...args);
      },
    },
  };
});

const baseProps = {
  jobId: 'job-1',
  jobTitle: 'Customer Service Representative',
  jobStatus: 'OPEN',
  vacancies: 1,
  vacanciesFilled: 0,
  matches: { run: null, failedRun: null, matches: [], total: 0, pendingAt: null },
  page: 1,
  pageSize: 20,
  reasons: [],
};

function recalculateButton() {
  const [button] = screen.getAllByRole('button', { name: 'Recalculate' });
  if (!button) throw new Error('Recalculate button is missing');
  return button;
}

describe('MatchesShortlist', () => {
  beforeEach(() => {
    sonnerToast.dismiss();
    apiFetchMock.mockReset();
    errorToastMock.mockReset();
    loadingToastMock.mockReset();
    refreshMock.mockReset();
    successToastMock.mockReset();
  });

  it('shows a queued worker-down state and the job summary when no run exists', async () => {
    render(
      <MatchesShortlist
        {...baseProps}
        matches={{
          ...baseProps.matches,
          pendingAt: new Date(Date.now() - 10_000),
        }}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Customer Service Representative' })).toBeVisible();
    expect(screen.getByText('Open')).toBeVisible();
    expect(screen.getByText('0/1 filled')).toBeVisible();
    expect(screen.getByText('Matching is queued')).toBeVisible();
    expect(await screen.findByRole('alert')).toHaveTextContent('pnpm matching:dev');
    expect(screen.queryByText("Matching hasn't run for this job yet")).not.toBeInTheDocument();
  });

  it('shows an active worker run instead of the never-run state', () => {
    render(
      <MatchesShortlist
        {...baseProps}
        matches={{
          ...baseProps.matches,
          failedRun: {
            id: 'run-1',
            status: 'FAILED',
            triggerType: 'MANUAL',
            criteriaVersion: 1,
            scoringVersion: 'v1',
            candidateCount: 0,
            eligibleCount: 0,
            error: 'Job status is CLOSED.',
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: new Date(),
          },
          run: {
            id: 'run-1',
            status: 'RUNNING',
            triggerType: 'MANUAL',
            criteriaVersion: 1,
            scoringVersion: 'v1',
            candidateCount: null,
            eligibleCount: null,
            error: null,
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: null,
          },
        }}
      />,
    );

    expect(screen.getByText('Matching is running')).toBeVisible();
    expect(screen.queryByText("Matching hasn't run for this job yet")).not.toBeInTheDocument();
  });

  it('keeps the failed-run banner and its error text', () => {
    render(
      <MatchesShortlist
        {...baseProps}
        matches={{
          ...baseProps.matches,
          run: {
            id: 'run-1',
            status: 'FAILED',
            triggerType: 'MANUAL',
            criteriaVersion: 1,
            scoringVersion: 'v1',
            candidateCount: 0,
            eligibleCount: 0,
            error: 'Job status is CLOSED.',
            createdAt: new Date(),
            startedAt: new Date(),
            completedAt: new Date(),
          },
        }}
      />,
    );

    expect(screen.getByText('The last matching run failed')).toBeVisible();
    expect(screen.getByText('Job status is CLOSED.')).toBeVisible();
  });

  it('shows the failed-run banner while keeping the last successful shortlist', () => {
    render(
      <MatchesShortlist
        {...baseProps}
        matches={{
          ...baseProps.matches,
          failedRun: {
            id: 'run-failed',
            status: 'FAILED',
            triggerType: 'MANUAL',
            criteriaVersion: 1,
            scoringVersion: 'v4',
            candidateCount: 13,
            eligibleCount: 0,
            error: 'UndefinedTable: relation "embeddings" does not exist',
            createdAt: new Date('2026-12-02T15:05:00.000Z'),
            startedAt: new Date('2026-12-02T15:05:00.000Z'),
            completedAt: new Date('2026-12-02T15:05:00.000Z'),
          },
          run: {
            id: 'run-completed',
            status: 'COMPLETED',
            triggerType: 'MANUAL',
            criteriaVersion: 1,
            scoringVersion: 'v4',
            candidateCount: 13,
            eligibleCount: 1,
            error: null,
            createdAt: new Date('2026-12-02T15:00:00.000Z'),
            startedAt: new Date('2026-12-02T15:00:00.000Z'),
            completedAt: new Date('2026-12-02T15:00:00.000Z'),
          },
          total: 1,
          matches: [
            {
              applicantId: 'applicant-1',
              fullName: 'TEST Applicant Recheck',
              score: 84,
              reviewStatus: 'NEW',
              reviewReasonCode: null,
              reviewNote: null,
              applicantResponse: null,
              refusalReasonCode: null,
              summary: 'Exact skill match',
              factors: [],
              completeness: null,
              thinProfile: false,
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByText('The latest matching run failed; showing the last successful shortlist.'),
    ).toBeVisible();
    expect(screen.getByText('UndefinedTable: relation "embeddings" does not exist')).toBeVisible();
    expect(screen.getByText('Last successful run')).toBeVisible();
    expect(screen.getByText(/Last successful calculation/)).toBeVisible();
    expect(screen.getByText('TEST Applicant Recheck')).toBeVisible();
    expect(screen.getByText('84')).toBeVisible();
  });

  it('toasts on successful queueing and surfaces the API error on a rate limit', async () => {
    apiFetchMock.mockResolvedValueOnce({ data: { queued: true } });
    render(<MatchesShortlist {...baseProps} />);

    fireEvent.click(recalculateButton());
    await waitFor(() =>
      expect(successToastMock).toHaveBeenCalledWith('Recalculation queued…', {
        id: 'matches-refresh-job-1-result',
        duration: 8_000,
      }),
    );

    apiFetchMock.mockRejectedValueOnce(
      new ApiClientError(429, null, 'Refresh limit reached. Try again in a minute.'),
    );
    fireEvent.click(recalculateButton());
    await waitFor(() =>
      expect(errorToastMock).toHaveBeenCalledWith('Refresh limit reached. Try again in a minute.', {
        id: 'matches-refresh-job-1-result',
        duration: 8_000,
      }),
    );
  });

  it('keeps the worker-down follow-up toast visible at 3, 5, and 8 seconds after the click', async () => {
    apiFetchMock.mockImplementationOnce(
      async () =>
        new Promise((resolve) => setTimeout(() => resolve({ data: { queued: true } }), 900)),
    );
    render(
      <>
        <MatchesShortlist {...baseProps} />
        <Toaster />
      </>,
    );

    const clickAt = Date.now();
    const notifications = screen.getByRole('region', { name: /Notifications/ });
    fireEvent.click(recalculateButton());
    expect(await screen.findByText('Queueing recalculation…')).toBeVisible();
    expect(await screen.findByText('Recalculation queued…')).toBeVisible();

    for (const targetMs of [3_000, 5_000, 8_000]) {
      await act(async () => {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, targetMs - (Date.now() - clickAt))),
        );
      });
      expect(Date.now() - clickAt).toBeGreaterThanOrEqual(targetMs);
      expect(within(notifications).getByText('Recalculation queued…')).toBeVisible();
    }

    expect(screen.getByText('pnpm matching:dev')).toBeVisible();
  }, 12_000);

  it('keeps the worker-down follow-up toast visible at three and eight seconds', async () => {
    let resolveRequest: ((value: { data: { queued: boolean } }) => void) | undefined;
    apiFetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    render(
      <>
        <MatchesShortlist {...baseProps} />
        <Toaster />
      </>,
    );

    fireEvent.click(recalculateButton());

    expect(await screen.findByText('Queueing recalculation…')).toBeVisible();
    expect(loadingToastMock).toHaveBeenCalledWith('Queueing recalculation…', {
      id: 'matches-refresh-job-1',
      duration: 15_000,
    });

    if (!resolveRequest) throw new Error('The refresh request did not start');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 12_000));
    });
    expect(screen.getByText('Queueing recalculation…')).toBeVisible();
    expect(recalculateButton()).toBeDisabled();
    resolveRequest({ data: { queued: true } });

    expect(await screen.findByText('Recalculation queued…')).toBeVisible();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    });
    expect(screen.getByText('Recalculation queued…')).toBeVisible();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    });
    expect(screen.getByText('pnpm matching:dev')).toBeVisible();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    });
    expect(screen.getByText('Recalculation queued…')).toBeVisible();
  }, 25_000);
});

describe('MatchesShortlist reject dialog (F16)', () => {
  const rejectProps = {
    ...baseProps,
    reasons: [{ code: 'NOT_FIT', label: 'Not a fit', requiresNote: false }],
    matches: {
      ...baseProps.matches,
      run: {
        id: 'run-1',
        status: 'COMPLETED',
        triggerType: 'MANUAL',
        criteriaVersion: 1,
        scoringVersion: 'v1',
        candidateCount: 1,
        eligibleCount: 1,
        error: null,
        createdAt: new Date(),
        startedAt: new Date(),
        completedAt: new Date(),
      },
      total: 1,
      matches: [
        {
          applicantId: 'applicant-1',
          fullName: 'Test Applicant',
          score: 84,
          reviewStatus: 'NEW',
          reviewReasonCode: null,
          reviewNote: null,
          applicantResponse: null,
          refusalReasonCode: null,
          summary: 'Exact skill match',
          factors: [],
          completeness: null,
          thinProfile: false,
        },
      ],
    },
  };

  function openRejectModal() {
    render(<MatchesShortlist {...rejectProps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Reason' }), {
      target: { value: 'NOT_FIT' },
    });
  }

  it('requires a note for every rejection, even when the reason does not flag requiresNote', () => {
    openRejectModal();

    fireEvent.click(screen.getByRole('button', { name: 'Reject & notify' }));

    expect(
      screen.getByText('Add a short note (at least 5 characters) — every rejection needs one.'),
    ).toBeVisible();
    expect(apiFetchMock).not.toHaveBeenCalled();
  });

  it('renders a reject 422 under the reason and note fields instead of the banner', async () => {
    openRejectModal();
    fireEvent.change(screen.getByRole('textbox', { name: 'Note (required)' }), {
      target: { value: 'not a fit at all' },
    });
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

    fireEvent.click(screen.getByRole('button', { name: 'Reject & notify' }));

    expect(await screen.findByText('Choose a valid reason')).toBeVisible();
    expect(screen.getByText('Note must be at least 5 characters')).toBeVisible();
    expect(document.getElementById('reject-reason-error')).toHaveTextContent(
      'Choose a valid reason',
    );
    expect(document.getElementById('reject-note-error')).toHaveTextContent(
      'Note must be at least 5 characters',
    );
    // No banner + toast duplication: only the two inline field errors exist.
    expect(screen.getAllByRole('alert')).toHaveLength(2);
  });
});
