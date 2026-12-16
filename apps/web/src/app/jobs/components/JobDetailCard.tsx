'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Banknote, Bookmark, Briefcase, MapPin, Share2 } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { toast } from '@/components/molecules';
import { ApiClientError, apiFetch, friendlyApiError } from '@/lib/api/client';
import type { JobSummary } from '../data';

interface JobDetailCardProps {
  job: JobSummary;
  isApplicant: boolean;
  saved: boolean;
  onToggleSaved: () => void;
}

function salaryLabel(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'Salary not disclosed';
  const format = (amount: number) => `PKR ${amount.toLocaleString('en-PK')}`;
  if (min !== null && max !== null) return `${format(min)}–${format(max)} per month`;
  if (min !== null) return `From ${format(min)} per month`;
  return `Up to ${format(max!)} per month`;
}

export function JobDetailCard({ job, isApplicant, saved, onToggleSaved }: JobDetailCardProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function shareJob() {
    const url = `${window.location.origin}/jobs?job=${encodeURIComponent(job.id)}`;
    setMessage(null);
    if (navigator.share) {
      try {
        await navigator.share({ title: job.title, url });
        toast.success('Job shared.');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Job link copied.');
      toast.success('Job link copied.');
    } catch {
      setMessage(`Copy this job link to share: ${url}`);
      toast.info('Copy the job link to share it.');
    }
  }

  async function apply() {
    setPending(true);
    setMessage(null);
    try {
      await apiFetch('/api/v1/applications/apply', {
        method: 'POST',
        body: { jobId: job.id },
        idempotencyKey: crypto.randomUUID(),
      });
      setMessage('Application submitted. Track its progress in your applicant dashboard.');
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        error.status === 409 &&
        error.message.includes('Create your applicant profile')
      ) {
        setMessage(error.message);
      } else {
        setMessage(friendlyApiError(error));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={job.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.2 }}
        className="flex w-full flex-col gap-6 rounded-[12px] bg-white p-5 lg:max-w-[760px] lg:p-6"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-[32px] leading-[30px] font-normal text-black">{job.title}</h2>
            <p className="text-[16px] leading-[24px] font-normal text-black/60">
              {job.companyName} · {job.location}
            </p>
          </div>
          <div className="flex items-center gap-4">
            {isApplicant ? (
              <button
                type="button"
                disabled={pending || job.status !== 'OPEN'}
                onClick={() => void apply()}
                className="inline-flex h-[33px] items-center rounded-[8.7px] bg-black px-3 text-[14px] leading-[18px] font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {job.status === 'OPEN'
                  ? pending
                    ? 'Applying…'
                    : 'Apply now'
                  : 'Not accepting applications'}
              </button>
            ) : (
              <NextLink
                href={`/login?role=applicant&next=${encodeURIComponent(`/jobs?job=${job.id}`)}`}
                className="inline-flex h-[33px] items-center rounded-[8.7px] bg-black px-3 text-[14px] leading-[18px] font-medium text-white transition-colors hover:bg-neutral-800"
              >
                Sign in to apply
              </NextLink>
            )}
            <button
              type="button"
              aria-label={saved ? 'Remove saved job' : 'Save job'}
              aria-pressed={saved}
              onClick={onToggleSaved}
              className="flex size-8 items-center justify-center text-black/60 transition-colors hover:text-black"
            >
              <Bookmark
                className="size-5"
                strokeWidth={1.7}
                fill={saved ? 'currentColor' : 'none'}
              />
            </button>
            <button
              type="button"
              aria-label="Share job"
              onClick={() => void shareJob()}
              className="flex size-8 items-center justify-center text-black/60 transition-colors hover:text-black"
            >
              <Share2 className="size-5" strokeWidth={1.7} />
            </button>
          </div>
          {message && (
            <p role="status" className="text-sm text-black/70">
              {message}{' '}
              {message.startsWith('Create your applicant profile') && (
                <NextLink href="/applicant/profile" className="font-medium underline">
                  Go to profile
                </NextLink>
              )}
              {message.startsWith('Application submitted') && (
                <NextLink href="/applicant/progress" className="font-medium underline">
                  My Progress
                </NextLink>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="text-[20px] leading-[28px] font-medium text-[#0D0D0D]">Job details</h3>
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-[16px] leading-[24px] text-black/80">
              <Banknote className="size-[18px] shrink-0 text-[#8CC641]" strokeWidth={1.8} />
              <span>{salaryLabel(job.salaryMin, job.salaryMax)}</span>
            </p>
            <p className="flex items-center gap-2 text-[16px] leading-[24px] text-black/80">
              <Briefcase className="size-[18px] shrink-0 text-[#8CC641]" strokeWidth={1.8} />
              <span>
                {job.jobTypeLabel} · {job.categoryLabel}
              </span>
            </p>
            <p className="flex items-center gap-2 text-[16px] leading-[24px] text-black/80">
              <MapPin className="size-[18px] shrink-0 text-[#8CC641]" strokeWidth={1.8} />
              <span>{job.location}</span>
            </p>
            {job.status === 'PAUSED' && (
              <p className="text-sm font-medium text-amber-800">
                This verified employer has paused applications for this job.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <h3 className="text-[20px] leading-[30px] font-medium text-[#2D2D2D]">
            Full job description
          </h3>
          <p className="max-w-[568px] text-[16px] leading-[24px] font-normal text-[#595959]">
            {job.description}
          </p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
