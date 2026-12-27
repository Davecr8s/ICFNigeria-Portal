'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { authClient } from '@/platform/auth/client';
import { Button } from '@/ui/button';
import { Field } from '@/ui/field';
import { AuthForm } from '../auth-form';
import { authMessage } from '../auth-messages';

export function SignInForm() {
  const router = useRouter();
  const [step, setStep] = useState<'password' | 'code' | 'backup'>('password');

  const [leaving, leave] = useTransition();
  function finish() {
    leave(() => {
      router.replace('/go');
      router.refresh();
    });
  }

  async function sendPassword(form: FormData) {
    const { data, error } = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
    });
    if (error)
      return error.code === 'EMAIL_NOT_VERIFIED'
        ? 'Confirm your email address first. We have sent you a new link.'
        : authMessage(error, 'That email and password do not match an active account.');
    if ('twoFactorRedirect' in data) setStep('code');
    else finish();
  }

  async function sendCode(form: FormData) {
    const code = String(form.get('code')).replaceAll(' ', '');
    const { error } = await (step === 'code'
      ? authClient.twoFactor.verifyTotp({ code })
      : authClient.twoFactor.verifyBackupCode({ code }));
    if (error) return authMessage(error, 'That code is not right. Check it and try again.');
    finish();
  }

  if (step === 'password')
    return (
      <>
        <AuthForm key="password" submit="Sign in" onSend={sendPassword} leaving={leaving}>
          <Field label="Email address" name="email" type="email" autoComplete="username" required />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </AuthForm>
        <p>
          <Link href="/forgot-password" className="text-indigo inline-block py-2 underline">
            Forgotten your password?
          </Link>
        </p>
      </>
    );

  return (
    <>
      <AuthForm key={step} submit="Continue" onSend={sendCode} leaving={leaving}>
        {step === 'code' ? (
          <Field
            label="Code from your authenticator app"
            hint="Six digits. It changes every 30 seconds."
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
          />
        ) : (
          <Field
            label="Backup code"
            hint="Each backup code works once."
            name="code"
            autoComplete="off"
            autoFocus
            required
          />
        )}
      </AuthForm>
      <div className="flex flex-wrap gap-x-4">
        <Button variant="quiet" onClick={() => setStep(step === 'code' ? 'backup' : 'code')}>
          {step === 'code' ? 'Use a backup code instead' : 'Use your authenticator app'}
        </Button>
        <Button variant="quiet" onClick={() => setStep('password')}>
          Start again
        </Button>
      </div>
      <p className="text-muted text-sm">
        Lost both your phone and your backup codes? Members: contact Membership. Staff and Board:
        ask the President or Secretary for a reset.
      </p>
    </>
  );
}
