'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authClient } from '@/platform/auth/client';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError('');
    try {
      const result = await authClient.signIn.email({
        email: String(form.get('email')),
        password: String(form.get('password')),
      });
      if (!result.error) {
        router.replace('/go');
        router.refresh();
        return;
      }
      const { status } = result.error;
      if (status === 429) setError('Too many attempts. Wait a minute, then try again.');
      else if (status >= 500) setError('Sign-in is unavailable right now. Try again shortly.');
      else setError('That email and password do not match an active account.');
    } catch {
      setError('Could not reach the portal. Check your connection and try again.');
    }
    setPending(false);
  }

  return (
    // method="post" keeps the password out of the URL if scripts have not loaded yet.
    <form method="post" onSubmit={submit} className="grid gap-5">
      <Field label="Email" name="email" type="email" autoComplete="username" required />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <div role="alert" className="empty:hidden">
        {error && <Alert tone="danger" title={error} />}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}
