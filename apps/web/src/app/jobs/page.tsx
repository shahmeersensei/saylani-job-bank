import { getServerAuthState } from '@/domains/auth';
import { getPublicSiteData } from '@/domains/public-site';
import JobsClient from './JobsClient';

export const dynamic = 'force-dynamic';

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string; city?: string; job?: string }>;
}) {
  const [publicData, authState, params] = await Promise.all([
    getPublicSiteData(),
    getServerAuthState(),
    searchParams,
  ]);
  const isApplicant =
    authState.status === 'active' &&
    authState.actor.roles.length === 1 &&
    authState.actor.roles[0] === 'APPLICANT';

  return (
    <JobsClient
      jobs={publicData.jobs}
      cities={publicData.cities.map((city) => city.label)}
      jobCount={publicData.jobCount}
      initialQuery={params.query ?? ''}
      initialCity={params.city ?? 'All cities'}
      initialJobId={params.job ?? ''}
      isApplicant={isApplicant}
    />
  );
}
