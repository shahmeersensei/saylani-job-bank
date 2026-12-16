'use client';

import { motion } from 'framer-motion';
import { Briefcase, Building2, ClipboardCheck } from 'lucide-react';

const SERVICES = [
  {
    title: 'Browse job openings',
    desc: 'Explore current listings from verified employers and filter by location and category.',
    icon: Briefcase,
    color: 'text-[#8CC641]',
  },
  {
    title: 'Verified employers',
    desc: 'Review opportunities posted by employers whose accounts have been verified.',
    icon: Building2,
    color: 'text-blue-500',
  },
  {
    title: 'Application progress',
    desc: 'Applicants can track the status of applications from their account.',
    icon: ClipboardCheck,
    color: 'text-amber-500',
  },
];

export function AboutValues() {
  return (
    <section className="overflow-hidden bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-2xl text-center"
        >
          <h2 className="text-3xl font-semibold text-black sm:text-[32px]">
            What the Job Bank does
          </h2>
          <p className="mt-3 text-base font-medium text-black/80">
            Tools to help job seekers and employers use the platform.
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map((s, idx) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.1 }}
                className="rounded-2xl border border-gray-100 bg-[#F9F9F9] p-6 shadow-xs"
              >
                <div className="flex size-11 items-center justify-center rounded-xl bg-white shadow-xs">
                  <Icon className={`size-5 ${s.color}`} />
                </div>
                <h3 className="mt-5 text-[21px] font-semibold text-black">{s.title}</h3>
                <p className="mt-2 text-base leading-relaxed font-normal text-black/75">{s.desc}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
