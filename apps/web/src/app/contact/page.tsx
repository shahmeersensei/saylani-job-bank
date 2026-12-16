import type { Metadata } from 'next';
import { CTABanner } from '@/components/organisms/CTABanner';
import { Footer } from '@/components/organisms/Footer';
import { ContactFAQ } from './components/ContactFAQ';
import { ContactBranches } from './components/ContactBranches';
import { ContactFormSection } from './components/ContactFormSection';
import { ContactHero } from './components/ContactHero';
import { ContactSupportCards } from './components/ContactSupportCards';
import { listPublicBranches } from '@/domains/public-site';

export const metadata: Metadata = {
  title: 'Contact Us',
  description: 'Contact Saylani Job Bank support or find an active regional branch.',
};

export default async function ContactPage() {
  const branches = await listPublicBranches();
  return (
    <div className="min-h-screen w-full bg-[#F9F9F9] text-black">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-16 pt-10 lg:gap-[100px]">
        <ContactHero />
        <ContactFormSection branch={branches[0] ?? null} />
        <ContactSupportCards />
        <ContactBranches branches={branches} />
        <ContactFAQ />
        <CTABanner />
        <Footer />
      </div>
    </div>
  );
}
