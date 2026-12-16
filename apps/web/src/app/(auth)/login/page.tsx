import { redirect } from 'next/navigation';
import { getServerAuthState } from '@/domains/auth';
import { homePathFor } from '@jobbank/shared';
import { AuthLayout } from '@/components/templates';
import { LoginForm } from './LoginForm';

export const metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; role?: string }>;
}) {
  const state = await getServerAuthState();
  if (state.status === 'active') redirect(homePathFor(state.actor.roles));
  if (state.status === 'blocked') redirect('/account-disabled');

  const { next, role } = await searchParams;
  const applicantSignup = role === 'applicant';
  return (
    <AuthLayout
      title={applicantSignup ? 'Job seeker sign in or register' : 'Welcome back'}
      subtitle={
        applicantSignup
          ? 'Verify your mobile number to sign in or create your applicant account.'
          : 'Select your role to sign in to Saylani Job Bank.'
      }
    >
      <LoginForm next={next ?? null} initialRole={applicantSignup ? 'applicant' : null} />
    </AuthLayout>
  );
}
