'use client';
import { useState } from 'react';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../../auth-form';
import { sendAboutEvent } from '../send';

export function GuestForm({ eventId }: { eventId: string }) {
  const [sent, setSent] = useState(false);

  async function send(form: FormData) {
    const problem = await sendAboutEvent({
      action: 'ask',
      event: eventId,
      name: form.get('name'),
      email: form.get('email'),
    });
    if (problem) return problem;
    setSent(true);
  }

  return (
    <>
      <div role="status" className="empty:sr-only">
        {sent && (
          <Alert tone="success" title="Check your email">
            Use the link we sent within 24 hours. You do not have a place until then. Look in your
            spam folder too.
          </Alert>
        )}
      </div>
      {!sent && (
        <AuthForm submit="Ask for a place" onSend={send}>
          <Field
            label="Your name"
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={120}
            required
          />
          <Field
            label="Email"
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
