'use client';

import { AlertDialog } from 'radix-ui';
import { motion } from 'framer-motion';
import NextLink from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/atoms/Button';
import { BrandMark } from '@/components/brands/BrandMark';

const STEPS = [
  {
    num: '1',
    title: 'Verify your mobile number',
    desc: 'Create an applicant account with a one-time code sent to your phone.',
  },
  {
    num: '2',
    title: 'Complete your profile',
    desc: 'Add your personal details and choose your home location and branch.',
  },
  {
    num: '3',
    title: 'Add skills and credentials',
    desc: 'Share your work history, education, skills, and supporting documents.',
  },
  {
    num: '4',
    title: 'Apply and track progress',
    desc: 'Apply to open jobs and follow Job Bank staff review in your dashboard.',
  },
];

export function ProcessSection() {
  // Self-registration is not built yet: the signup button opens a notice
  // instead of sending new applicants to the OTP sign-in. Existing job
  // seekers can still reach sign-in from inside the notice.
  const [signupNoticeOpen, setSignupNoticeOpen] = useState(false);
  return (
    <section className="w-full px-4 md:px-[60px]">
      <div className="mx-auto flex max-w-[1240px] flex-col items-center gap-10 py-6 sm:py-10">
        {/* Section Header */}
        <div className="flex max-w-[700px] flex-col items-center gap-2.5 text-center">
          <span className="text-[15px] leading-none font-medium text-[#8CC641]">Process</span>
          <h2 className="font-['Serotiva',sans-serif] text-[26px] leading-[1.3] font-semibold text-black sm:text-[32px] sm:leading-[1.25]">
            How the Job Bank takes you from
            <br className="hidden sm:inline" /> registration to application review
          </h2>
          <p className="max-w-[620px] text-[14px] leading-relaxed font-normal text-[#787878] sm:text-[15px]">
            Create an applicant profile, apply to open jobs, and follow staff review in your
            dashboard. There is no fee to register or apply.
          </p>
        </div>

        {/* 2-Column Split */}
        <div className="grid w-full grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left Column: 4 Step Cards */}
          <div className="flex flex-col gap-3.5 lg:col-span-6">
            {STEPS.map((s, idx) => (
              <motion.div
                key={s.num}
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                whileHover={{ x: 4 }}
                className="group flex items-center gap-4 rounded-[16px] bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.02)] transition-all duration-200 hover:shadow-[0_4px_20px_rgba(0,0,0,0.05)] sm:p-5"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#555555] text-[14px] font-semibold text-white transition-colors duration-200 group-hover:bg-black sm:size-10">
                  {s.num}
                </div>
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-['Serotiva',sans-serif] text-[16px] font-semibold text-black sm:text-[18px]">
                    {s.title}
                  </h3>
                  <p className="text-[13px] leading-snug font-normal text-[#787878] sm:text-[14px]">
                    {s.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Right Column: Applicant signup entry point */}
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="flex flex-col rounded-[24px] bg-white p-6 shadow-[0_4px_25px_rgba(0,0,0,0.03)] sm:p-9 lg:col-span-6"
          >
            <div className="mb-6 flex justify-center">
              <BrandMark className="h-8 sm:h-9" />
            </div>

            <div className="flex flex-col gap-4 text-center">
              <h3 className="text-lg font-semibold text-black">Create a job-seeker account</h3>
              <p className="text-sm leading-relaxed text-[#71717A]">
                Self-registration is under development. Our staff can create your applicant account
                at a Saylani branch — employer signup remains separate.
              </p>
              <AlertDialog.Root open={signupNoticeOpen} onOpenChange={setSignupNoticeOpen}>
                <AlertDialog.Trigger asChild>
                  <button
                    type="button"
                    className="mt-2 flex h-[50px] w-full items-center justify-center rounded-full bg-black text-[15px] font-medium text-white transition-colors hover:bg-neutral-800"
                  >
                    Sign in or register
                  </button>
                </AlertDialog.Trigger>
                <AlertDialog.Portal>
                  <AlertDialog.Overlay className="bg-overlay fixed inset-0 z-60" />
                  <AlertDialog.Content className="border-border bg-surface shadow-popover fixed top-1/2 left-1/2 z-60 grid max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-1/2 gap-4 overflow-y-auto rounded-xl border p-5">
                    <div className="grid gap-1.5">
                      <AlertDialog.Title className="text-fg text-lg font-semibold">
                        Self-registration is under development
                      </AlertDialog.Title>
                      <AlertDialog.Description className="text-fg-muted text-sm">
                        Online job-seeker registration isn&apos;t available yet. To create your
                        applicant account, please visit your nearest Saylani branch — our staff will
                        register you there. If you already have an account, you can sign in.
                      </AlertDialog.Description>
                    </div>
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                      <AlertDialog.Cancel asChild>
                        <Button variant="secondary">Close</Button>
                      </AlertDialog.Cancel>
                      <Button variant="primary" asChild>
                        <NextLink href="/login?role=applicant">Sign in</NextLink>
                      </Button>
                    </div>
                  </AlertDialog.Content>
                </AlertDialog.Portal>
              </AlertDialog.Root>
              <NextLink href="/jobs" className="text-sm font-medium underline underline-offset-4">
                Browse public jobs
              </NextLink>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
