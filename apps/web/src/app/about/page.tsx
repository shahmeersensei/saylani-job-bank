import type { Metadata } from 'next';
import { CTABanner } from '@/components/organisms/CTABanner';
import { Footer } from '@/components/organisms/Footer';
import { Navbar } from '@/components/organisms/Navbar';
import { getPublicSiteData, listPublicBranches } from '@/domains/public-site';
import { StoriesSection } from '../_landing/components/StoriesSection';
import { AboutHero } from './components/AboutHero';
import { AboutMetrics } from './components/AboutMetrics';
import { AboutShowcase } from './components/AboutShowcase';
import { AboutStory } from './components/AboutStory';
import { AboutValues } from './components/AboutValues';

export const metadata: Metadata = {
  title: 'About Us',
  description:
    'Saylani Job Bank - Every skill deserves a job. A service of Saylani Welfare International Trust.',
};

export default async function AboutPage() {
  const [siteData, branches] = await Promise.all([getPublicSiteData(), listPublicBranches()]);

  return (
    <div className="min-h-screen bg-[#F9F9F9] text-[#000000]">
      <Navbar />
      <AboutHero />
      <AboutMetrics
        jobCount={siteData.jobCount}
        partnerCount={siteData.partnerCount}
        branchCount={branches.length}
      />
      <AboutStory />
      <AboutValues />
      <AboutShowcase partners={siteData.partners} />
      <StoriesSection />
      <CTABanner />
      <Footer />
    </div>
  );
}
