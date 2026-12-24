'use client';
import { AuthForm } from '../auth-form';

export function ConfirmForm({ token }: { token: string }) {
  async function send() {
    const response = await fetch('/api/email-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const body = (await response.json().catch(() => ({}))) as { next?: string; result?: string };
    if (response.ok && body.next) {
      window.location.assign(body.next);
      return;
    }
    return body.result === 'too_many'
      ? 'Too many attempts. Try again in an hour.'
      : 'This link does not work. It may have expired or been used already.';
  }
  return (
    <AuthForm submit="Use this address" onSend={send}>
      <p>
        From now on you sign in to the ICF Nigeria Portal with this address. You will be signed out
        everywhere.
      </p>
    </AuthForm>
  );
}
