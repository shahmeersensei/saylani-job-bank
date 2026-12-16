'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TwoFactorSetup } from '@/app/(dashboard)/account/security/TwoFactorSetup';
import { Button } from '@/components/atoms';
import { ErrorBanner } from '@/components/molecules';
import { ApiClientError, apiFetch } from '@/lib/api/client';
import { PasswordFields, passwordReady } from '../_PasswordFields';

export function AcceptInviteForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Set when activation ends in 2FA enrolment (Staff must enrol before use). */
  const [setupToken, setSetupToken] = useState<string | null>(null);
  const [activatedWithoutSignIn, setActivatedWithoutSignIn] = useState(false);

  /** The server's message for the password field, if it reported one. */
  const passwordError = error instanceof ApiClientError ? error.issueFor('password') : undefined;

  if (setupToken) {
    return (
      <div className="grid gap-4">
        <p className="text-fg-muted text-sm">
          Your account is activated. Your role requires two-factor authentication — set up your
          authenticator app now to finish signing in. This setup link expires in 15 minutes.
        </p>
        <TwoFactorSetup required setupToken={setupToken} />
      </div>
    );
  }

  if (activatedWithoutSignIn) {
    return (
      <p role="status" className="text-fg-muted text-sm">
        Your account is activated. This browser remains signed in to its existing account. Use a
        separate browser profile, or sign out first, before signing in as the invited user. Staff
        accounts will set up two-factor authentication when they sign in.
      </p>
    );
  }

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setTouched(true);
        if (!passwordReady(password, confirm)) return;
        setPending(true);
        setError(null);
        try {
          const { data } = await apiFetch<{
            kind: string;
            homePath?: string;
            setupToken?: string;
          }>('/api/v1/auth/invitations/accept', {
            method: 'POST',
            body: { token, password },
          });
          // Staff must enrol an authenticator before using the system, so a
          // brand-new invite usually lands here instead of signed_in.
          if (data.kind === 'two_factor_setup_required' && data.setupToken) {
            setSetupToken(data.setupToken);
            return;
          }
          if (data.kind === 'activated_without_sign_in') {
            setActivatedWithoutSignIn(true);
            return;
          }
          router.replace(data.kind === 'signed_in' && data.homePath ? data.homePath : '/login');
          router.refresh();
        } catch (err) {
          setError(err);
          setPending(false);
        }
      }}
    >
      <p className="text-fg-muted text-sm">
        If this browser is already signed in, accepting the invitation will keep that session
        unchanged. Sign in to the invited account in a separate browser profile or after signing
        out.
      </p>
      <PasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPassword}
        onConfirm={setConfirm}
        showErrors={touched}
        serverError={passwordError}
      />
      <ErrorBanner error={error ?? undefined} operation="Activate account" />
      <Button type="submit" fullWidth loading={pending}>
        Activate my account
      </Button>
    </form>
  );
}
