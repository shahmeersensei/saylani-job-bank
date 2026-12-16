'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { BarChart3, Check, Eye, RefreshCw, UserPlus, Users, X } from 'lucide-react';
import type { JobMatchView, MatchesPage, MatchReviewStatus } from '@/domains/matching';
import { ApiClientError, apiFetch, friendlyApiError } from '@/lib/api/client';
import { formatDate } from '@/lib/format/date';
import { Badge, Button, Select, StatusPill, Textarea } from '@/components/atoms';
import { EmptyState, FormField, Modal, toast } from '@/components/molecules';
import { toFieldErrors, type FieldErrors } from '@/app/(dashboard)/_components/applicants/form';
import { DataTable } from '@/components/organisms';

export interface ReasonOption {
  code: string;
  label: string;
  requiresNote: boolean;
}

interface Props {
  jobId: string;
  jobTitle: string;
  /** Recalculate is only allowed for OPEN jobs — show that instead of a confusing error. */
  jobStatus: string;
  vacancies: number;
  vacanciesFilled: number;
  matches: MatchesPage;
  page: number;
  pageSize: number;
  /** Active REJECTION_REASON codes (master data) for the reject dialog. */
  reasons: ReasonOption[];
}

type Tone = 'success' | 'danger' | 'warning' | 'neutral' | 'info';

