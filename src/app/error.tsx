'use client';
import { Button } from '@/ui/button';
import { Message, Shell } from '@/ui/shell';

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  return (
    <Shell>
      <Message title="Something went wrong">
        <p>The page could not be loaded. Try again in a moment.</p>
        {error.digest && <p className="text-muted">Reference: {error.digest}</p>}
        <Button onClick={() => window.location.reload()}>Try again</Button>
      </Message>
    </Shell>
  );
}
