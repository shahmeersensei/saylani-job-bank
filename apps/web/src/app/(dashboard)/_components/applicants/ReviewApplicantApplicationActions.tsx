'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/atoms';
import { apiFetch, friendlyApiError } from '@/lib/api/client';

export function ReviewApplicantApplicationActions({ applicationId }: { applicationId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review(decision: 'SHORTLIST' | 'REJECT') {
    setPending(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/applications/${applicationId}/review`, {
        method: 'POST',
        body: { decision },
      });
      router.refresh();
    } catch (reason) {
      setError(friendlyApiError(reason));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {error && (
        <p role="alert" className="w-full text-right text-xs text-red-700">
          {error}
        </p>
      )}
      <Button
        size="sm"
        variant="secondary"
        disabled={pending}
        onClick={() => void review('REJECT')}
      >
        Not progressed
      </Button>
      <Button size="sm" disabled={pending} onClick={() => void review('SHORTLIST')}>
        {pending ? 'Saving…' : 'Shortlist'}
      </Button>
    </div>
  );
}
