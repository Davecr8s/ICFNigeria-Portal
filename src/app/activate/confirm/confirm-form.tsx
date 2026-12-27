'use client';
import { useState } from 'react';
import { AuthForm } from '@/app/auth-form';
import { Alert } from '@/ui/status';

export function ConfirmForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);

  async function send() {
    const response = await fetch('/api/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    if (response.ok) return void setDone(true);
    const { result } = (await response.json().catch(() => ({}))) as { result?: string };
    return result === 'too_many'
      ? 'Too many attempts. Try again in an hour.'
      : 'This link does not work. It may have expired. Send a new request.';
  }

  return (
    <>
      <div role="status" className="empty:sr-only">
        {done && (
          <Alert tone="success" title="Membership has your request">
            They check it by hand and email you when they have looked at it.
          </Alert>
        )}
      </div>
      {!done && (
        <AuthForm submit="Confirm the request" onSend={send}>
          <p>
            This confirms that the address is yours and sends your request to ICF Nigeria
            Membership.
          </p>
        </AuthForm>
      )}
    </>
  );
}
