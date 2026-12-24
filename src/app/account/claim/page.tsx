import type { Metadata } from 'next';
import { getOwnInvite } from '@/modules/identity';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { PageState } from '@/ui/page-state';
import { ActionForm } from '../../action-form';
import { PageShell } from '../../page-shell';
import { AccountActions } from '../account-actions';
import { acceptRecordAction, declineRecordAction } from './actions';

export const metadata: Metadata = { title: 'Your membership record' };

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ answer?: string | string[] }>;
}) {
  const actor = await requireActor();
  const invite = await getOwnInvite(getDatabase(), actor);
  const declined = (await searchParams).answer === 'declined';
  return (
    <PageShell actions={<AccountActions />}>
      <div className="grid max-w-prose gap-6">
        <h1 className="text-title">Your membership record</h1>
        {invite ? (
          <>
            <p>ICF Nigeria has a membership record in this name:</p>
            <p className="text-heading text-ink wrap-anywhere">{invite.name}</p>
            <p>If it is yours, your account will open it from now on.</p>
            <div className="flex flex-wrap items-start gap-4">
              <ActionForm action={acceptRecordAction} submit="Yes, this is my record">
                <input type="hidden" name="invite" value={invite.id} />
              </ActionForm>
              <ActionForm action={declineRecordAction} submit="This is not me" variant="secondary">
                <input type="hidden" name="invite" value={invite.id} />
              </ActionForm>
            </div>
          </>
        ) : (
          <PageState
            kind="empty"
            title={declined ? 'Thank you for telling us' : 'No record is waiting for you'}
          >
            {declined
              ? 'The record was not connected to your account. Membership will look into it.'
              : 'An invitation works for 14 days. Contact ICF Nigeria Membership if you expected one.'}
          </PageState>
        )}
      </div>
    </PageShell>
  );
}
