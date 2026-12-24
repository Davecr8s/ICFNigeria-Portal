'use client';
import { Button } from '@/ui/button';
import { PageState } from '@/ui/page-state';

/** Keeps the menu in place, and never looks like an empty list. */
export default function PortalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <PageState
      kind="error"
      title="This page could not be loaded"
      action={<Button onClick={() => retry()}>Try again</Button>}
    >
      Nothing was changed.{error.digest && ` Reference: ${error.digest}`}
    </PageState>
  );
}
