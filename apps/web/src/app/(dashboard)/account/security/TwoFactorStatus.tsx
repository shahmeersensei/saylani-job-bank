'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Input } from '@/components/atoms';
import { FormField, toast } from '@/components/molecules';
import { apiFetch, friendlyApiError } from '@/lib/api/client';

export function TwoFactorStatus({ canDisable }: { canDisable: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="text-fg-muted grid gap-4 text-sm">
      <p>
        Each time you sign in with your password you will also enter a code from your authenticator
        app.
      </p>
      <p>
        {canDisable
          ? 'Lost your phone? Use one of your backup codes to sign in, then ask your branch admin to reset two-factor so you can set it up again.'
          : 'Lost your phone? Use one of your backup codes to sign in, then ask another Super Admin to reset two-factor so you can set it up again.'}
      </p>
      {canDisable ? (
        open ? (
          <form
            className="grid gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              setPending(true);
              setError(null);
              try {
                await apiFetch('/api/v1/account/2fa/disable', {
                  method: 'POST',
                  body: { password },
                });
                toast.success('Two-factor authentication is off');
                router.refresh();
              } catch (err) {
                setError(friendlyApiError(err));
                setPending(false);
              }
            }}
          >
            <FormField label="Confirm your password" required error={error ?? undefined}>
              <Input
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                endAdornment={
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw((v) => !v)}
                    className="text-fg-muted"
                  >
                    {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                }
              />
            </FormField>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={pending} disabled={!password}>
                Turn off two-factor
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="secondary" className="justify-self-start" onClick={() => setOpen(true)}>
            Turn off
          </Button>
        )
      ) : (
        <p className="text-fg font-medium">Required for your role — it cannot be turned off.</p>
      )}
    </div>
  );
}
