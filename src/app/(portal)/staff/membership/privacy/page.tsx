import type { Metadata } from 'next';
import Link from 'next/link';
import { privacyTones } from '@/app/account/privacy/tones';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  getPrivacy,
  listPrivacy,
  privacyFilters,
  privacyKindNames,
  privacyPageSize,
  privacyStatusNames,
  recordNumber,
  type PrivacyView,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Chip } from '@/ui/status';
import { Fact } from '../members/request-card';
import { assignPrivacyAction, closePrivacyAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/membership/privacy') };

const path = '/staff/membership/privacy';
const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function PrivacyRequestsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, privacyFilters);
  if (state.item) {
    const item = await getPrivacy(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title">Privacy request</h1>
        {item ? (
          <Request key={item.id} item={item} actor={actor} />
        ) : (
          <PageState kind="empty" title="This request does not exist or is not yours to see" />
        )}
      </>
    );
  }
  const { rows, total } = await listPrivacy(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/membership" className={link}>
          Back to Membership
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Queue
        path={path}
        title="Requests"
        state={state}
        statuses={privacyFilters}
        rows={rows}
        total={total}
        pageSize={privacyPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => recordNumber(row.id)}
        columns={[
          { header: 'Name', cell: (row) => row.name },
          { header: 'Asks to', cell: (row) => privacyKindNames[row.kind] },
          { header: 'Sent', cell: (row) => formatDate(row.createdAt) },
          { header: 'Owner', cell: (row) => row.owner ?? 'Nobody yet' },
          {
            header: 'Status',
            cell: (row) => (
              <Chip tone={privacyTones[row.status]}>{privacyStatusNames[row.status]}</Chip>
            ),
          },
        ]}
        nothingYet="No privacy requests have been sent yet"
      />
    </>
  );
}

function Request({ item, actor }: { item: PrivacyView; actor: Actor }) {
  const mayClose = decide(actor, 'privacy_request:close') === 'allowed';
  const hidden = <input type="hidden" name="request" value={item.id} />;
  return (
    <>
      <Card
        title={privacyKindNames[item.kind]}
        status={<Chip tone={privacyTones[item.status]}>{privacyStatusNames[item.status]}</Chip>}
      >
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="From">{item.name}</Fact>
          <Fact label="Email">{item.email}</Fact>
          <Fact label="Member record">
            {item.memberId ? (
              <Link
                href={`/staff/membership/members?item=${item.memberId.toUpperCase()}`}
                className={link}
              >
                {item.chapterId ?? recordNumber(item.memberId)}
              </Link>
            ) : (
              'None'
            )}
          </Fact>
          <Fact label="Sent">{formatTime(item.createdAt)}</Fact>
          <Fact label="Details" wide>
            <span className="whitespace-pre-line">{item.details}</span>
          </Fact>
          {item.answer && (
            <Fact label="Answer" wide>
              <span className="whitespace-pre-line">{item.answer}</span>
            </Fact>
          )}
        </dl>
      </Card>
      {item.open && (
        <Card title={item.assignedTo ? 'Give to someone else' : 'Give to someone'}>
          <ActionForm action={assignPrivacyAction} submit="Give the request">
            {hidden}
            <SelectField label="Owner" name="owner" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {item.team.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
            <TextAreaField
              label="Note"
              hint="Optional. For Membership only; the person does not see it."
              name="note"
              maxLength={1000}
            />
          </ActionForm>
        </Card>
      )}
      {item.open && (
        <Card title="Answer">
          {!mayClose ? (
            <p>The Membership Director answers.</p>
          ) : item.status !== 'assigned' ? (
            <p>Give the request to someone first.</p>
          ) : (
            <div className="grid gap-5">
              <p className="max-w-prose">
                Do the work first. The portal changes and deletes nothing by itself. How long
                records must be kept is not decided yet, so do not promise a deletion.
              </p>
              <ActionForm action={closePrivacyAction} submit="Send the answer">
                {hidden}
                <SelectField label="Outcome" name="outcome" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  <option value="done">Done</option>
                  <option value="declined">Not done</option>
                </SelectField>
                <TextAreaField
                  label="Answer to the person"
                  hint="Say what was done, or why it was not."
                  name="answer"
                  minLength={10}
                  maxLength={2000}
                  required
                />
              </ActionForm>
            </div>
          )}
        </Card>
      )}
      <Card title="History">
        <ul className="divide-line divide-y">
          {item.steps.map((step) => (
            <li key={step.id} className="grid gap-1 py-3">
              <p className="text-ink font-semibold wrap-anywhere">
                {privacyStatusNames[step.status]}
                {step.owner && `: given to ${step.owner}`}
              </p>
              <p className="text-muted text-sm">
                {formatTime(step.at)}, {step.by}
              </p>
              {step.note && <p className="wrap-anywhere">{step.note}</p>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
