'use client';
import { useActionState, useEffect } from 'react';
import { Button } from '@/ui/button';
import { Alert } from '@/ui/status';
import { downloadAction } from './actions';

/** Asks for a short-lived link, then downloads. `name` tells screen reader users which file it is. */
export function DownloadButton({ fileId, name }: { fileId: string; name: string }) {
  const [state, send, pending] = useActionState(downloadAction, {});
  useEffect(() => {
    if (state.href) window.location.assign(state.href);
  }, [state]);
  return (
    <form action={send} className="grid justify-items-start gap-2">
      <input type="hidden" name="file" value={fileId} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? 'Please wait…' : 'Download'}
        <span className="sr-only"> {name}</span>
      </Button>
      <div role="alert" className="empty:hidden">
        {state.error && <Alert tone="danger" title={state.error} />}
      </div>
    </form>
  );
}
