'use client';
import Link from 'next/link';
import { useState } from 'react';
import { authClient } from '@/platform/auth/client';
import { buttonClass } from '@/ui/button';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../auth-form';
import { authMessage } from '../auth-messages';

export function NewPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);

  async function send(form: FormData) {
    const newPassword = String(form.get('new'));
    if (newPassword !== form.get('again')) return 'The two passwords are not the same.';
    const { error } = await authClient.resetPassword({ newPassword, token });
    if (error)
      return authMessage(error, 'This link has expired or was used already. Ask for a new one.');
    setDone(true);
  }

  if (done)
    return (
      <div role="status" className="grid justify-items-start gap-5">
        <Alert tone="success" title="Your password has been changed">
          You have been signed out everywhere else.
        </Alert>
        <Link href="/sign-in" className={buttonClass()}>
          Sign in
        </Link>
      </div>
    );
  return (
    <AuthForm submit="Save the password" onSend={send}>
      <Field
        label="New password"
        hint="At least 12 characters. A few unrelated words work well."
        name="new"
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={128}
        required
      />
      <Field
        label="New password again"
        name="again"
        type="password"
        autoComplete="new-password"
        required
      />
    </AuthForm>
  );
}
