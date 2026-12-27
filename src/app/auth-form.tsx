'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, type ButtonVariant } from '@/ui/button';
import { Alert } from '@/ui/status';
import { unreachable } from './auth-messages';

/** A form that posts to the sign-in library. `onSend` returns a message when something is wrong. */
export function AuthForm({
  children,
  submit,
  onSend,
  leaving = false,
  variant,
}: {
  children: ReactNode;
  submit: string;
  onSend: (form: FormData) => Promise<string | undefined>;
  /** True while the next page loads, so that nobody sends the form a second time. */
  leaving?: boolean;
  variant?: ButtonVariant;
}) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    setError((await onSend(form).catch(() => unreachable)) ?? '');
    setPending(false);
  }

  return (
    // method="post" keeps passwords out of the address if scripts have not loaded yet.
    <form method="post" onSubmit={send} className="grid gap-5">
      {children}
      <div role="alert" className="empty:sr-only">
        {error && <Alert tone="danger" title={error} />}
      </div>
      <Button
        type="submit"
        variant={variant}
        busy={pending || leaving}
        className="justify-self-start"
      >
        {pending || leaving ? 'Please wait…' : submit}
      </Button>
    </form>
  );
}
