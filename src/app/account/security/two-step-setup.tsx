'use client';
import { useMemo, useState } from 'react';
import { encode } from 'uqr';
import { authClient } from '@/platform/auth/client';
import { buttonClass } from '@/ui/button';
import { Field } from '@/ui/field';
import { Alert } from '@/ui/status';
import { AuthForm } from '../../auth-form';
import { authMessage } from '../../auth-messages';
import { BackupCodes } from '../../backup-codes';

/** Drawn in this browser, so the secret is not sent to anyone else. */
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(text, { border: 4 });
    const path = data
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('');
    return { size, path };
  }, [text]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label="QR code for your authenticator app"
      shapeRendering="crispEdges"
      className="border-line size-56 border bg-white"
    >
      <path d={path} className="fill-ink" />
    </svg>
  );
}

export function TwoStepSetup() {
  const [setup, setSetup] = useState<{ uri: string; codes: string[] }>();
  const [done, setDone] = useState(false);

  async function start(form: FormData) {
    const { data, error } = await authClient.twoFactor.enable({
      password: String(form.get('password')),
    });
    if (error) return authMessage(error, 'That password is not right.');
    if (data.method === 'totp') setSetup({ uri: data.totpURI, codes: data.backupCodes });
  }

  async function verify(form: FormData) {
    const code = String(form.get('code')).replaceAll(' ', '');
    const { error } = await authClient.twoFactor.verifyTotp({ code });
    if (error) return authMessage(error, 'That code is not right. Check it and try again.');
    setDone(true);
  }

  if (!setup)
    return (
      <AuthForm key="start" submit="Set up two-step verification" onSend={start}>
        <Field
          label="Your password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </AuthForm>
    );

  if (done)
    return (
      <div role="status" className="grid justify-items-start gap-5">
        <Alert tone="success" title="Two-step verification is on" />
        <BackupCodes codes={setup.codes} />
        {/* A full page load, so every part of the page sees the new session. */}
        <a href="/go" className={buttonClass()}>
          I have saved my backup codes
        </a>
      </div>
    );

  const secret = new URL(setup.uri).searchParams.get('secret') ?? '';
  return (
    <div className="grid gap-5">
      <p>Scan this with an authenticator app, such as Google or Microsoft Authenticator.</p>
      <QrCode text={setup.uri} />
      <details>
        <summary className="text-indigo min-h-11 cursor-pointer py-2 underline">
          Cannot scan it? Type this key instead
        </summary>
        <p className="text-ink font-mono wrap-anywhere">{secret.match(/.{1,4}/g)?.join(' ')}</p>
      </details>
      <AuthForm key="verify" submit="Turn it on" onSend={verify}>
        <Field
          label="Code from the app"
          hint="Six digits. It changes every 30 seconds."
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
        />
      </AuthForm>
    </div>
  );
}
