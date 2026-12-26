import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  handoversOpen,
  listSupportAccess,
  readSupportRecord,
  supportMinutes,
  type SupportStatus,
} from '@/modules/governance';
import { chapterStatusNames, globalStatusNames } from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { mostShown } from '@/platform/limits';
import { decide, recentlyConfirmed } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { link } from '../governance/parts';
import { Fact } from '../membership/members/request-card';
import { decideSupportAction, endSupportAction, requestSupportAction } from './actions';

const path = '/staff/support';
export const metadata: Metadata = { title: labelOf(path) };

const statusNames: Record<SupportStatus, [string, 'success' | 'warning' | 'neutral']> = {
  waiting: ['Waiting for approval', 'warning'],
  open: ['Open now', 'success'],
  ended: ['Ended', 'neutral'],
  returned: ['Not approved', 'neutral'],
  withdrawn: ['Withdrawn', 'neutral'],
};
const lengthNames: Record<number, string> = { 30: '30 minutes', 60: '1 hour', 120: '2 hours' };

export default async function SupportPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePermission(...accessTo(path));
  if (!handoversOpen())
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="notOpen" title="Support access is not open yet">
          It opens once ICF Nigeria has decided who agrees to it (D15).
        </PageState>
      </>
    );
  const db = getDatabase();
  const mayAsk = decide(actor, 'support_access:request') === 'allowed';
  const wanted = (await searchParams)?.access;
  if (wanted && mayAsk) return <Record facts={await readSupportRecord(db, actor, wanted)} />;
  const rows = await listSupportAccess(db, actor);
  const ready = recentlyConfirmed(actor);
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        IT can read a few facts of one member record, to solve a problem, after the President, the
        Membership Director or the Secretary agrees. It ends by itself. Files, minutes and money
        stay closed, and every view is recorded.
      </p>
      {!ready && (mayAsk || rows.some((row) => row.canDecide)) && (
        <PageState
          kind="pending"
          title="Confirm it is you to make changes"
          action={
            <Link href={`/account/confirm?next=${path}`} className={buttonClass()}>
              Confirm
            </Link>
          }
        >
          You can read this page now.
        </PageState>
      )}
      {mayAsk && ready && (
        <Card title="Ask to read a record">
          <ActionForm action={requestSupportAction} submit="Send for approval">
            <Field
              label="Chapter ID or email address"
              hint="Exactly as it is on the record."
              name="record"
              autoComplete="off"
              maxLength={254}
              required
            />
            <SelectField label="For how long" name="minutes" defaultValue="30">
              {supportMinutes.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {lengthNames[minutes]}
                </option>
              ))}
            </SelectField>
            <TextAreaField
              id="ask-reason"
              label="What it is for"
              hint="Do not write personal details here."
              name="reason"
              minLength={5}
              maxLength={500}
              rows={2}
              required
            />
          </ActionForm>
        </Card>
      )}
      <Card title="Requests">
        {rows.length === 0 && <p>Nobody has asked yet.</p>}
        <ul className="divide-line divide-y">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-ink font-semibold wrap-anywhere">
                    {row.name ?? 'One member record'}, {lengthNames[row.minutes]}
                  </p>
                  <p className="wrap-anywhere">For: {row.reason}</p>
                  <p className="text-muted text-sm">
                    Asked by {row.askedBy}, {formatTime(row.askedAt)}
                  </p>
                  {row.decidedBy && (
                    <p className="text-muted text-sm wrap-anywhere">
                      Decided by {row.decidedBy}: {row.answer}
                    </p>
                  )}
                  {row.startsAt && (
                    <p className="text-muted text-sm">
                      From {formatTime(row.startsAt)} until {formatTime(row.endsAt!)}. Viewed{' '}
                      {row.views === 1 ? 'once' : `${row.views} times`}.
                    </p>
                  )}
                </div>
                <Chip tone={statusNames[row.status][1]}>{statusNames[row.status][0]}</Chip>
              </div>
              {row.canRead && (
                <Link href={`${path}?access=${row.id}`} prefetch={false} className={link}>
                  Read the record
                </Link>
              )}
              {row.canDecide && ready && (
                <ActionForm
                  action={decideSupportAction}
                  submit="Record decision"
                  about={`on ${row.name}`}
                >
                  <input type="hidden" name="access" value={row.id} />
                  <SelectField
                    id={`decision-${row.id}`}
                    label="Decision"
                    name="decision"
                    defaultValue=""
                    required
                  >
                    <option value="" disabled>
                      Choose
                    </option>
                    <option value="approved">Approve. The time starts now</option>
                    <option value="returned">Return without approving</option>
                  </SelectField>
                  <TextAreaField
                    id={`reason-${row.id}`}
                    label="Reason"
                    name="reason"
                    minLength={5}
                    maxLength={500}
                    rows={2}
                    required
                  />
                </ActionForm>
              )}
              {row.canEnd && (
                <ActionForm
                  action={endSupportAction}
                  submit={row.status === 'waiting' ? 'Withdraw' : 'End it now'}
                  about={row.name ?? 'this request'}
                  variant="secondary"
                >
                  <input type="hidden" name="access" value={row.id} />
                </ActionForm>
              )}
            </li>
          ))}
        </ul>
        {rows.length >= mostShown && (
          <p className="mt-4">Only the newest {mostShown} are shown here.</p>
        )}
      </Card>
    </>
  );
}

function Record({ facts }: { facts: Awaited<ReturnType<typeof readSupportRecord>> }) {
  const back = (
    <Link href={path} className={link}>
      All requests
    </Link>
  );
  if (!facts)
    return (
      <>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="empty" title="This record is not open to you" action={back}>
          Nobody agreed, or the time has run out. Ask again if you still need it.
        </PageState>
      </>
    );
  const yes = (value: boolean | null, no = 'No') => (value ? 'Yes' : no);
  return (
    <>
      {back}
      <h1 className="text-title">{facts.name}</h1>
      <Alert tone="info" title={`You can read this until ${formatTime(facts.endsAt)}`}>
        This view was recorded. You cannot change anything here.
      </Alert>
      <Card title="Membership">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Chapter ID">{facts.chapterId ?? 'None yet'}</Fact>
          <Fact label="Chapter status">{chapterStatusNames[facts.status]}</Fact>
          <Fact label="ICF Global status">{globalStatusNames[facts.globalStatus]}</Fact>
          <Fact label="Verified ICF Global ID">{facts.globalId ?? 'None'}</Fact>
          <Fact label="Verified credentials">{facts.credentials.join(', ') || 'None'}</Fact>
          <Fact label="Contact email">{facts.contactEmail ?? 'None'}</Fact>
        </dl>
      </Card>
      <Card title="Account">
        {facts.hasAccount ? (
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Sign-in address">{facts.accountEmail}</Fact>
            <Fact label="Address confirmed">{yes(facts.emailVerified)}</Fact>
            <Fact label="Password chosen">{yes(facts.hasPassword)}</Fact>
            <Fact label="Two-step verification">{yes(facts.twoStep, 'Not set up')}</Fact>
            <Fact label="Signed in now">{yes(facts.sessions > 0)}</Fact>
            <Fact label="New address waits for its link">{yes(facts.addressWaiting)}</Fact>
          </dl>
        ) : (
          <p>
            This record has no account.{' '}
            {facts.invited
              ? 'It was offered to one, which has not answered yet.'
              : 'It has not been offered to one.'}
          </p>
        )}
      </Card>
    </>
  );
}
