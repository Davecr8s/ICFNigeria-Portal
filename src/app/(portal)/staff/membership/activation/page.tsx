import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  accountRequestFilters,
  accountRequestPageSize,
  chapterStatusNames,
  getAccountRequest,
  invitationsOpen,
  listAccountRequests,
  recordNumber,
  type AccountRequestStatus,
  type AccountRequestView,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip, type Tone } from '@/ui/status';
import { Fact } from '../members/request-card';
import { closeAccountRequestAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/membership/activation') };

const path = '/staff/membership/activation';
const link = 'text-indigo inline-block py-1 font-semibold underline';
const tones: Record<AccountRequestStatus, Tone> = {
  Waiting: 'warning',
  Invited: 'success',
  Closed: 'neutral',
};
const shared: Record<string, string> = {
  chapter_id: 'Chapter ID',
  global_id: 'ICF Global ID',
  email: 'email',
  name: 'name',
};

export default async function AccountRequestsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, accountRequestFilters);
  if (state.item) {
    const item = await getAccountRequest(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">Account request</h1>
        {item ? (
          <Request
            key={item.id}
            item={item}
            mayAnswer={decide(actor, 'identity:approve') === 'allowed'}
          />
        ) : (
          <PageState kind="empty" title="This request does not exist or is not yours to see" />
        )}
      </>
    );
  }
  const { rows, total } = await listAccountRequests(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        People who say they are already members and want to use the portal. They have confirmed
        their email address, and nothing else about them is checked.
      </p>
      {!invitationsOpen() && <p>New requests and invitations are closed at the moment.</p>}
      <Queue
        path={path}
        title="Requests"
        state={state}
        statuses={accountRequestFilters}
        rows={rows}
        total={total}
        pageSize={accountRequestPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => recordNumber(row.id)}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          { header: 'Email', cell: (row) => row.email },
          { header: 'Confirmed', cell: (row) => formatDate(row.confirmedAt) },
          {
            header: 'Status',
            cell: (row) => <Chip tone={tones[row.status]}>{row.status}</Chip>,
          },
        ]}
        nothingYet="Nobody has asked for an account yet"
      />
    </>
  );
}

function Request({ item, mayAnswer }: { item: AccountRequestView; mayAnswer: boolean }) {
  const open = item.status === 'Waiting';
  return (
    <>
      <Card title={item.name} status={<Chip tone={tones[item.status]}>{item.status}</Chip>}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Email (confirmed)">{item.email}</Fact>
          <Fact label="Confirmed">{formatTime(item.confirmedAt)}</Fact>
          <Fact label="Chapter ID (their claim)">{item.chapterId ?? 'Not given'}</Fact>
          <Fact label="ICF Global ID (their claim)">{item.globalId ?? 'Not given'}</Fact>
          {item.settledBy && item.settledAt && (
            <Fact label="Answered">
              {formatTime(item.settledAt)}, {item.settledBy}
            </Fact>
          )}
          {item.reason && (
            <Fact label="Reason" wide>
              {item.reason}
            </Fact>
          )}
        </dl>
      </Card>
      <Card title="Records that share a detail">
        <p className="max-w-prose">
          A shared detail does not prove that this is the same person. Check with what Membership
          already knows before you invite anyone.
        </p>
        {item.records.length === 0 ? (
          <p className="mt-3">
            No record shares a detail. You can still{' '}
            <Link href="/staff/membership/members" className={link}>
              search the members
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-line mt-3 divide-y">
            {item.records.map((record) => (
              <li key={record.id} className="py-3">
                <Link
                  href={`/staff/membership/members?item=${record.id.toUpperCase()}`}
                  className={`${link} wrap-anywhere`}
                >
                  {record.name}, {record.chapterId ?? 'no Chapter ID'}
                </Link>
                <p>
                  {chapterStatusNames[record.status]}. Same{' '}
                  {record.reasons.map((reason) => shared[reason] ?? reason).join(', ')}.
                  {record.hasAccount && ' This record already has an account.'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {open && (
        <Card title="What to do">
          {!mayAnswer ? (
            <p>The Membership Director invites the member or closes the request.</p>
          ) : (
            <div className="grid gap-6">
              <p className="max-w-prose">
                {item.hasPassword ? (
                  <>
                    This address already has a portal account. Open the right member record and use{' '}
                    <strong>Offer to an existing account</strong> with this email. A second person
                    approves it.
                  </>
                ) : (
                  <>
                    Open the right member record and use{' '}
                    <strong>Invite the member to this record</strong> with this email.
                  </>
                )}{' '}
                This request then closes by itself. An account changes neither the membership status
                nor what is owed.
              </p>
              <ActionForm
                action={closeAccountRequestAction}
                submit="Close without an invitation"
                variant="secondary"
              >
                <input type="hidden" name="request" value={item.id} />
                <TextAreaField
                  label="Reason"
                  hint="Kept on record. The person is only asked to contact Membership."
                  name="reason"
                  minLength={5}
                  maxLength={1000}
                  required
                />
              </ActionForm>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
