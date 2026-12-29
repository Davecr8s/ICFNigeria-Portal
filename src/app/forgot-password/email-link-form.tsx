'use client';
import { useState } from 'react';
import { authClient } from '@/platform/auth/client';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../auth-form';
import { authMessage } from '../auth-messages';

/** Asks for a link by email. The answer is the same whether or not the address has an account. */
export function EmailLinkForm({
  kind,
  onInk = false,
}: {
  kind: 'password' | 'confirmation';
  onInk?: boolean;
}) {
  const [sent, setSent] = useState(false);

  async function send(form: FormData) {
    const email = String(form.get('email'));
    const { error } = await (kind === 'password'
      ? authClient.requestPasswordReset({ email, redirectTo: '/reset-password' })
      : authClient.sendVerificationEmail({ email }));
    if (error) return authMessage(error, 'Check the email address and try again.');
    setSent(true);
  }

  return (
    <>
      <div role="status" className="empty:sr-only">
        {sent && (
          <Alert tone="success" title="Check your email">
            If that address has an account, a link is on its way. It works for one hour.
          </Alert>
        )}
      </div>
      {!sent && (
        <AuthForm submit="Send the link" variant={onInk ? 'onInk' : undefined} onSend={send}>
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
            onInk={onInk}
            required
          />
        </AuthForm>
      )}
    </>
  );
}
