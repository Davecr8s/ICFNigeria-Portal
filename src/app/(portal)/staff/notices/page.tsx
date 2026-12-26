import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { audienceNames, audienceWords, leftOutWords, people } from '@/app/notice-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  getNotice,
  listNotices,
  noticesMode,
  type NoticeAudience,
  type NoticeStatus,
  type NoticeView,
} from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { decide, recentlyConfirmed } from '@/platform/permissions/policy';
import { roleNames } from '@/platform/permissions/roles';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox, Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { link } from '../governance/parts';
import { Fact } from '../membership/members/request-card';
import {
  cancelNoticeAction,
  decideNoticeAction,
  saveNoticeAction,
  submitNoticeAction,
  withdrawNoticeAction,
} from './actions';

const path = '/staff/notices';
export const metadata: Metadata = { title: labelOf(path) };

const statusNames: Record<NoticeStatus, [string, 'success' | 'warning' | 'neutral' | 'info']> = {
  draft: ['Draft', 'neutral'],
  waiting: ['Waiting for approval', 'warning'],
  scheduled: ['Approved, not sent yet', 'info'],
  sent: ['Sent', 'success'],
  rehearsed: ['Rehearsed, nothing sent', 'neutral'],
  cancelled: ['Cancelled', 'neutral'],
};
const Status = ({ status }: { status: NoticeStatus }) => (
  <Chip tone={statusNames[status][1]}>{statusNames[status][0]}</Chip>
);
const day = (date: string) => formatDate(new Date(`${date}T12:00:00Z`));

export default async function NoticesPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (noticesMode() === 'closed')
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="notOpen" title="Notices to members are not open yet">
          They open once ICF Nigeria has decided who approves them, and which words and agreement
          they need (D21, D24).
        </PageState>
      </>
    );
  const wanted = (await searchParams)?.notice;
  const db = getDatabase();
  const mayDraft = decide(actor, 'notice:draft') === 'allowed';
  if (wanted === 'new' && mayDraft)
    return (
      <>
        <All />
        <h1 className="text-title">New notice</h1>
        <Card title="What it says">
          <Words />
        </Card>
      </>
    );
  if (wanted)
    return <OneNotice view={await getNotice(db, actor, wanted)} ready={recentlyConfirmed(actor)} />;
  const rows = await listNotices(db, actor);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-title">{labelOf(path)}</h1>
        {mayDraft && (
          <Link href={`${path}?notice=new`} className={buttonClass()}>
            Write a notice
          </Link>
        )}
      </div>
      <p className="max-w-prose">
        Notices about membership, for many members at once. Membership writes them, and the
        President or the Secretary approves. News and promotion are not possible here. The portal
        already reminds people about dues and events by itself.
      </p>
      <Rehearsal />
      <Table
        caption="The latest notices"
        columns={[
          {
            header: 'Title',
            cell: (row) => (
              <Link href={`${path}?notice=${row.id}`} className={`${link} wrap-anywhere`}>
                {row.title}
              </Link>
            ),
          },
          { header: 'For', cell: (row) => audienceWords(row.audience) },
          { header: 'People', cell: (row) => row.people ?? 'Not counted yet' },
          {
            header: 'Day',
            cell: (row) =>
              row.settledAt
                ? formatDate(row.settledAt)
                : row.sendOn
                  ? day(row.sendOn)
                  : 'On approval',
          },
          { header: 'Status', cell: (row) => <Status status={row.status} /> },
        ]}
        rows={rows}
        rowKey={(row) => row.id}
        limit={mostShown}
        empty="No notices yet."
      />
    </>
  );
}

const All = () => (
  <Link href={path} className={link}>
    All notices
  </Link>
);
const Rehearsal = () =>
  noticesMode() === 'preview' && (
    <Alert tone="info" title="Nothing is sent from here">
      This copy of the portal is for practice. An approved notice goes through every step and then
      stops.
    </Alert>
  );

