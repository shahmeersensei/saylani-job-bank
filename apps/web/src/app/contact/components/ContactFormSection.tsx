'use client';

import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { PublicBranch } from '@/domains/public-site';

const SUPPORT_EMAIL = 'info@saylanijobbank.org';
const INFO = [
  { label: 'Opening Hours', value: 'Contact your branch for current opening hours.' },
  { label: 'Official Email', value: SUPPORT_EMAIL },
];

const FIELD =
  'h-[52px] w-full rounded-[12px] bg-[#F9F9F9] px-3 text-[18px] leading-[18px] text-black placeholder:text-black/50 focus:outline-none focus:ring-1 focus:ring-black/20';

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={id} className="text-[20px] leading-[20px] font-medium text-black">
        {label}
      </label>
      {children}
    </div>
  );
}

export function ContactFormSection({ branch }: { branch: PublicBranch | null }) {
  const [status, setStatus] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const subject = String(form.get('subject') ?? '').trim();
    const body = [
      `Name: ${String(form.get('name') ?? '').trim()}`,
      `Email: ${String(form.get('email') ?? '').trim()}`,
      `I am a: ${String(form.get('role') ?? '').trim()}`,
      '',
      String(form.get('message') ?? '').trim(),
    ].join('\n');
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setStatus('Your email app should open with this message. Review it and press Send there.');
  }

  return (
    <section id="message-form" className="w-full px-4 py-10 md:px-[60px]">
      <div className="mx-auto flex max-w-[1320px] flex-col items-start justify-center gap-10 lg:flex-row">
        <div className="flex w-full max-w-[680px] flex-col items-center gap-6 rounded-[34px] bg-white p-6 sm:p-10">
          <h2 className="text-center text-[30px] leading-[36px] font-normal text-black sm:text-[36px]">
            Send us a message
          </h2>
          <p className="max-w-[600px] text-sm text-black/60">
            This form opens your email app; it does not store or send a message on this website.
          </p>
          <form onSubmit={submit} className="flex w-full max-w-[600px] flex-col gap-6">
            <Field id="contact-name" label="Full Name">
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                placeholder="Enter your full name"
                className={FIELD}
              />
            </Field>
            <Field id="contact-email" label="Email address">
              <input
                id="contact-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="Enter your Email address"
                className={FIELD}
              />
            </Field>
            <Field id="contact-role" label="I am a">
              <select
                id="contact-role"
                name="role"
                required
                defaultValue=""
                className={`${FIELD} cursor-pointer appearance-none`}
              >
                <option value="" disabled>
                  Select the desired occupation
                </option>
                <option>Job Seeker</option>
                <option>Employer / Hiring Partner</option>
                <option>Saylani Vocational Alum</option>
              </select>
            </Field>
            <Field id="contact-subject" label="Subject">
              <input
                id="contact-subject"
                name="subject"
                type="text"
                required
                placeholder="Enter the subject"
                className={FIELD}
              />
            </Field>
            <Field id="contact-message" label="Your Message">
              <textarea
                id="contact-message"
                name="message"
                required
                placeholder="Please provide a detailed description of your message here..."
                className="h-[174px] w-full resize-none rounded-[14px] bg-[#F9F9F9] p-5 text-[18px] leading-[18px] text-black placeholder:text-black/50 focus:ring-1 focus:ring-black/20 focus:outline-none"
              />
            </Field>
            <button
              type="submit"
              className="flex h-[52px] w-full items-center justify-center gap-3.5 rounded-full bg-black text-[16px] leading-[24px] font-bold text-white transition-colors hover:bg-neutral-800"
            >
              Send Message
              <ArrowRight className="size-4" strokeWidth={2} />
            </button>
            {status && (
              <p role="status" className="text-sm text-black/70">
                {status}
              </p>
            )}
          </form>
        </div>

        <div className="flex w-full max-w-[600px] flex-col gap-5">
          <div className="flex flex-col items-center gap-10 rounded-[34px] bg-white p-6 sm:p-10">
            <div className="flex flex-col items-center gap-3 text-center">
              <h2 className="text-[30px] leading-[36px] font-normal text-black sm:text-[36px]">
                Saylani Job Bank Info
              </h2>
              <p className="max-w-[458px] text-[16px] leading-[19px] font-bold text-black">
                A trusted employment platform by Saylani Welfare Trust, helping people find better
                opportunities and building a stronger future.
              </p>
            </div>
            <div className="flex w-full flex-col gap-7">
              {INFO.map((item) => (
                <div key={item.label} className="flex flex-col items-center gap-1.5 text-center">
                  <p className="text-[20px] leading-[20px] font-medium text-black">{item.label}</p>
                  {item.label === 'Official Email' ? (
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="text-[16px] leading-[16px] font-normal text-black hover:underline"
                    >
                      {item.value}
                    </a>
                  ) : (
                    <p className="text-[16px] leading-[16px] font-normal text-black">
                      {item.value}
                    </p>
                  )}
                </div>
              ))}
              {branch && (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <p className="text-[20px] leading-[20px] font-medium text-black">
                    {branch.name} · {branch.city}
                  </p>
                  {branch.address && (
                    <p className="text-[16px] leading-[16px] text-black">{branch.address}</p>
                  )}
                  {branch.phone && (
                    <a
                      className="text-[16px] leading-[16px] text-black hover:underline"
                      href={`tel:${branch.phone.replace(/[^\d+]/g, '')}`}
                    >
                      {branch.phone}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="relative aspect-[600/375] w-full overflow-hidden rounded-[24px] bg-neutral-900">
            <Image
              src="/assets/Remove_newspaper_effect_20261014144747_1_66_9967.png"
              alt="Saylani Job Bank consultation desk"
              fill
              sizes="600px"
              className="object-cover object-center"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
