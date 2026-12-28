'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { authClient } from '@/platform/auth/client';
import { Button } from '@/ui/button';
import { Field, PasswordField } from '@/ui/field';
import { AuthForm } from '../auth-form';
import { authMessage } from '../auth-messages';
import { linkTo } from './return-to';

/**
 * `next` was checked by the page, and is checked again by the address that it is given to. `admin` is the same sign-in
 * with other words, on a light page. Who is an administrator is decided by the page that it leads to.
 */
export function SignInForm({ next, admin = false }: { next?: string; admin?: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<'password' | 'code' | 'backup'>('password');

  const onInk = !admin;
  const [leaving, leave] = useTransition();
  function finish() {
    leave(() => {
      router.replace(admin ? '/admin/dashboard' : next ? linkTo(next) : '/go');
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
        : authMessage(
            error,
            admin
              ? 'That username and password do not match an active account.'
              : 'That email and password do not match an active account.',
          );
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
        <AuthForm
          key="password"
          submit="Sign in"
          variant={admin ? 'primary' : 'onInk'}
          onSend={sendPassword}
          leaving={leaving}
        >
          <Field
            label={admin ? 'Administrative Username' : 'Email address'}
            hint={admin ? 'The email address of your account.' : undefined}
            name="email"
            type="email"
            autoComplete="username"
            onInk={onInk}
            required
          />
          <PasswordField
            label="Password"
            name="password"
            autoComplete="current-password"
            eye={admin}
            onInk={onInk}
            required
          />
        </AuthForm>
        <p>
          <Link
            href="/forgot-password"
            className={`${admin ? 'text-indigo hover:text-indigo-dark' : 'hover:text-cyan'} inline-block py-2 underline underline-offset-4`}
          >
            Forgotten your password?
          </Link>
        </p>
      </>
    );

  return (
    <>
      <AuthForm
        key={step}
        submit="Continue"
        variant={admin ? 'primary' : 'onInk'}
        onSend={sendCode}
        leaving={leaving}
      >
        {step === 'code' ? (
          <Field
            label="Code from your authenticator app"
            hint="Six digits. It changes every 30 seconds."
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            onInk={onInk}
            autoFocus
            required
          />
        ) : (
          <Field
            label="Backup code"
            hint="Each backup code works once."
            name="code"
            autoComplete="off"
            onInk={onInk}
            autoFocus
            required
          />
        )}
      </AuthForm>
      <div className="-mx-5 flex flex-wrap">
        <Button
          variant={admin ? 'quiet' : 'quietOnInk'}
          onClick={() => setStep(step === 'code' ? 'backup' : 'code')}
        >
          {step === 'code' ? 'Use a backup code instead' : 'Use your authenticator app'}
        </Button>
        <Button variant={admin ? 'quiet' : 'quietOnInk'} onClick={() => setStep('password')}>
          Start again
        </Button>
      </div>
      <p className="text-sm">
        Lost both your phone and your backup codes? Members: contact Membership. Staff and Board:
        ask the President or Secretary for a reset.
      </p>
    </>
  );
}
