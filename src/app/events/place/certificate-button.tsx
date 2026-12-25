'use client';
import { useState } from 'react';
import { Button } from '@/ui/button';
import { Alert } from '@/ui/status';

/**
 * Sent by script, not as a plain form: this page hides its address from other sites, so a form would not say where it
 * comes from, and the server refuses that.
 */
export function CertificateButton({ token, number }: { token: string; number: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function open() {
    setPending(true);
    setFailed(false);
    try {
      const answer = await fetch('/api/guest-certificate', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      if (!answer.ok) throw new Error('refused');
      const address = URL.createObjectURL(await answer.blob());
      const link = document.createElement('a');
      link.href = address;
      link.download = `Certificate ${number}.pdf`;
      link.click();
      // Some browsers read the file a moment after the click.
      setTimeout(() => URL.revokeObjectURL(address), 60_000);
    } catch {
      setFailed(true);
    }
    setPending(false);
  }
  return (
    <div className="grid justify-items-start gap-3">
      <Button onClick={open} disabled={pending}>
        {pending ? 'Please wait…' : 'Download your certificate'}
      </Button>
      <div role="alert" className="empty:hidden">
        {failed && (
          <Alert tone="danger" title="The certificate did not open">
            Load the page again. If you have tried many times, wait an hour.
          </Alert>
        )}
      </div>
    </div>
  );
}
