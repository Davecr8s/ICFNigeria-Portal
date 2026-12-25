import Link from 'next/link';
import { activationHoldWords, invoiceHoldWords, renewalHoldWords } from '@/app/finance-words';
import { formatDate, formatTime } from '@/app/format';
import { formatMoney, type DuesOutlook } from '@/modules/finance';
import {
  chapterStatusNames,
  globalStatusNames,
  recordNumber,
  type ActivationHold,
  type RenewalHold,
  type ChapterStatus,
  type MemberView,
} from '@/modules/identity';
import { credentials } from '@/modules/membership';
import type { Actor } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Alert, Chip, type Tone } from '@/ui/status';
import { decideRequestAction, withdrawRequestAction } from './actions';
import { ChangeForms } from './change-forms';
import { billingNames } from './messages';
import { day, Fact, RequestCard, SettledRequests } from './request-card';

const path = '/staff/membership/members';
const link = 'text-indigo inline-block py-1 font-semibold underline';
export const statusTones: Record<ChapterStatus, Tone> = {
  pending: 'info',
  active: 'success',
  lapsed: 'warning',
  suspended: 'danger',
  closed: 'neutral',
};
const agreements: Record<string, string> = {
  global_id: 'ICF Global ID',
  email: 'email',
  phone: 'phone',
  linkedin: 'LinkedIn',
  name: 'name',
};
const accessWords = {
  current: 'Everything open to members',
  waiting: 'Own record, invoices and receipts',
  ended: 'Own record and past receipts only',
  none: 'Nothing',
} as const;
const hrefOf = (id: string) => `${path}?item=${id.toUpperCase()}`;

