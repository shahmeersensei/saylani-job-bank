'use client';

import { TriangleAlert } from 'lucide-react';
import NextLink from 'next/link';
import { Button } from '@/components/atoms';
import { EmptyState } from '@/components/molecules';

/**
 * Public pages had no error boundary, so any server error rendered the
 * default black "Internal Server Error" screen (QA 1.1, 2026-11-30).
 * This boundary covers the whole public site with a friendly retry.
 */
export default function PublicError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const reference = error.digest
    ? `This page couldn't be loaded. Quote reference ${error.digest} if you report it. Try again, or go back to the home page.`
    : "This page couldn't be loaded. Try again, or go back to the home page.";
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <EmptyState
        icon={TriangleAlert}
        title="Something went wrong"
        description={reference}
        action={
          <div className="flex gap-2">
            <Button onClick={() => reset()}>Try again</Button>
            <Button asChild variant="outline">
              <NextLink href="/">Go to the home page</NextLink>
            </Button>
          </div>
        }
      />
    </main>
  );
}