function Words({ view }: { view?: NoticeView }) {
  return (
    <ActionForm action={saveNoticeAction} submit={view ? 'Save changes' : 'Save as a draft'}>
      {view && (
        <>
          <input type="hidden" name="notice" value={view.id} />
          <input type="hidden" name="base" value={view.base} />
        </>
      )}
      <Field
        label="Title"
        name="title"
        minLength={3}
        maxLength={120}
        autoComplete="off"
        defaultValue={view?.title}
        required
      />
      <TextAreaField
        label="Notice"
        hint="Everyone gets the same words, so write nothing about one person. No dues, renewals or event details: the portal sends those by itself."
        name="body"
        minLength={10}
        maxLength={4000}
        rows={10}
        defaultValue={view?.body}
        required
      />
      <fieldset className="grid gap-2">
        <legend className="text-ink font-semibold">Who gets it</legend>
        {(Object.keys(audienceNames) as NoticeAudience[]).map((one) => (
          <Checkbox
            key={one}
            label={audienceNames[one]}
            name="audience"
            value={one}
            defaultChecked={view ? view.audience.includes(one) : one === 'active'}
          />
        ))}
        <p className="text-muted text-sm">
          By Chapter status. Suspended and closed members never get one.
        </p>
      </fieldset>
      <Field
        label="Day to send it"
        hint="From 8 in the morning in Lagos. Leave empty for as soon as it is approved."
        name="sendOn"
        type="date"
        defaultValue={view?.sendOn ?? ''}
      />
      <Field
        label="Day of the reminder"
        hint="One short email to people who have not opened it. Leave empty for no reminder."
        name="remindOn"
        type="date"
        defaultValue={view?.remindOn ?? ''}
      />
    </ActionForm>
  );
}

