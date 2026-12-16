import { Bookmark } from 'lucide-react';
import type { JobSummary } from '../data';

interface JobsFeedProps {
  jobs: JobSummary[];
  selectedId: string;
  savedIds: string[];
  onSelect: (job: JobSummary) => void;
  onToggleSaved: (jobId: string) => void;
}

function salaryLabel(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'Salary not disclosed';
  const format = (amount: number) => `PKR ${amount.toLocaleString('en-PK')}`;
  if (min !== null && max !== null) return `${format(min)}–${format(max)} / month`;
  if (min !== null) return `From ${format(min)} / month`;
  return `Up to ${format(max!)} / month`;
}

export function JobsFeed({ jobs, selectedId, savedIds, onSelect, onToggleSaved }: JobsFeedProps) {
  return (
    <div className="flex w-full shrink-0 flex-col gap-4 lg:w-[536px]">
      {jobs.map((job) => {
        const isSelected = selectedId === job.id;
        return (
          <div
            key={job.id}
            className={`flex cursor-pointer items-start justify-between gap-4 rounded-[12px] bg-white p-4 transition-shadow ${
              isSelected ? 'ring-2 ring-black/80' : 'hover:shadow-md'
            }`}
          >
            <button
              type="button"
              className="flex min-w-0 flex-col text-left"
              onClick={() => onSelect(job)}
            >
              <h3 className="truncate text-[20px] leading-[28px] font-medium text-black">
                {job.title}
              </h3>
              <p className="truncate text-[14px] leading-[20px] font-normal text-black/60">
                {job.companyName} · {job.location}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex h-7 items-center rounded-full bg-[#F9F9F9] px-3 text-[13px] leading-[18px] font-medium text-black/60">
                  {salaryLabel(job.salaryMin, job.salaryMax)}
                </span>
                <span className="inline-flex h-7 items-center rounded-full bg-[#F9F9F9] px-3 text-[13px] leading-[18px] font-medium text-black/60">
                  {job.jobTypeLabel}
                </span>
                {job.status === 'PAUSED' && (
                  <span className="inline-flex h-7 items-center rounded-full bg-amber-50 px-3 text-[13px] font-medium text-amber-800">
                    Paused
                  </span>
                )}
              </div>
            </button>
            <button
              type="button"
              className="flex size-11 shrink-0 items-center justify-center rounded-[12px] text-black/50 transition-colors hover:bg-[#F9F9F9] hover:text-black"
              aria-label={savedIds.includes(job.id) ? 'Remove saved job' : 'Save job'}
              aria-pressed={savedIds.includes(job.id)}
              onClick={() => onToggleSaved(job.id)}
            >
              <Bookmark
                className="size-6"
                strokeWidth={1.6}
                fill={savedIds.includes(job.id) ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        );
      })}
      {jobs.length === 0 && (
        <div className="rounded-[12px] bg-white p-8 text-center text-[16px] text-black/60">
          No jobs match your search.
        </div>
      )}
    </div>
  );
}
