import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import {
  chapterStatusNames,
  getOwnProfile,
  getOwnRecord,
  mayUseDirectory,
} from '@/modules/identity';
import { listOwnInvoices } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { StatusList } from '@/ui/status-list';
import { ProfileTasks } from './profile-tasks';

export const metadata: Metadata = { title: labelOf('/member') };

export default async function MemberPage() {
  const actor = await requirePermission(...accessTo('/member'));
  const db = getDatabase();
  const record = await getOwnRecord(db, actor);
  const profile = await getOwnProfile(db, actor);
  const directory = await mayUseDirectory(db, actor);
  const invoices = (await listOwnInvoices(db, actor)) ?? [];
  const unpaid = invoices.filter(
    ({ billing }) => billing === 'due' || billing === 'part_paid',
  ).length;
  return (
    <>
      <h1 className="text-title">{labelOf('/member')}</h1>
      {record && (
        <Card title="Your membership">
          <p className="wrap-anywhere">
            Chapter status: <strong>{chapterStatusNames[record.status]}</strong>
            {record.chapterId && `. Chapter ID: ${record.chapterId}`}
          </p>
        </Card>
      )}
      {profile && <ProfileTasks tasks={profile.tasks} />}
      {directory && (
        <Card
          title={labelOf('/member/directory')}
          action={
            <Link href="/member/directory" className={buttonClass('secondary')}>
              Search the directory
            </Link>
          }
        >
          <p>Find other current members who chose to appear.</p>
        </Card>
      )}
      {invoices.length > 0 && (
        <Card
          title={labelOf('/member/billing')}
          action={
            <Link href="/member/billing" className={buttonClass('secondary')}>
              See your invoices
            </Link>
          }
        >
          <p>
            {unpaid === 0
              ? 'Nothing is outstanding on your invoices.'
              : unpaid === 1
                ? 'One invoice is not fully paid.'
                : `${unpaid} invoices are not fully paid.`}
          </p>
        </Card>
      )}
      <PageState
        kind="notOpen"
        title="Renewals, payments and events are not open here yet"
        action={
          <Link href="/member/profile" className={buttonClass('secondary')}>
            View your profile
          </Link>
        }
      >
        Keep following ICF Nigeria&apos;s usual instructions for renewals and events.
      </PageState>
      <Card title="At a glance">
        <StatusList
          items={[
            'Next action',
            'Amount due and date',
            'Application progress',
            'Upcoming learning',
          ]}
          status="Not open yet"
        />
      </Card>
    </>
  );
}
