'use client';

import { useState, useTransition } from 'react';
import {
  BONUS_TIER_LABELS,
  GENDER_PREFERENCE_LABELS,
  JOB_STATUS_LABELS,
  JOB_TYPE_LABELS,
  MEDICAL_COVERAGE_LABELS,
  SHIFT_TYPE_LABELS,
} from '@jobbank/shared';
import type { JobView } from '@/domains/job';
import type { EmployerReferralView } from '@/domains/placement';
import { apiFetch, friendlyApiError } from '@/lib/api/client';
import { Badge, Button, Link } from '@/components/atoms';
import { Modal, toast } from '@/components/molecules';
// The job barrel re-exports server-only modules (profile.ts, staff.ts), so
// a client component cannot import from '@/domains/job' — webpack pulls the
// whole barrel graph and the build fails on 'server-only'. Import the
// client-safe machine module directly instead.
// eslint-disable-next-line no-restricted-imports
import { allowedTransitions } from '@/domains/job/machine';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Trash2, Users } from 'lucide-react';

interface Props {
  job: JobView;
  /** Resolved master-data label for the job category (not the raw code). */
  categoryLabel?: string;
  /** Resolved master-data label for the designation, when set. */
  designationLabel?: string | null;
  /** Where the employer screens live: staff consoles use their own path. */
  basePath?: string;
  /** Candidates staff referred to this job (FORWARDED onward). */
  referrals?: EmployerReferralView[];
  cityLabels?: Record<string, string>;
}

const STATUS_BADGE: Record<
  string,
  { tone: 'success' | 'danger' | 'warning' | 'neutral' | 'info' }
> = {
  DRAFT: { tone: 'neutral' },
  OPEN: { tone: 'success' },
  PAUSED: { tone: 'warning' },
  FILLED: { tone: 'success' },
  CLOSED: { tone: 'neutral' },
  EXPIRED: { tone: 'danger' },
};

const TRANSITION_LABELS: Record<string, string> = {
  publish: 'Publish',
  pause: 'Pause',
  resume: 'Resume',
  close: 'Close',
  reopen: 'Reopen',
};

const TRANSITION_STATUS: Record<string, string> = {
  publish: 'OPEN',
  pause: 'PAUSED',
  resume: 'OPEN',
  close: 'CLOSED',
  reopen: 'OPEN',
};

const REFERRAL_STATUS_LABELS: Record<
  string,
  { label: string; tone: 'success' | 'danger' | 'warning' | 'neutral' | 'info' }
> = {
  FORWARDED: { label: 'Referred', tone: 'info' },
  EMPLOYER_INTERVIEW_SCHEDULED: { label: 'Interview scheduled', tone: 'info' },
  EMPLOYER_INTERVIEW_POSTPONED: { label: 'Interview postponed', tone: 'warning' },
  EMPLOYER_INTERVIEW_CANCELLED: { label: 'Interview cancelled', tone: 'warning' },
  ON_HOLD: { label: 'On hold', tone: 'warning' },
  OFFER_EXTENDED: { label: 'Offer extended', tone: 'success' },
  EMPLOYER_REJECTED: { label: 'Not selected', tone: 'danger' },
  APPLICANT_REFUSED: { label: 'Offer refused', tone: 'danger' },
  HIRED: { label: 'Hired', tone: 'success' },
};

function KV({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-fg-subtle text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="text-fg text-sm">{value ?? '—'}</dd>
    </div>
  );
}

