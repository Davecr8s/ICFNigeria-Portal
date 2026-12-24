import type { Metadata } from 'next';
import Link from 'next/link';
import { requireActor } from '@/platform/auth/access';
import { listOwnSessions } from '@/platform/auth/account';
import { getOwnAccount } from '@/platform/auth/own-account';
import { idleMinutes, longestSessionHours } from '@/platform/auth/session-rules';
import { needsMfa } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Field } from '@/ui/field';
import { Chip } from '@/ui/status';
import { ActionForm } from '../../action-form';
import { formatTime } from '../../format';
import { PageShell } from '../../page-shell';
import { AccountActions } from '../account-actions';
import {
  changeEmailAction,
  changePasswordAction,
  endOtherSessionsAction,
  endSessionAction,
  replaceBackupCodesAction,
} from '../actions';
import { describeBrowser } from './browser-name';
import { TwoStepSetup } from './two-step-setup';

export const metadata: Metadata = { title: 'Account security' };

export default async function SecurityPage() {
  const actor = await requireActor();
  const account = await getOwnAccount(actor);
  const sessions = await listOwnSessions(actor);
  const required = actor.roles.some(needsMfa);
  return (
    <PageShell actions={<AccountActions />}>
      <div className="gap-stack mx-auto grid max-w-3xl">
        <h1 className="text-title">Account security</h1>

        <Card
          title="Two-step verification"
          status={
            <Chip tone={actor.mfaEnabled ? 'success' : required ? 'warning' : 'neutral'}>
              {actor.mfaEnabled ? 'On' : 'Off'}
            </Chip>
          }
        >
          {actor.mfaEnabled ? (
            <div className="grid gap-5">
              <p>You need a code from your authenticator app each time you sign in.</p>
              <ActionForm
                action={replaceBackupCodesAction}
                submit="Make new backup codes"
                variant="secondary"
              >
                <Field
                  label="Password, to make new backup codes"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </ActionForm>
            </div>
          ) : (
            <div className="grid gap-5">
              <p>
                A code from your phone protects your account even if someone learns your password.
                {required && ' Your role cannot be used without it.'}
              </p>
              <TwoStepSetup />
            </div>
          )}
        </Card>

        <Card title="Where you are signed in">
          <div className="grid gap-5">
            <p>
              You are signed out after {idleMinutes} minutes without activity, and after{' '}
              {longestSessionHours} hours at most.
            </p>
            <ul className="divide-line divide-y">
              {sessions.map((session) => (
                <li
                  key={session.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-ink font-semibold">{describeBrowser(session.userAgent)}</p>
                    <p className="text-muted text-sm">Since {formatTime(session.startedAt)}</p>
                  </div>
                  {session.current ? (
                    <Chip tone="success">This browser</Chip>
                  ) : (
                    <ActionForm action={endSessionAction} submit="End session" variant="secondary">
                      <input type="hidden" name="session" value={session.id} />
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
            {sessions.length > 1 && (
              <ActionForm
                action={endOtherSessionsAction}
                submit="End all other sessions"
                variant="secondary"
              />
            )}
          </div>
        </Card>

        <Card title="Your privacy">
          <p>
            Ask for a correction, a copy of your data, its deletion or a limit on its use:{' '}
            <Link href="/account/privacy" className="text-indigo font-semibold underline">
              Your privacy
            </Link>
            .
          </p>
        </Card>

        <Card title="Change your email">
          <div className="grid gap-5">
            <p>
              You sign in with <strong className="wrap-anywhere">{account.email}</strong>. It stays
              in use until you open the link we send to the new address.
            </p>
            <ActionForm action={changeEmailAction} submit="Send the link">
              <Field
                label="New email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
              />
            </ActionForm>
          </div>
        </Card>

        <Card title="Change your password">
          <ActionForm action={changePasswordAction} submit="Change password">
            <Field
              label="Current password"
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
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
          </ActionForm>
        </Card>
      </div>
    </PageShell>
  );
}
