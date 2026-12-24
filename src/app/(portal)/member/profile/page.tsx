import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { accessTo, labelOf } from '@/app/routes';
import {
  biographyLimit,
  nigerianStates,
  directoryOpen,
  getOwnEntry,
  getOwnProfile,
  getOwnRecord,
} from '@/modules/identity';
import { countries } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getOwnAccount } from '@/platform/auth/own-account';
import { getDatabase } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Skeleton } from '@/ui/skeleton';
import { Chip } from '@/ui/status';
import { EntryDetails } from '../directory/entry';
import { ProfileTasks } from '../profile-tasks';
import { PhotoCard } from './photo';
import { ProfileForm } from './profile-form';
import { OwnRecord } from './record';

export const metadata: Metadata = { title: labelOf('/member/profile') };

export default async function ProfilePage() {
  // Finish this before showing a loading state: once streaming starts, a refusal cannot redirect properly.
  const actor = await requirePermission(...accessTo('/member/profile'));
  const db = getDatabase();
  const record = await getOwnRecord(db, actor);
  const profile = await getOwnProfile(db, actor);
  const entry = await getOwnEntry(db, actor);
  return (
    <>
      <h1 className="text-title">{labelOf('/member/profile')}</h1>
      {profile && <ProfileTasks tasks={profile.tasks} />}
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
      {profile && <PhotoCard profile={profile} />}
      {profile && (
        <Card title="Your details">
          {profile.canEdit ? (
            <ProfileForm
              fields={profile.fields}
              version={profile.version}
              countries={countries}
              states={nigerianStates}
              biographyLimit={biographyLimit}
            />
          ) : (
            <p className="max-w-prose">
              A suspended or closed member cannot change these details. To ask for a correction, use{' '}
              <Link href="/account/privacy" className="text-indigo font-semibold underline">
                Your privacy
              </Link>
              .
            </p>
          )}
        </Card>
      )}
      {entry && profile && (
        <Card
          title="What other members would see"
          status={
            <Chip tone={profile.fields.showInDirectory ? 'success' : 'neutral'}>
              {profile.fields.showInDirectory ? 'You chose to appear' : 'Hidden'}
            </Chip>
          }
        >
          <div className="grid gap-5">
            <p className="max-w-prose">
              {profile.fields.showInDirectory
                ? 'You appear only while your membership is active and in date. Your birthday, Chapter ID, payments and documents are never shown.'
                : 'Nobody can find you in the directory. This is only a preview.'}
              {!directoryOpen() && ' The directory is not open yet.'}
            </p>
            <EntryDetails entry={entry} own />
          </div>
        </Card>
      )}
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
