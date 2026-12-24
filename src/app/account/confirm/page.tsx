import type { Metadata } from 'next';
import { requireActor } from '@/platform/auth/access';
import { confirmationMinutes } from '@/platform/permissions/policy';
import { Field } from '@/ui/field';
import { ActionForm } from '../../action-form';
import { PageShell } from '../../page-shell';
import { AccountActions } from '../account-actions';
import { confirmIdentityAction } from '../actions';
import { safeReturn } from '../safe-return';

export const metadata: Metadata = { title: 'Confirm it is you' };

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const actor = await requireActor();
  const { next } = await searchParams;
  return (
    <PageShell actions={<AccountActions />}>
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Confirm it is you</h1>
        <p>This protects important decisions. It lasts {confirmationMinutes} minutes.</p>
        <ActionForm action={confirmIdentityAction} submit="Confirm">
          <input
            type="hidden"
            name="next"
            value={safeReturn(typeof next === 'string' ? next : undefined)}
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          {actor.mfaEnabled && (
            <Field
              label="Code from your authenticator app"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          )}
        </ActionForm>
      </div>
    </PageShell>
  );
}
