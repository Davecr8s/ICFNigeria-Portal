'use client';
import { useState } from 'react';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../auth-form';

const problems: Record<string, string> = {
  invalid_name: 'Enter your full name.',
  invalid_email: 'Check the email address. Use plain letters, without accents, before the @.',
  invalid_id: 'An ID has 40 characters or fewer. Leave it empty if you are not sure.',
  closed: 'Accounts for existing members are not open at the moment.',
  too_many: 'Too many requests. Try again in an hour.',
};

export function ActivateForm() {
  const [sent, setSent] = useState(false);

  async function send(form: FormData) {
    const response = await fetch('/api/activate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    if (response.ok) return void setSent(true);
    const { result } = (await response.json().catch(() => ({}))) as { result?: string };
    return problems[result ?? ''] ?? 'This is unavailable right now. Try again shortly.';
  }

  return (
    <>
      <div role="status" className="empty:sr-only">
        {sent && (
          <Alert tone="success" title="Check your email">
            We have sent a message to that address. It can take a few minutes. Look in your spam
            folder too.
          </Alert>
        )}
      </div>
      {!sent && (
        <AuthForm submit="Send my request" variant="onInk" onSend={send}>
          <Field label="Full name" name="name" autoComplete="name" maxLength={120} onInk required />
          <Field
            label="Email address"
            hint="Use the address that ICF Nigeria knows, if you still have it."
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            onInk
            required
          />
          <Field
            label="Chapter ID (optional)"
            hint="Your ICF Nigeria member number, if you know it."
            name="chapterId"
            autoComplete="off"
            maxLength={40}
            onInk
          />
          <Field
            label="ICF Global ID (optional)"
            name="globalId"
            autoComplete="off"
            maxLength={40}
            onInk
          />
        </AuthForm>
      )}
    </>
  );
}
