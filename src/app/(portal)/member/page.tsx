import type { Metadata } from 'next';
import Link from 'next/link';
import { accessTo, labelOf } from '@/app/routes';
import {
  certificatesOpen,
  eventsOpen,
  listMemberEvents,
  listOwnCertificates,
} from '@/modules/education';
import {
  chapterStatusNames,
  getOwnProfile,
  getOwnRecord,
  mayUseDirectory,
} from '@/modules/identity';
import { getOwnRenewal, listOwnInvoices, listOwnReceipts, paymentsOpen } from '@/modules/finance';
import { listMemberResources } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { getStanding } from '@/platform/permissions/standing';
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
  const receipts = (await listOwnReceipts(db, actor)).length;
  const renewal = await getOwnRenewal(db, actor);
  const isCurrent = (await getStanding(db, actor.userId)) === 'current';
  const events = eventsOpen() && isCurrent ? await listMemberEvents(db, actor) : null;
  const certificates = isCurrent
    ? (await listOwnCertificates(db, actor)).filter((one) => one.state === 'valid').length
    : 0;
  // Nothing is said about resources until there is one to open.
  const resources = ((await listMemberResources(db, actor)) ?? []).length;
  const booked = events?.some((event) => event.hasPlace && event.state !== 'cancelled');
  const unpaid = invoices.filter(
    ({ billing }) => billing === 'due' || billing === 'part_paid',
  ).length;
  const closed = [
    ...(renewal.step === 'closed' ? ['Renewals'] : []),
    ...(paymentsOpen() ? [] : ['Payments']),
    ...(eventsOpen() ? [] : ['Events']),
    ...(certificatesOpen() ? [] : ['Certificates']),
  ];
  return (
    <>
      <h1 className="text-title">{labelOf('/member')}</h1>
      {record && (
        <Card title="Your membership">
          <p className="wrap-anywhere">
            Chapter status: <strong>{chapterStatusNames[record.status]}</strong>
            {record.chapterId && (
              <>
                . Chapter ID: <span className="whitespace-nowrap">{record.chapterId}</span>
              </>
            )}
          </p>
        </Card>
      )}
      {profile && <ProfileTasks tasks={profile.tasks} />}
      {(renewal.step === 'confirm' || renewal.step === 'held' || renewal.step === 'pay') && (
        <Card
          title={labelOf('/member/renewal')}
          action={
            <Link href="/member/renewal" className={buttonClass()}>
              {renewal.step === 'confirm' ? 'Start your renewal' : 'See your renewal'}
            </Link>
          }
        >
          <p>
            {renewal.step === 'confirm'
              ? `You can renew for ${renewal.year} now.`
              : renewal.step === 'pay'
                ? `Your dues for ${renewal.year} are not fully paid.`
                : `Your renewal for ${renewal.year} is waiting.`}
          </p>
        </Card>
      )}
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
      {events && (
        <Card
          title={labelOf('/member/events')}
          action={
            <Link href="/member/events" className={buttonClass('secondary')}>
              See the events
            </Link>
          }
        >
          <p>
            {booked
              ? 'You have a place on an event that is coming up.'
              : events.length > 0
                ? 'Events are coming up that you can join.'
                : 'No events are planned at the moment.'}
          </p>
        </Card>
      )}
      {certificates > 0 && (
        <Card
          title={labelOf('/member/certificates')}
          action={
            <Link href="/member/certificates" className={buttonClass('secondary')}>
              See your certificates
            </Link>
          }
        >
          <p>
            {certificates === 1
              ? 'You have one certificate.'
              : `You have ${certificates} certificates.`}
          </p>
        </Card>
      )}
      {resources > 0 && (
        <Card
          title={labelOf('/member/resources')}
          action={
            <Link href="/member/resources" className={buttonClass('secondary')}>
              See the resources
            </Link>
          }
        >
          <p>
            {resources === 1
              ? 'There is one document or web page for you.'
              : `There are ${resources} documents and web pages for you.`}
          </p>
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
      {receipts > 0 && (
        <Card
          title={labelOf('/payment/receipts')}
          action={
            <Link href="/payment/receipts" className={buttonClass('secondary')}>
              See your receipts
            </Link>
          }
        >
          <p>
            {receipts === 1 ? 'You have one receipt' : `You have ${receipts} receipts`} for
            confirmed payments.
          </p>
        </Card>
      )}
      {closed.length > 0 && (
        <PageState
          kind="notOpen"
          title={`${closed
            .join(', ')
            .replace(/, (\w+)$/, ' and $1')
            .toLowerCase()
            .replace(/^./, (first) => first.toUpperCase())} are not open here yet`}
          action={
            <Link href="/member/profile" className={buttonClass('secondary')}>
              View your profile
            </Link>
          }
        >
          Keep following ICF Nigeria&apos;s usual instructions for these.
        </PageState>
      )}
      <Card title="At a glance">
        <StatusList
          items={[
            'Next action',
            'Amount due and date',
            'Application progress',
            ...(eventsOpen() ? [] : ['Upcoming learning']),
          ]}
          status="Not open yet"
        />
      </Card>
    </>
  );
}
