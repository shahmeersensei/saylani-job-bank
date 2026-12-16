'use client';

import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/atoms';
import { toast } from '@/components/molecules';

/** Copy the public job link or open the native share sheet, with visible feedback. */
export function ShareJobButton({ jobId, jobTitle }: { jobId: string; jobTitle: string }) {
  const [copied, setCopied] = useState(false);

  async function shareJob() {
    const url = `${window.location.origin}/jobs?job=${encodeURIComponent(jobId)}`;
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title: jobTitle, url });
        toast.success('Job shared.');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Job link copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info(`Copy this job link to share: ${url}`);
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      leftIcon={<Share2 className="size-4" />}
      onClick={() => void shareJob()}
    >
      {copied ? 'Link copied' : 'Share job'}
    </Button>
  );
}