function OneNotice({ view, ready }: { view: NoticeView | null; ready: boolean }) {
  if (!view)
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="empty" title="There is no such notice" action={<All />} />
      </>
    );
  const { asked, now, delivery } = view;
  const answered = asked?.decision && asked.decidedAt;
  return (
    <>
      <All />
      <h1 className="text-title wrap-anywhere">{view.title}</h1>
      <Rehearsal />
      {view.stoppedCount !== null && (
        <Alert tone="danger" title="This was stopped before it went out">
          It was approved for {people(view.expectedCount!)}, but {people(view.stoppedCount)} would
          have got it. Nobody got it. Check who it is for, then send it for approval again.
        </Alert>
      )}
      <Card title="As members will read it" status={<Status status={view.status} />}>
        <p className="text-ink font-semibold wrap-anywhere">{view.title}</p>
        <p className="max-w-prose wrap-anywhere whitespace-pre-line">{view.body}</p>
        <p className="text-muted text-sm">
          The email only says that a notice is waiting. People sign in to read these words.
        </p>
      </Card>
      <Card title="Who gets it, and when">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="For">{audienceWords(view.audience)}</Fact>
          {now && <Fact label="Would get it now">{people(now.reached)}</Fact>}
          {now && <Fact label="Left out">{leftOutWords(now)}</Fact>}
          {view.expectedCount !== null && (
            <Fact label="When it was sent for approval">{people(view.expectedCount)}</Fact>
          )}
          <Fact label={view.status === 'sent' ? 'Sent' : 'To be sent'}>
            {view.status === 'sent' || view.status === 'rehearsed'
              ? formatTime(view.settledAt!)
              : view.sendOn
                ? `${day(view.sendOn)}, from 8 in the morning`
                : 'A few minutes after approval'}
          </Fact>
          <Fact label="Reminder">
            {view.remindedAt
              ? `${formatTime(view.remindedAt)}, to ${people(view.reminderCount!)}`
              : view.remindOn
                ? `${day(view.remindOn)}, to people who have not opened it`
                : 'None'}
          </Fact>
          <Fact label="Written by">{view.writers.join(', ')}</Fact>
          {asked && (
            <Fact label="Asked by">
              {asked.askedBy}, {formatTime(asked.at)}: {asked.reason}
            </Fact>
          )}
          {answered && (
            <Fact label={asked.decision === 'approved' ? 'Approved by' : 'Returned by'}>
              {asked.decidedBy} as {roleNames[asked.office!]}, {formatTime(asked.decidedAt!)}:{' '}
              {asked.answer}
            </Fact>
          )}
          {view.status === 'cancelled' && (
            <Fact label="Cancelled">
              {formatTime(view.settledAt!)}: {view.cancelReason}
            </Fact>
          )}
        </dl>
      </Card>
      {delivery && (
        <Card title="What became of it">
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Got it in the portal">{people(view.sentCount!)}</Fact>
            <Fact label="Left out when it was sent">{people(view.leftOutCount!)}</Fact>
            <Fact label="Opened, or marked as read">{people(delivery.read)}</Fact>
            <Fact label="Emails sent">{delivery.emailed}</Fact>
            <Fact label="Emails waiting">{delivery.waiting}</Fact>
            <Fact label="Emails failed">{delivery.failed}</Fact>
            <Fact label="Emails no longer needed">{delivery.dropped}</Fact>
          </dl>
        </Card>
      )}

      {view.canEdit && (
        <>
          <Card title="Change it">
            {/* A new version of the words starts the form again. */}
            <Words key={view.base} view={view} />
          </Card>
          <Card title="Send it for approval">
            <p>
              Read it above first. {people(now!.reached)} would get it. After this the words cannot
              be changed unless you take it back.
            </p>
            <ActionForm action={submitNoticeAction} submit="Send for approval">
              <input type="hidden" name="notice" value={view.id} />
              <input type="hidden" name="base" value={view.base} />
              <Why id="submit-reason" label="Why members need it" />
            </ActionForm>
          </Card>
        </>
      )}
      {view.grown && (
        <Alert tone="danger" title="Many more people would get this now">
          It cannot be approved for more than was asked. Return it, so that it can be sent again.
        </Alert>
      )}
      {view.canDecide && !ready && (
        <PageState
          kind="pending"
          title="Confirm it is you to decide"
          action={
            <Link
              href={`/account/confirm?next=${encodeURIComponent(`${path}?notice=${view.id}`)}`}
              className={buttonClass()}
            >
              Confirm
            </Link>
          }
        >
          You can read this page now.
        </PageState>
      )}
      {view.canDecide && ready && (
        <Card title="Decide">
          <ActionForm action={decideNoticeAction} submit="Record decision">
            <input type="hidden" name="notice" value={view.id} />
            <input type="hidden" name="request" value={view.approvalRequestId!} />
            <SelectField label="Decision" name="decision" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              <option value="approved">Approve</option>
              <option value="returned">Return without approving</option>
            </SelectField>
            <Why id="decide-reason" />
          </ActionForm>
        </Card>
      )}
      {view.canWithdraw && (
        <Card title="Take it back">
          <ActionForm action={withdrawNoticeAction} submit="Take it back" variant="secondary">
            <input type="hidden" name="notice" value={view.id} />
          </ActionForm>
        </Card>
      )}
      {view.canCancel && (
        <Card title="Cancel this notice">
          <p>Possible until it starts to go out. It stays in the list as cancelled.</p>
          <ActionForm action={cancelNoticeAction} submit="Cancel the notice" variant="danger">
            <input type="hidden" name="notice" value={view.id} />
            <Why id="cancel-reason" />
          </ActionForm>
        </Card>
      )}
    </>
  );
}
const Why = ({ id, label = 'Reason' }: { id: string; label?: string }) => (
  <TextAreaField
    id={id}
    label={label}
    name="reason"
    minLength={5}
    maxLength={500}
    rows={2}
    required
  />
);