const REVIEW_PILL: Record<string, { label: string; tone: Tone; pulse?: boolean }> = {
  NEW: { label: 'New', tone: 'neutral', pulse: true },
  REVIEWED: { label: 'Reviewed', tone: 'info' },
  SHORTLISTED: { label: 'Shortlisted', tone: 'success' },
  HIRED: { label: 'Hired', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

const FACTOR_LABELS: Record<string, string> = {
  required_skills: 'Required skills',
  preferred_skills: 'Preferred skills',
  experience: 'Experience',
  education: 'Education',
  languages: 'Languages',
  salary: 'Salary',
  preferences: 'Job preferences',
  text_fit: 'Profile fit (AI)',
};

const RUN_PILL: Record<string, { label: string; tone: Tone; pulse?: boolean }> = {
  COMPLETED: { label: 'Up to date', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  RUNNING: { label: 'Running…', tone: 'info', pulse: true },
};

const shortId = (id: string) => id.slice(0, 8);

const TERMINAL: MatchReviewStatus[] = ['HIRED', 'REJECTED'];

type MatchRow = JobMatchView & { rank: number };
type PendingDecision = { applicantId: string; name: string } | null;

export function MatchesShortlist({
  jobId,
  jobTitle,
  jobStatus,
  vacancies,
  vacanciesFilled,
  matches,
  page,
  pageSize,
  reasons,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshQueuedAt, setRefreshQueuedAt] = useState<number | null>(null);
  const [workerWaitExpired, setWorkerWaitExpired] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [breakdown, setBreakdown] = useState<JobMatchView | null>(null);
  const [rejecting, setRejecting] = useState<PendingDecision>(null);
  const [hiring, setHiring] = useState<PendingDecision>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [rejectErrors, setRejectErrors] = useState<FieldErrors>({});

  const { run } = matches;
  const failedRun = matches.failedRun ?? (run?.status === 'FAILED' ? run : null);
  const showingLastSuccessfulRun = failedRun !== null && run?.status === 'COMPLETED';
  const rows = matches.matches.map((m, i) => ({ ...m, rank: (page - 1) * pageSize + i + 1 }));
  const runIsPending = run?.status === 'PENDING';
  const runIsRunning = run?.status === 'RUNNING';
  const runIsActive = runIsPending || runIsRunning;
  const pendingEventAt = matches.pendingAt?.getTime() ?? 0;
  const localQueueAt = refreshQueuedAt ?? 0;
  const latestQueueAt = Math.max(pendingEventAt, localQueueAt) || null;
  const queuedSince = runIsPending ? run.createdAt.getTime() : runIsRunning ? null : latestQueueAt;

  useEffect(() => {
    if (!run || runIsActive || refreshQueuedAt === null) return;
    if (run.createdAt.getTime() >= refreshQueuedAt) setRefreshQueuedAt(null);
  }, [run, runIsActive, refreshQueuedAt]);

  useEffect(() => {
    if (queuedSince === null) {
      setWorkerWaitExpired(false);
      return;
    }

    setWorkerWaitExpired(false);
    const timer = setTimeout(
      () => setWorkerWaitExpired(true),
      Math.max(0, 5_000 - (Date.now() - queuedSince)),
    );
    return () => clearTimeout(timer);
  }, [queuedSince]);

  const reasonLabel = (code: string | null) =>
    code ? (reasons.find((r) => r.code === code)?.label ?? code) : null;

  const goToPage = (next: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next <= 1) params.delete('page');
    else params.set('page', String(next));
    router.push(`${pathname}${params.toString() ? `?${params}` : ''}`);
  };

  async function handleRefresh() {
    setRefreshing(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    const toastId = `matches-refresh-${jobId}`;
    toast.loading('Queueing recalculation…', { id: toastId, duration: 15_000 });
    try {
      await apiFetch(`/api/v1/jobs/${jobId}/matches/refresh`, {
        method: 'POST',
        signal: controller.signal,
      });
      setRefreshQueuedAt(Date.now());
      toast.dismiss(toastId);
      toast.success('Recalculation queued…', { id: `${toastId}-result`, duration: 8_000 });
      router.refresh();
      setTimeout(() => router.refresh(), 2_500);
      setTimeout(() => router.refresh(), 7_000);
    } catch (e) {
      toast.dismiss(toastId);
      toast.error(
        controller.signal.aborted
          ? 'The request timed out. It may still be queued; refresh the page before retrying.'
          : friendlyApiError(e),
        { id: `${toastId}-result`, duration: 8_000 },
      );
    } finally {
      clearTimeout(timeout);
      setRefreshing(false);
    }
  }

  const canRefresh = jobStatus === 'OPEN';

  async function decide(
    applicantId: string,
    reviewStatus: MatchReviewStatus,
    extra?: { reasonCode?: string; note?: string },
  ) {
    setActingId(applicantId);
    try {
      await apiFetch(`/api/v1/jobs/${jobId}/matches/${applicantId}`, {
        method: 'PATCH',
        body: { reviewStatus, ...extra },
      });
      toast.success(`Marked as ${REVIEW_PILL[reviewStatus]?.label.toLowerCase() ?? reviewStatus}.`);
      setRejecting(null);
      setHiring(null);
      setRejectReason('');
      setRejectNote('');
      setModalError(null);
      setRejectErrors({});
      router.refresh();
    } catch (e) {
      // A reject 422 carries per-field issues — show them under the fields
      // instead of duplicating the banner + toast. Anything else keeps the
      // banner + toast as before.
      if (reviewStatus === 'REJECTED' && e instanceof ApiClientError && e.issues.length > 0) {
        setRejectErrors(toFieldErrors(e.issues));
        setModalError(null);
      } else {
        const message = friendlyApiError(e);
        setModalError(message);
        toast.error(message);
      }
    } finally {
      setActingId(null);
    }
  }

  function submitReject() {
    if (!rejecting) return;
    const chosen = reasons.find((r) => r.code === rejectReason);
    if (!chosen) {
      setModalError('Choose a rejection reason');
      return;
    }
    // The server requires a ≥5-char note for EVERY rejection (decisionBody),
    // not just when the reason flags requiresNote — enforce it here so a
    // no-note reason stops 422ing on `note`.
    if (rejectNote.trim().length < 5) {
      setModalError('Add a short note (at least 5 characters) — every rejection needs one.');
      return;
    }
    void decide(rejecting.applicantId, 'REJECTED', {
      reasonCode: chosen.code,
      ...(rejectNote.trim() ? { note: rejectNote.trim() } : {}),
    });
  }

  const refreshButton = (
    <Button
      size="sm"
      onClick={handleRefresh}
      disabled={refreshing || !canRefresh}
      loading={refreshing}
      title={canRefresh ? undefined : 'Only open jobs can be re-matched — publish this job first.'}
    >
      <RefreshCw className="mr-1.5 size-4" />
      Recalculate
    </Button>
  );

  const queuedRequest = queuedSince !== null && !runIsActive;

  // No completed or failed run yet, or the worker has not finished this run.
  if (!run || runIsActive) {
    return (
      <div className="grid w-full gap-6">
        <ShortlistHeader
          jobTitle={jobTitle}
          jobStatus={jobStatus}
          vacancies={vacancies}
          vacanciesFilled={vacanciesFilled}
          onRefresh={refreshButton}
        />
        {runIsActive || queuedRequest ? (
          <div className="border-border bg-surface grid gap-2 rounded-xl border p-5" role="status">
            <div className="flex items-center gap-2">
              <StatusPill
                label={runIsRunning ? 'Running…' : 'Queued'}
                tone={runIsRunning ? 'info' : 'neutral'}
                pulse={runIsRunning}
              />
              <p className="text-fg font-medium">
                {runIsRunning ? 'Matching is running' : 'Matching is queued'}
              </p>
            </div>
            <p className="text-fg-muted text-sm">
              {runIsRunning
                ? 'Scores will appear when the matching worker finishes.'
                : 'The request is waiting for the matching worker to start.'}
            </p>
            {workerWaitExpired && !runIsRunning && (
              <p className="text-warning text-sm" role="alert">
                The request is still pending in the queue. The matching worker may not be running;
                start it locally with <span className="font-mono">pnpm matching:dev</span>.
              </p>
            )}
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="Matching hasn't run for this job yet"
            description={
              canRefresh
                ? 'The engine shortlists eligible applicants by skills, experience, distance and preferences. Run it now. If the request stays queued, start the matching worker locally with pnpm matching:dev.'
                : 'Matching runs when the job is published. Publish this job to generate the shortlist.'
            }
            action={refreshButton}
          />
        )}
      </div>
    );
  }

  const runPill = queuedRequest
    ? { label: 'Recalculation queued', tone: 'info' as const, pulse: true }
    : showingLastSuccessfulRun
      ? { label: 'Last successful run', tone: 'warning' as const }
      : (RUN_PILL[run.status] ?? { label: run.status, tone: 'neutral' as const });

  return (
    <div className="grid w-full gap-6">
      <ShortlistHeader
        jobTitle={jobTitle}
        jobStatus={jobStatus}
        vacancies={vacancies}
        vacanciesFilled={vacanciesFilled}
        onRefresh={refreshButton}
      />

      {failedRun && (
        <div className="border-danger/40 bg-danger-soft/40 rounded-xl border p-4">
          <p className="text-fg text-sm font-medium">
            {showingLastSuccessfulRun
              ? 'The latest matching run failed; showing the last successful shortlist.'
              : 'The last matching run failed'}
          </p>
          <p className="text-fg-muted mt-1 text-sm">
            {failedRun.error ?? 'No details were recorded.'}
          </p>
        </div>
      )}

      {queuedRequest && (
        <div className="border-border bg-surface grid gap-2 rounded-xl border p-4" role="status">
          <p className="text-fg text-sm font-medium">Recalculation is queued</p>
          <p className="text-fg-muted text-sm">
            Waiting for the matching worker to start. If it remains pending, start the worker
            locally with <span className="font-mono">pnpm matching:dev</span>.
          </p>
          {workerWaitExpired && (
            <p className="text-warning text-sm" role="alert">
              The request is still pending in the queue. The matching worker may not be running.
            </p>
          )}
        </div>
      )}

      <div className="border-border bg-surface flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border px-5 py-3 text-sm">
        <StatusPill {...runPill} />
        <span className="text-fg-muted">
          <span className="numeric text-fg font-medium">{matches.total}</span> eligible of{' '}
          <span className="numeric">{run.candidateCount ?? '—'}</span> candidates
        </span>
        {run.completedAt && (
          <>
            <span className="text-fg-subtle">
              {showingLastSuccessfulRun ? 'Last successful calculation' : 'Calculated'}{' '}
              {formatDate(run.completedAt)}
            </span>
            <span className="text-fg-subtle ml-2">
              · The matching worker must be running for a fresh run — locally:{' '}
              <span className="font-mono text-[10px]">pnpm matching:dev</span>
            </span>
          </>
        )}
        <Badge variant="outline" size="sm" className="text-fg-subtle">
          scoring {run.scoringVersion}
        </Badge>
      </div>

      <DataTable<MatchRow>
        caption="Applicant shortlist"
        rows={rows}
        getRowId={(r) => r.applicantId}
        empty={
          <EmptyState
            icon={Users}
            title="No eligible applicants yet"
            description="Nobody matched the required skills and filters. Try widening the requirements or wait for new applicants."
            compact
          />
        }
        pagination={{
          page,
          pageCount: Math.max(1, Math.ceil(matches.total / pageSize)),
          pageSize,
          total: matches.total,
          onPageChange: goToPage,
        }}
        columns={[
          {
            id: 'rank',
            header: '#',
            cell: (r) => <span className="text-fg-subtle numeric w-6 text-right">{r.rank}</span>,
          },
          {
            id: 'applicant',
            header: 'Applicant',
            cell: (r) => (
              <div className="grid min-w-0">
                <span className="truncate font-medium">{r.fullName ?? 'Deleted applicant'}</span>
                <span className="text-fg-subtle numeric truncate text-xs">
                  id {shortId(r.applicantId)}
                </span>
              </div>
            ),
          },
          {
            id: 'score',
            header: 'Score',
            cell: (r) => (
              <div className="flex items-center gap-2">
                <span className="numeric w-8 text-right font-semibold">{r.score ?? '—'}</span>
                <div className="bg-surface-muted h-1.5 w-16 overflow-hidden rounded-full">
                  <div
                    className="bg-primary h-full rounded-full transition-all"
                    style={{ width: `${Math.min(100, r.score ?? 0)}%` }}
                  />
                </div>
                {r.thinProfile && (
                  <Badge
                    tone="warning"
                    size="sm"
                    title="Thin profile: fewer than half the scored factors had real data behind them, so this score is weakly evidenced. Ask the applicant to complete their profile before shortlisting."
                  >
                    Thin profile
                  </Badge>
                )}
              </div>
            ),
          },
          {
            id: 'status',
            header: 'Status',
            cell: (r) => {
              const rejectedReason =
                r.reviewStatus === 'REJECTED' ? reasonLabel(r.reviewReasonCode) : null;
              const responseLine =
                r.reviewStatus === 'HIRED'
                  ? r.applicantResponse === 'ACCEPTED'
                    ? 'Accepted ✓'
                    : r.applicantResponse === 'DECLINED'
                      ? `Declined — ${reasonLabel(r.refusalReasonCode) ?? 'no reason'}`
                      : 'Awaiting response'
                  : null;
              return (
                <div className="grid gap-0.5">
                  <StatusPill
                    {...(REVIEW_PILL[r.reviewStatus] ?? { label: r.reviewStatus, tone: 'neutral' })}
                  />
                  {rejectedReason && (
                    <span
                      className="text-fg-subtle max-w-40 truncate text-xs"
                      title={r.reviewNote ?? undefined}
                    >
                      {rejectedReason}
                      {r.reviewNote ? ' · note' : ''}
                    </span>
                  )}
                  {responseLine && (
                    <span
                      className={
                        r.applicantResponse === 'DECLINED'
                          ? 'text-warning max-w-40 truncate text-xs'
                          : 'text-fg-subtle max-w-40 truncate text-xs'
                      }
                    >
                      {responseLine}
                    </span>
                  )}
                </div>
              );
            },
          },
          {
            id: 'actions',
            header: <span className="sr-only">Actions</span>,
            cell: (r) => {
              const busy = actingId === r.applicantId;
              const terminal = TERMINAL.includes(r.reviewStatus as MatchReviewStatus);
              return (
                <div className="flex items-center justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setBreakdown(r)}
                    title="Score breakdown"
                  >
                    <BarChart3 className="size-4" />
                  </Button>
                  {!terminal && r.reviewStatus !== 'REVIEWED' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => decide(r.applicantId, 'REVIEWED')}
                      title="Mark reviewed"
                    >
                      <Eye className="size-4" />
                    </Button>
                  )}
                  {!terminal && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          setRejectReason('');
                          setRejectNote('');
                          setModalError(null);
                          setRejectErrors({});
                          setRejecting({
                            applicantId: r.applicantId,
                            name: r.fullName ?? shortId(r.applicantId),
                          });
                        }}
                        title="Reject"
                      >
                        <X className="text-danger size-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          setModalError(null);
                          setHiring({
                            applicantId: r.applicantId,
                            name: r.fullName ?? shortId(r.applicantId),
                          });
                        }}
                        title="Hire"
                      >
                        <UserPlus className="text-success size-4" />
                      </Button>
                    </>
                  )}
                </div>
              );
            },
          },
        ]}
      />

      <Modal
        open={breakdown !== null}
        onOpenChange={(open) => !open && setBreakdown(null)}
        title="Score breakdown"
        description={
          breakdown
            ? `${breakdown.fullName ?? shortId(breakdown.applicantId)} · ${breakdown.score ?? '—'} / 100`
            : undefined
        }
        size="md"
      >
        {breakdown && (
          <div className="grid gap-4">
            <p className="text-fg-muted text-sm">{breakdown.summary}</p>
            {breakdown.completeness !== null && (
              <p className="text-fg-muted text-sm">
                Profile completeness: {Math.round(breakdown.completeness * 100)}% of factors scored
                from real data
                {breakdown.thinProfile
                  ? ' — thin profile, treat this score as weakly evidenced.'
                  : '.'}
              </p>
            )}
            <ul className="grid gap-3">
              {breakdown.factors.map((f) => {
                const pct = f.weight > 0 ? Math.round((f.score / f.weight) * 100) : 0;
                return (
                  <li key={f.factor} className="grid gap-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-fg text-sm font-medium">
                        {FACTOR_LABELS[f.factor] ?? f.factor}
                        {!f.hasData && (
                          <span className="text-fg-subtle font-normal"> · no data</span>
                        )}
                      </span>
                      <span className="text-fg-subtle numeric text-xs">
                        {f.score.toFixed(1)} / {f.weight.toFixed(1)}
                      </span>
                    </div>
                    <div className="bg-surface-muted h-1.5 overflow-hidden rounded-full">
                      <div
                        className={
                          pct >= 70
                            ? 'bg-success h-full rounded-full'
                            : pct >= 40
                              ? 'bg-warning h-full rounded-full'
                              : 'bg-danger h-full rounded-full'
                        }
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <p className="text-fg-subtle text-xs">{f.reason}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Modal>

      {/* Reject dialog — reason and note are mandatory (master data); the
          server requires a note for every rejection, not just when the
          reason flags requiresNote. */}
      <Modal
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRejecting(null);
            setModalError(null);
            setRejectErrors({});
          }
        }}
        title="Reject applicant"
        description={rejecting ? rejecting.name : undefined}
        size="sm"
      >
        <div className="grid gap-4">
          <p className="text-fg-muted text-sm">
            The applicant is notified in-app and by email. Choose an honest reason — it feeds back
            into match quality.
          </p>
          <FormField label="Reason" id="reject-reason" error={rejectErrors.reasonCode} required>
            <Select
              id="reject-reason"
              placeholder="Choose a reason…"
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                setModalError(null);
                setRejectErrors({});
              }}
              options={reasons.map((r) => ({ value: r.code, label: r.label }))}
            />
          </FormField>
          <FormField label="Note (required)" id="reject-note" error={rejectErrors.note} required>
            <Textarea
              id="reject-note"
              rows={3}
              maxLength={500}
              placeholder="Short context for the record…"
              value={rejectNote}
              onChange={(e) => {
                setRejectNote(e.target.value);
                setModalError(null);
                setRejectErrors({});
              }}
            />
          </FormField>
          {modalError && (
            <p className="text-danger text-sm" role="alert">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setRejecting(null);
                setModalError(null);
                setRejectErrors({});
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={actingId !== null}
              loading={actingId !== null && rejecting !== null}
              onClick={submitReject}
            >
              Reject & notify
            </Button>
          </div>
        </div>
      </Modal>

      {/* Hire dialog — confirms before the offer goes out. */}
      <Modal
        open={hiring !== null}
        onOpenChange={(open) => {
          if (!open) {
            setHiring(null);
            setModalError(null);
          }
        }}
        title="Hire applicant"
        description={hiring ? `${hiring.name} will be notified of the selection` : undefined}
        size="sm"
      >
        <div className="grid gap-4">
          <p className="text-fg-muted text-sm">
            The applicant receives the offer in-app and by email, and can accept or decline with a
            reason. You will be notified either way.
          </p>
          {modalError && (
            <p className="text-danger text-sm" role="alert">
              {modalError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setHiring(null);
                setModalError(null);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={actingId !== null}
              loading={actingId !== null && hiring !== null}
              onClick={() => hiring && decide(hiring.applicantId, 'HIRED')}
              leftIcon={<Check className="size-4" />}
            >
              Hire & notify
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function ShortlistHeader({
  jobTitle,
  jobStatus,
  vacancies,
  vacanciesFilled,
  onRefresh,
}: {
  jobTitle: string;
  jobStatus: string;
  vacancies: number;
  vacanciesFilled: number;
  onRefresh: ReactNode;
}) {
  const statusLabel =
    jobStatus === 'OPEN' ? 'Open' : `${jobStatus.slice(0, 1)}${jobStatus.slice(1).toLowerCase()}`;
  return (
    <div className="grid gap-4">
      <section className="border-border bg-surface flex flex-wrap items-center justify-between gap-4 rounded-xl border p-5">
        <h1 className="text-fg text-2xl font-semibold">{jobTitle}</h1>
        <div className="flex items-center gap-4">
          <StatusPill label={statusLabel} tone={jobStatus === 'OPEN' ? 'success' : 'neutral'} />
          <span className="text-fg-muted numeric text-sm">
            {vacanciesFilled}/{vacancies} filled
          </span>
        </div>
      </section>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-fg text-xl font-semibold">Applicant shortlist</h2>
          <p className="text-fg-muted mt-1 text-sm">
            Ranked by the auto-matching engine — shortlist, hire or reject; every decision notifies
            the applicant.
          </p>
        </div>
        <div className="shrink-0">{onRefresh}</div>
      </header>
    </div>
  );
}
