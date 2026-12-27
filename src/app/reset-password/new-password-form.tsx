'use client';
import Link from 'next/link';
import { useState } from 'react';
import { authClient } from '@/platform/auth/client';
import { buttonClass } from '@/ui/button';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../auth-form';
import { authMessage } from '../auth-messages';

const endings = {
  join: ['Your account is ready', 'Sign in to start your application.'],
  activate: ['Your account is ready', 'Sign in to confirm your member record.'],
  reset: ['Your password has been changed', 'You have been signed out everywhere else.'],
} as const;

export function NewPasswordForm({
  token,
  purpose,
  again,
}: {
  token: string;
  /** Why this is a first password. It changes only the words. */
  purpose?: 'join' | 'activate';
  /** Where a person gets a new link. */
  again: string;
}) {
  const [done, setDone] = useState(false);
  const [refused, setRefused] = useState(false);
  const [title, words] = endings[purpose ?? 'reset'];

  async function send(form: FormData) {
    const newPassword = String(form.get('new'));
    if (newPassword !== form.get('again')) return 'The two passwords are not the same.';
    const { error } = await authClient.resetPassword({ newPassword, token });
    if (error) {
      setRefused(true);
      return authMessage(error, 'This link has expired or was used already. Ask for a new one.');
    }
    setDone(true);
  }

  if (done)
    return (
      <div role="status" className="grid justify-items-start gap-5">
        <Alert tone="success" title={title}>
          {words}
        </Alert>
        <Link href="/sign-in" className={buttonClass()}>
          Sign in
        </Link>
      </div>
    );
  return (
    <>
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
      {refused && (
        <p>
          <Link href={again} className="text-indigo inline-block py-2 underline">
            Get a new link
          </Link>
        </p>
      )}
    </>
  );
}
