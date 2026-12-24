import type { Metadata } from 'next';
import { Suspense } from 'react';
import { accessTo, labelOf } from '@/app/routes';
import { getOwnRecord } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getOwnAccount } from '@/platform/auth/own-account';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Skeleton } from '@/ui/skeleton';
import { Chip } from '@/ui/status';
import { OwnRecord } from './record';

export const metadata: Metadata = { title: labelOf('/member/profile') };

export default async function ProfilePage() {
  // Finish this before showing a loading state: once streaming starts, a refusal cannot redirect properly.
  const actor = await requirePermission(...accessTo('/member/profile'));
  const record = await getOwnRecord(getDatabase(), actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/member/profile')}</h1>
      <Card title="Account">
        <Suspense fallback={<Skeleton label="Loading your account" />}>
          <AccountDetails actor={actor} />
        </Suspense>
      </Card>
      {record ? (
        <OwnRecord record={record} />
      ) : (
        <PageState kind="empty" title="Your account is not connected to a membership record">
          Contact ICF Nigeria Membership if you are a member.
        </PageState>
      )}
      <PageState kind="notOpen" title="Profile details are not open yet">
        You will be able to add your biography, coaching niche and contact choices here.
      </PageState>
    </>
  );
}

async function AccountDetails({ actor }: { actor: Actor }) {
  const account = await getOwnAccount(actor);
  const rows = [
    ['Name', account.name],
    ['Email', account.email],
    [
      'Email check',
      account.emailVerified ? (
        <Chip key="email" tone="success">
          Confirmed
        </Chip>
      ) : (
        <Chip key="email" tone="warning" icon="clock">
          Not confirmed
        </Chip>
      ),
    ],
    [
      'Two-step verification',
      <Chip key="mfa" tone={actor.mfaEnabled ? 'success' : 'neutral'}>
        {actor.mfaEnabled ? 'On' : 'Off'}
      </Chip>,
    ],
  ] as const;
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {rows.map(([term, value]) => (
        <div key={term}>
          <dt className="text-muted text-sm font-semibold">{term}</dt>
          <dd className="text-ink wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
