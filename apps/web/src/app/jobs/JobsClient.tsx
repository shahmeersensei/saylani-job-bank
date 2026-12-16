'use client';

import { useEffect, useMemo, useState } from 'react';
import { CTABanner } from '@/components/organisms/CTABanner';
import { Footer } from '@/components/organisms/Footer';
import { Navbar } from '@/components/organisms/Navbar';
import { JobDetailCard } from './components/JobDetailCard';
import { JobsFeed } from './components/JobsFeed';
import { JobsHeader } from './components/JobsHeader';
import type { JobSummary } from './data';

export default function JobsClient({
  jobs,
  cities,
  jobCount,
  initialQuery,
  initialCity,
  initialJobId,
  isApplicant,
}: {
  jobs: JobSummary[];
  cities: string[];
  jobCount: number;
  initialQuery: string;
  initialCity: string;
  initialJobId: string;
  isApplicant: boolean;
}) {
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [selectedCity, setSelectedCity] = useState(
    initialCity === 'All cities' || cities.includes(initialCity) ? initialCity : 'All cities',
  );
  const [selectedJobId, setSelectedJobId] = useState(initialJobId || jobs[0]?.id || '');
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('saylani-job-bank:saved-jobs');
      if (!raw) return;
      const stored: unknown = JSON.parse(raw);
      if (Array.isArray(stored) && stored.every((item) => typeof item === 'string')) {
        setSavedIds(stored);
      } else {
        setStorageError(
          'Saved jobs could not be read from this browser. Clear the saved-jobs entry and try again.',
        );
      }
    } catch {
      setStorageError(
        'Saved jobs are unavailable because this browser could not read local storage.',
      );
    }
  }, []);

  const filteredJobs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      const searchableText = [
        job.title,
        job.description,
        job.companyName,
        job.location,
        job.categoryLabel,
        job.jobTypeLabel,
      ]
        .join(' ')
        .toLowerCase();
      return (
        (!query || searchableText.includes(query)) &&
        (selectedCity === 'All cities' || job.location === selectedCity)
      );
    });
  }, [jobs, searchQuery, selectedCity]);

  const displayedJob =
    filteredJobs.find((job) => job.id === selectedJobId) ?? filteredJobs[0] ?? null;

  function toggleSaved(jobId: string) {
    try {
      const raw = window.localStorage.getItem('saylani-job-bank:saved-jobs');
      const stored: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(stored) || !stored.every((item) => typeof item === 'string')) {
        setStorageError(
          'Saved jobs could not be read from this browser. Clear the saved-jobs entry and try again.',
        );
        return;
      }
      const next = stored.includes(jobId)
        ? stored.filter((id) => id !== jobId)
        : [...stored, jobId];
      window.localStorage.setItem('saylani-job-bank:saved-jobs', JSON.stringify(next));
      setSavedIds(next);
      setStorageError(null);
    } catch {
      setStorageError('This browser does not allow local storage, so this job could not be saved.');
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#F9F9F9] text-black">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-10 pt-10">
        <Navbar />
        <JobsHeader
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedCity={selectedCity}
          setSelectedCity={setSelectedCity}
          cities={cities}
        />
        <main className="px-4 md:px-[60px]">
          <div className="mx-auto mb-4 max-w-[1320px] text-sm text-black/60">
            {jobCount} public {jobCount === 1 ? 'opening' : 'openings'} from verified employers
          </div>
          {storageError && (
            <p role="status" className="mx-auto mb-4 max-w-[1320px] text-sm text-red-700">
              {storageError}
            </p>
          )}
          <div className="mx-auto flex max-w-[1320px] flex-col gap-6 lg:flex-row lg:items-start">
            <JobsFeed
              jobs={filteredJobs}
              selectedId={displayedJob?.id ?? ''}
              savedIds={savedIds}
              onSelect={(job) => setSelectedJobId(job.id)}
              onToggleSaved={toggleSaved}
            />
            {displayedJob && (
              <div className="w-full lg:sticky lg:top-6">
                <JobDetailCard
                  job={displayedJob}
                  isApplicant={isApplicant}
                  saved={savedIds.includes(displayedJob.id)}
                  onToggleSaved={() => toggleSaved(displayedJob.id)}
                />
              </div>
            )}
          </div>
        </main>
        <CTABanner />
        <Footer />
      </div>
    </div>
  );
}
