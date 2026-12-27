'use client';
import { useState } from 'react';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../auth-form';

const problems: Record<string, string> = {
  invalid_name: 'Enter your full name.',
  invalid_email: 'Check the email address. Use plain letters, without accents, before the @.',
  closed: 'Applications are not open here at the moment.',
  too_many: 'Too many requests. Try again in an hour.',
};

export function JoinForm() {
  const [sent, setSent] = useState(false);

  async function send(form: FormData) {
    const response = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: form.get('name'), email: form.get('email') }),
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
            We have sent you a link to continue. It can take a few minutes. Look in your spam folder
            too.
          </Alert>
        )}
      </div>
      {!sent && (
        <AuthForm submit="Send me a link" onSend={send}>
          <Field label="Full name" name="name" autoComplete="name" maxLength={120} required />
          <Field
            label="Email address"
            hint="We send a link to this address to check that it is yours."
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </AuthForm>
      )}
    </>
  );
}