export function MemberDetail({
  person,
  actor,
  billing,
}: {
  person: MemberView;
  actor: Actor;
  billing: {
    dues: DuesOutlook[];
    activation: ActivationHold[] | null;
    renewal: RenewalHold[] | null;
  };
}) {
  const { global } = person;
  const open = person.requests.filter((request) => request.open);
  const settled = person.requests.filter((request) => !request.open);
  const joinedIds = new Set(person.joinedHere.map((merge) => merge.duplicateId));
  const term = person.terms[0];
  return (
    <div className="gap-stack grid">
      {person.joinedTo && (
        <Alert tone="info" title="This record was joined to another">
          It is kept as history and cannot be changed.{' '}
          <Link href={hrefOf(person.joinedTo.keptId)} className={link}>
            Open the record of {person.joinedTo.keptName}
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
          <Fact label="Chapter status">
            <Chip tone={statusTones[person.status]}>{chapterStatusNames[person.status]}</Chip>
          </Fact>
          <Fact label="Latest membership period">
            {term ? `${day(term.startsOn)} to ${day(term.endsOn)}` : 'None recorded'}
          </Fact>
          <Fact label="ICF Global status">
            {globalStatusNames[global.status]}
            {global.finding && (
              <span className="text-muted block text-sm">
                {global.finding.validUntil && `Until ${day(global.finding.validUntil)}. `}
                {global.finding.source}
                {global.finding.reportDate
                  ? `, dated ${day(global.finding.reportDate)}`
                  : `, recorded ${formatDate(global.finding.recordedAt)}`}
              </span>
            )}
          </Fact>
          <Fact label="ICF Global ID">
            {global.verified ?? 'None verified'}
            {!global.verified && global.claimed.length > 0 && (
              <span className="text-muted block text-sm">
                Claimed, not verified: {global.claimed.join(', ')}
              </span>
            )}
          </Fact>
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
          <Fact label="Billing status">
            {person.billing ? billingNames[person.billing] : 'Not invoiced'}
          </Fact>
          <Fact label="Contact email">{person.contactEmail ?? 'None'}</Fact>
          <Fact label="Sign-in account">
            {person.accountEmail ??
              (person.invite
                ? `Invited: ${person.invite.email}, until ${formatDate(person.invite.expiresAt)}`
                : 'None')}
            {person.newAddress && (
              <span className="text-muted block text-sm">
                Waiting for {person.newAddress.newEmail} to be confirmed, until{' '}
                {formatTime(person.newAddress.expiresAt)}
              </span>
            )}
          </Fact>
          {person.accountEmail && (
            <Fact label="What the member can open">{accessWords[person.standing]}</Fact>
          )}
        </dl>
      </Card>

      {open.length > 0 && (
        <section className="grid gap-4">
          <h2 className="text-heading">Waiting for a decision</h2>
          {open.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              level="h3"
              decide={decideRequestAction}
              withdraw={withdrawRequestAction}
            />
          ))}
        </section>
      )}

      {person.alike.length > 0 && (
        <Card title="May be the same person">
          <p className="mb-3">A reason to look. It proves nothing by itself.</p>
          <ul className="divide-line divide-y">
            {person.alike.map((row) => (
              <li key={row.id} className="grid gap-1 py-3">
                <Link href={hrefOf(row.id)} className={link}>
                  {row.name}
                </Link>
                <p className="text-muted text-sm">
                  {row.chapterId ?? `No Chapter ID, record ${recordNumber(row.id)}`}.{' '}
                  {chapterStatusNames[row.status]}. Same{' '}
                  {row.reasons.map((key) => agreements[key] ?? key).join(', ')}.
                </p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!person.joinedTo && !person.isOwn && (
        <Card title="Ask for a change">
          <p className="mb-3">Nothing changes until someone else approves.</p>
          <ChangeForms person={person} actor={actor} />
        </Card>
      )}

      {person.joinedHere.length > 0 && (
        <Card title="Records joined to this one">
          <ul className="divide-line divide-y">
            {person.joinedHere.map((merge) => (
              <li key={merge.duplicateId} className="py-3">
                <Link href={hrefOf(merge.duplicateId)} className={link}>
                  {merge.duplicateName}, record {recordNumber(merge.duplicateId)}
                </Link>
                <p className="text-muted text-sm">Joined {formatDate(merge.at)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Invoices">
        {person.invoices.length === 0 ? (
          <p>No invoices.</p>
        ) : (
          <ul className="divide-line divide-y">
            {person.invoices.map((row) => (
              <li
                key={row.reference}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <span className="wrap-anywhere">
                  {row.reference}
                  {row.period && `, ${row.period}`}
                  {joinedIds.has(row.memberId) && ' (joined record)'}
                </span>
                <span className="text-ink font-semibold">
                  {billingNames[row.status]}
                  {row.balanceMinor > 0n && `, ${formatMoney(row.balanceMinor, row.currency)} left`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!person.joinedTo && (
          <>
            <h3 className="text-ink mt-5 font-bold">Next dues invoice</h3>
            {billing.dues.map((one) => (
              <div key={one.year ?? 'none'} className="mt-2">
                <p>
                  {one.year && `Membership year ${one.year}: `}
                  {one.holds.length === 0
                    ? `Finance can issue it. Tier: ${one.tierName}.`
                    : 'Not possible now.'}
                </p>
                {one.holds.length > 0 && (
                  <ul className="list-disc pl-5">
                    {one.holds.map((hold) => (
                      <li key={hold}>{invoiceHoldWords[hold]}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </>
        )}
        {billing.renewal && (
          <>
            <h3 className="text-ink mt-5 font-bold">Renewal dues are settled, but not renewed</h3>
            <ul className="mt-2 list-disc pl-5">
              {billing.renewal.map((hold) => (
                <li key={hold}>{renewalHoldWords[hold]}</li>
              ))}
            </ul>
            {billing.renewal.length === 0 && <p>Nothing holds it. The portal renews it soon.</p>}
          </>
        )}
        {billing.activation && !person.joinedTo && (
          <>
            <h3 className="text-ink mt-5 font-bold">Still needed before activation</h3>
            <ul className="mt-2 list-disc pl-5">
              {billing.activation.map((hold) => (
                <li key={hold}>{activationHoldWords[hold]}</li>
              ))}
            </ul>
            {billing.activation.length === 0 && <p>Nothing. The portal activates it by itself.</p>}
          </>
        )}
      </Card>

      {settled.length > 0 && (
        <Card title="Earlier requests">
          <SettledRequests requests={settled} />
        </Card>
      )}

      <Card title="History">
        <ol className="divide-line divide-y">
          {person.history.map((event) => (
            <li key={event.key} className="grid gap-1 py-3">
              <p className="text-ink font-semibold wrap-anywhere">{event.what}</p>
              <p className="text-muted text-sm">
                {formatTime(event.at)}
                {event.by && `, ${event.by}`}
              </p>
              {event.detail && <p className="wrap-anywhere">{event.detail}</p>}
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
