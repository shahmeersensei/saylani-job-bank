'use client';

import { Briefcase } from 'lucide-react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import type { JobSummary } from '@/app/jobs/data';

function formatSalary(job: JobSummary) {
  const { salaryMin, salaryMax } = job;
  if (salaryMin === null && salaryMax === null) return 'Salary not disclosed';
  if (salaryMin !== null && salaryMax !== null) {
    return `PKR ${salaryMin.toLocaleString('en-PK')}–${salaryMax.toLocaleString('en-PK')}`;
  }
  if (salaryMin !== null) return `From PKR ${salaryMin.toLocaleString('en-PK')}`;
  if (salaryMax !== null) return `Up to PKR ${salaryMax.toLocaleString('en-PK')}`;
  return 'Salary not disclosed';
}

function JobCard({
  job,
  delay,
  floatOffset,
  className,
}: {
  job: JobSummary;
  delay: number;
  floatOffset: number;
  className: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{
        opacity: 1,
        y: [0, floatOffset, 0],
      }}
      transition={{
        opacity: { duration: 0.6, delay },
        y: { duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay },
      }}
      whileHover={{ scale: 1.06, transition: { duration: 0.2 } }}
      className={`flex h-[95px] w-[203px] items-center gap-4 rounded-[12px] bg-white p-3 shadow-[0_12px_30px_rgba(0,0,0,0.12)] backdrop-blur-xs transition-shadow duration-200 hover:shadow-[0_16px_36px_rgba(0,0,0,0.18)] ${className}`}
    >
      <div className="flex size-[46px] shrink-0 items-center justify-center rounded-[8px] bg-[#F7F8F6] p-2 text-[#54614F]">
        <Briefcase className="size-6" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="truncate text-[15px] leading-[20px] font-semibold text-black">{job.title}</p>
        <p className="truncate text-[12px] leading-[16px] font-normal text-black/60">
          {job.companyName}
        </p>
        <p className="mt-1 truncate text-[15px] leading-[20px] font-semibold text-[#10261A]">
          {formatSalary(job)}
        </p>
      </div>
    </motion.div>
  );
}

export function HeroGraphicCard({ jobs }: { jobs: JobSummary[] }) {
  return (
    <div className="relative mx-auto w-full max-w-[534px]">
      <div className="pointer-events-none absolute -top-10 -right-10 -z-10 size-80 rounded-full bg-[#8CC641]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-10 -left-10 -z-10 size-80 rounded-full bg-[#B1DF76]/20 blur-3xl" />

      <motion.div
        whileHover={{ scale: 1.01 }}
        transition={{ duration: 0.4 }}
        className="relative aspect-[534/517] w-full overflow-hidden rounded-[28px] border border-black/10 bg-gradient-to-br from-[#8CC641] to-[#B1DF76] shadow-[0_20px_50px_rgba(140,198,65,0.2)]"
      >
        <Image
          src="/assets/image_32_107_2766.png"
          alt="Skilled candidate"
          width={540}
          height={675}
          priority
          className="absolute bottom-0 left-4 h-auto w-[501px] max-w-none transition-transform duration-500 hover:scale-[1.02]"
          style={{ height: 'auto' }}
        />

        {jobs[0] && (
          <JobCard
            job={jobs[0]}
            delay={0.2}
            floatOffset={-8}
            className="absolute top-[172px] left-[315px] hidden lg:flex"
          />
        )}

        <div className="absolute bottom-[18px] left-[238px] flex h-3 w-[58px] items-center gap-1 rounded-full bg-[#8CC641] px-0.5 shadow-xs">
          <span className="h-2 flex-1 rounded-full bg-white" />
          <span className="h-2 flex-1 rounded-full bg-white/30" />
          <span className="h-2 flex-1 rounded-full bg-white/30" />
        </div>
      </motion.div>

      {jobs[1] && (
        <JobCard
          job={jobs[1]}
          delay={0.4}
          floatOffset={8}
          className="absolute top-[356px] left-[-107px] hidden lg:flex"
        />
      )}
    </div>
  );
}
