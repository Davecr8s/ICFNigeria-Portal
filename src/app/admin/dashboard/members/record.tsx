import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { statusTones } from '@/app/(portal)/staff/membership/members/detail';
import { billingNames, holdWords } from '@/app/(portal)/staff/membership/members/messages';
import {
  day,
  Fact,
  SettledRequests,
  valueWords,
} from '@/app/(portal)/staff/membership/members/request-card';
import { formatTime } from '@/app/format';
import {
  chapterStatusNames,
  globalStatusNames,
  recordNumber,
  statusChangesOpen,
  type OverseenMember,
} from '@/modules/identity';
import { credentials } from '@/modules/membership';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';
import { Alert, Chip } from '@/ui/status';
import { askEndAction, withdrawAction } from './actions';

const opens = {
  current: 'Everything open to members',
  waiting: 'Own record, invoices and receipts',
  ended: 'Own record and past receipts only',
  none: 'Nothing',
} as const;

const words = {
  suspended: {
    label: 'Suspend this membership',
    submit: 'Ask for the suspension',
    text: 'After the President agrees, the member can open only their own record and past receipts. The Membership Director can ask to lift it again.',
  },
  closed: {
    label: 'Close this membership',
    submit: 'Ask to close it',
    text: 'After the President agrees, the record leaves the list and is kept under the status Closed. Nothing is erased.',
  },
} as const;

function Ask({
  person,
  value,
  children,
}: {
  person: OverseenMember;
  value: keyof typeof words;
  children?: ReactNode;
}) {
  const { label, submit, text } = words[value];
  return (
    <details className="border-line border-t pt-2">
      <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
        {label}
      </summary>
      <div className="grid gap-4 py-3">
        <p className="max-w-prose">{text}</p>
        {children}
        <ActionForm action={askEndAction} submit={submit} about={person.name}>
          <input type="hidden" name="member" value={person.id} />
          <input type="hidden" name="value" value={value} />
          <TextAreaField
            label="Reason"
            hint="The President reads this."
            name="reason"
            minLength={5}
            maxLength={1000}
            required
          />
        </ActionForm>
      </div>
    </details>
  );
}

export function MemberRecord({ person }: { person: OverseenMember }) {
  const { global } = person;
  const open = person.requests.filter((request) => request.open);
  const settled = person.requests.filter((request) => !request.open);
  return (
    <div className="gap-stack grid">
      {person.joinedTo && (
        <Alert tone="info" title="This record was joined to another">
          It is kept as history.{' '}
          <Link
            href={`/admin/dashboard/members?item=${person.joinedTo.id.toUpperCase()}`}
            className="text-indigo font-semibold underline"
          >
            Open the record of {person.joinedTo.name}
          </Link>
        </Alert>
      )}
      {person.isOwn && (
        <Alert tone="info" title="This is your own record. Others must change it." />
      )}

      <Card title="Record">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Chapter ID">{person.chapterId ?? 'None yet'}</Fact>
          <Fact label="Record number">{recordNumber(person.id)}</Fact>
          <Fact label="Status">
            <Chip tone={statusTones[person.status]}>{chapterStatusNames[person.status]}</Chip>
          </Fact>
          <Fact label="Latest membership period">
            {person.term
              ? `${day(person.term.startsOn)} to ${day(person.term.endsOn)}`
              : 'None recorded'}
          </Fact>
          <Fact label="Invoices">
            {person.billing ? billingNames[person.billing] : 'Not invoiced'}
          </Fact>
          <Fact label="ICF Global status">
            {globalStatusNames[global.status]}
            {global.validUntil && `, until ${day(global.validUntil)}`}
          </Fact>
          <Fact label="ICF Global ID">{global.id ?? 'None verified'}</Fact>
          <Fact label="Verified credential">
            {person.credentials.length
              ? person.credentials
                  .map(
                    ({ credential, validUntil }) =>
                      `${credentials[credential as keyof typeof credentials] ?? credential}${validUntil ? `, until ${day(validUntil)}` : ''}`,
                  )
                  .join('; ')
              : 'None'}
          </Fact>
          <Fact label="Contact email">{person.contactEmail ?? 'None'}</Fact>
          <Fact label="Sign-in account">{person.accountEmail ?? 'None'}</Fact>
          {person.accountEmail && (
            <Fact label="What the member can open">{opens[person.standing]}</Fact>
          )}
        </dl>
      </Card>

      {open.map((request) => (
        <Card
          key={request.id}
          title="Waiting for the President"
          status={
            request.holds.length ? (
              <Chip tone="warning">Held</Chip>
            ) : (
              <Chip tone="info">Waiting</Chip>
            )
          }
        >
          <div className="grid gap-5">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <Fact label="Now">{valueWords(request.kind, request.oldValue)}</Fact>
              <Fact label="Would become">{valueWords(request.kind, request.value)}</Fact>
              <Fact label="Asked by">
                {request.askedBy}, {formatTime(request.askedAt)}
              </Fact>
              <Fact label="Reason">{request.reason}</Fact>
            </dl>
            {request.hasFile && (
              <p className="text-muted">
                Membership added a document for the President. You do not see it here.
              </p>
            )}
            {request.holds.length > 0 && (
              <Alert tone="warning" title="Held. It cannot be approved for now.">
                <ul className="list-disc pl-5">
                  {request.holds.map((hold) => (
                    <li key={hold}>{holdWords[hold] ?? hold}</li>
                  ))}
                </ul>
              </Alert>
            )}
            {request.canWithdraw && (
              <ActionForm action={withdrawAction} submit="Withdraw the request" variant="secondary">
                <input type="hidden" name="request" value={request.id} />
              </ActionForm>
            )}
          </div>
        </Card>
      ))}

      {person.mayAsk.length > 0 && (
        <Card title="Suspend or close">
          {statusChangesOpen() ? (
            <>
              <p className="mb-3">Nothing changes until the President agrees.</p>
              {person.mayAsk.map((step) => (
                <Ask key={step} person={person} value={step}>
                  {step === 'closed' && (
                    <Alert tone="warning" title="A closed membership cannot be opened again">
                      {person.mayAsk.includes('suspended') &&
                        'If you are not sure, ask for a suspension instead.'}
                    </Alert>
                  )}
                </Ask>
              ))}
            </>
          ) : (
            <p>This is not open yet. ICF Nigeria has not approved the rules.</p>
          )}
        </Card>
      )}

      {settled.length > 0 && (
        <Card title="Earlier requests">
          <SettledRequests requests={settled} />
        </Card>
      )}

      <Card title="History of the membership">
        {person.history.length === 0 ? (
          <p>Nothing recorded.</p>
        ) : (
          <ol className="divide-line divide-y">
            {person.history.map((event) => (
              <li key={event.id} className="grid gap-1 py-3">
                <p className="text-ink font-semibold">{chapterStatusNames[event.status]}</p>
                <p className="text-muted text-sm">
                  {formatTime(event.at)}
                  {event.by && `, ${event.by}`}
                </p>
                <p className="wrap-anywhere">{event.reason}</p>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