export function JobDetailPanel({
  job,
  categoryLabel,
  designationLabel,
  basePath = '/employer',
  referrals = [],
  cityLabels = {},
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const transitions = allowedTransitions(job.status);
  const pill = STATUS_BADGE[job.status] ?? { tone: 'neutral' as const };
  // Mirrors jobEditability() on the server (DRAFT / OPEN / PAUSED). Edit used to show for DRAFT
  // only, so a company could not fix a live job, e.g. one a verifier posted for it.
  // rules.ts is server-only, so the check is repeated here.
  const canEdit = job.status === 'DRAFT' || job.status === 'OPEN' || job.status === 'PAUSED';

  function handleTransition(transition: string) {
    startTransition(async () => {
      setError(null);
      try {
        await apiFetch<JobView>(`/api/v1/jobs/me/${job.id}/status`, {
          method: 'PATCH',
          body: { status: TRANSITION_STATUS[transition] },
        });
        toast.success(
          `${TRANSITION_LABELS[transition] === 'Publish' ? 'Job published.' : `Job ${(TRANSITION_LABELS[transition] ?? transition).toLowerCase()}d.`}`,
        );
        router.refresh();
      } catch (e) {
        const message = friendlyApiError(e);
        setError(message);
        toast.error(message);
      }
    });
  }

  function handleDelete() {
    // Audit 2026-11-10 (M19): deleting a draft was one click with no
    // confirmation. The modal below asks first; this only runs from it.
    setShowDeleteConfirm(false);
    startTransition(async () => {
      setError(null);
      try {
        await apiFetch<{ deleted: boolean }>(`/api/v1/jobs/me/${job.id}`, { method: 'DELETE' });
        router.push(`${basePath}/jobs`);
      } catch (e) {
        setError(friendlyApiError(e));
      }
    });
  }

  return (
    <div className="grid w-full gap-6">
      <div>
        <Link
          href={`${basePath}/jobs`}
          variant="unstyled"
          className="text-fg-muted mb-3 flex items-center gap-1 text-sm hover:underline"
        >
          <ArrowLeft className="size-4" />
          Back to Jobs
        </Link>
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-fg text-2xl font-semibold">{job.title}</h1>
            <p className="text-fg-muted mt-1 text-sm">
              {categoryLabel ?? job.categoryCode}
              {designationLabel ? ` · ${designationLabel}` : ''}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge tone={pill.tone}>{JOB_STATUS_LABELS[job.status]}</Badge>
            {job.status === 'DRAFT' ? (
              <Button
                size="sm"
                variant="secondary"
                disabled
                title="Shortlist is not available until the job is published"
              >
                <Users className="mr-1.5 size-4" />
                Shortlist
              </Button>
            ) : (
              <Link href={`${basePath}/jobs/${job.id}/matches`}>
                <Button size="sm" variant="secondary">
                  <Users className="mr-1.5 size-4" />
                  Shortlist
                </Button>
              </Link>
            )}
            {canEdit && (
              <Link href={`${basePath}/jobs/${job.id}/edit`}>
                <Button size="sm" variant="secondary">
                  <Pencil className="mr-1.5 size-4" />
                  Edit
                </Button>
              </Link>
            )}
            {/* Delete stays draft-only, as deleteJob enforces on the server. */}
            {job.status === 'DRAFT' && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={pending}
              >
                <Trash2 className="text-danger mr-1.5 size-4" />
                Delete
              </Button>
            )}
          </div>
        </header>
      </div>

      <div className="border-border bg-surface grid gap-4 rounded-xl border p-5">
        <h2 className="text-fg font-medium">Job details</h2>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3">
          <KV label="Type" value={JOB_TYPE_LABELS[job.jobType]} />
          <KV label="Shift" value={SHIFT_TYPE_LABELS[job.shift]} />
          <KV label="Gender" value={GENDER_PREFERENCE_LABELS[job.genderPreference]} />
          <KV label="Vacancies" value={`${job.vacanciesFilled} / ${job.vacancies} filled`} />
          {(job.salaryMin != null || job.salaryMax != null) && (
            <KV
              label="Salary (PKR/mo)"
              value={
                job.salaryMin != null && job.salaryMax != null
                  ? `PKR ${job.salaryMin.toLocaleString('en-PK')} – ${job.salaryMax.toLocaleString('en-PK')}`
                  : job.salaryMin != null
                    ? `From PKR ${job.salaryMin.toLocaleString('en-PK')}`
                    : `Up to PKR ${job.salaryMax!.toLocaleString('en-PK')}`
              }
            />
          )}
          {job.locations[0] && (
            <KV
              label="Work location"
              value={(() => {
                const location = job.locations[0];
                const city = cityLabels[location.cityCode] ?? location.cityCode;
                return location.addressLine.toLowerCase().includes(city.toLowerCase())
                  ? location.addressLine
                  : `${location.addressLine}, ${city}`;
              })()}
            />
          )}
        </dl>
      </div>

      <div className="border-border bg-surface rounded-xl border p-5">
        <h2 className="text-fg mb-3 font-medium">Description</h2>
        <p className="text-fg-muted text-sm whitespace-pre-wrap">{job.description}</p>
      </div>

      <div
        id="referred-candidates"
        className="border-border bg-surface grid gap-3 rounded-xl border p-5"
      >
        <h2 className="text-fg font-medium">Referred candidates</h2>
        {referrals.length === 0 ? (
          <p className="text-fg-muted text-sm">No candidates have been referred to this job.</p>
        ) : (
          <ul className="divide-border divide-y">
            {referrals.map((referral) => {
              const status = REFERRAL_STATUS_LABELS[referral.status] ?? {
                label: referral.status,
                tone: 'neutral' as const,
              };
              return (
                <li key={referral.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-fg text-sm font-medium">{referral.applicantName}</p>
                    <p className="text-fg-muted text-xs">
                      Referred {new Date(referral.createdAt).toLocaleDateString('en-PK')}
                      {referral.note ? ` · “${referral.note}”` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <Link href={`${basePath}/jobs/${job.id}/candidates/${referral.id}`}>
                      <Button size="sm" variant="secondary">
                        View candidate
                      </Button>
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-border bg-surface grid gap-4 rounded-xl border p-5">
        <h2 className="text-fg font-medium">Benefits &amp; Perks</h2>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3">
          <KV
            label="Medical coverage"
            value={
              MEDICAL_COVERAGE_LABELS[
                job.medicalCoverage as keyof typeof MEDICAL_COVERAGE_LABELS
              ] ?? job.medicalCoverage
            }
          />
          <KV
            label="Bonus"
            value={
              BONUS_TIER_LABELS[job.bonusTier as keyof typeof BONUS_TIER_LABELS] ?? job.bonusTier
            }
          />
          {job.annualLeaveDays != null && (
            <KV label="Annual leave" value={`${job.annualLeaveDays} days / year`} />
          )}
        </dl>
        {(() => {
          const active = [
            job.fuelAllowance && 'Fuel allowance',
            job.flexibleHours && 'Flexible hours',
            job.workFromHome && 'Work from home',
            job.providentFund && 'Provident fund',
            job.transportAllowance && 'Transport allowance',
            job.eobi && 'EOBI',
            job.lifeInsurance && 'Life insurance',
          ].filter(Boolean) as string[];
          return active.length > 0 ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {active.map((perk) => (
                <span
                  key={perk}
                  className="bg-surface-muted border-border text-fg-subtle rounded-full border px-3 py-1 text-xs"
                >
                  {perk}
                </span>
              ))}
            </div>
          ) : null;
        })()}
      </div>

      {transitions.length > 0 && (
        <div className="border-border bg-surface rounded-xl border p-5">
          <h2 className="text-fg mb-3 font-medium">Actions</h2>
          <div className="flex flex-wrap gap-3">
            {transitions.map((t) => (
              <Button key={t} size="sm" onClick={() => handleTransition(t)} disabled={pending}>
                {TRANSITION_LABELS[t]}
              </Button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-danger text-sm">{error}</p>}

      <Modal
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete this draft job?"
      >
        <div className="grid gap-4">
          <p className="text-fg-muted text-sm">
            “{job.title}” will be permanently deleted. This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setShowDeleteConfirm(false)}>
              Cancel
            </Button>
            <Button disabled={pending} onClick={handleDelete} variant="danger">
              {pending ? 'Deleting…' : 'Delete job'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
