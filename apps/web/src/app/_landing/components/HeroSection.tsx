'use client';

import { motion } from 'framer-motion';
import { HeroSearch } from '@/components/molecules/HeroSearch';
import { HeroGraphicCard } from './HeroGraphicCard';
import type { JobSummary } from '@/app/jobs/data';

export function HeroSection({
  partners,
  partnerCount,
  jobs,
  cities,
}: {
  partners: string[];
  partnerCount: number;
  jobs: JobSummary[];
  cities: string[];
}) {
  return (
    <section className="w-full px-4 md:px-[60px]">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-8">
        <div className="flex flex-col items-center gap-10 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex w-full max-w-[754px] flex-col gap-11"
          >
            <div className="flex flex-col gap-6">
              <h1 className="max-w-[738px] text-[36px] leading-[1.18] font-semibold text-black sm:text-[44px] lg:text-[54px] lg:leading-[76px]">
                Connecting skilled people with the jobs that need them.
              </h1>
              <p className="max-w-[597px] text-[16px] leading-[22px] font-medium text-black/60">
                Register, get your skills assessed, and be matched with employers who are hiring.
                Always free for job seekers and employers.
              </p>
            </div>
            <HeroSearch cities={cities} />
          </motion.div>

          <div className="w-full max-w-[534px] shrink-0">
            <HeroGraphicCard jobs={jobs.slice(0, 2)} />
          </div>
        </div>

        <div className="flex flex-col gap-6 border-t border-black/5 pt-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[24px] leading-[34px] font-normal text-black">Our partners</p>
            <p className="text-[18px] leading-[25px] font-normal text-black/60">
              {partnerCount} verified {partnerCount === 1 ? 'employer' : 'employers'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:gap-4">
            {partners.length > 0 ? (
              partners.map((name) => (
                <motion.span
                  key={name}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-black/70"
                >
                  {name}
                </motion.span>
              ))
            ) : (
              <p className="text-sm text-black/60">No verified employers are published yet.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
