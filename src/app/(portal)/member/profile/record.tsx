import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm } from '@/app/action-form';
import { UploadForm } from '@/app/files/upload-form';
import { formatDate } from '@/app/format';
import { chapterStatusNames, globalStatusNames, type getOwnRecord } from '@/modules/identity';
import { credentials } from '@/modules/membership';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';
import { Alert, Chip, type Tone } from '@/ui/status';
import {
  CredentialFields,
  GlobalIdFields,
  NameField,
} from '../../staff/membership/members/change-forms';
import { billingNames } from '../../staff/membership/members/messages';
import { day, Fact, valueWords } from '../../staff/membership/members/request-card';
import { requestOwnChangeAction, withdrawOwnRequestAction } from './actions';

type Own = NonNullable<Awaited<ReturnType<typeof getOwnRecord>>>;

const tones: Record<Own['status'], Tone> = {
  pending: 'info',
  active: 'success',
  lapsed: 'warning',
  suspended: 'danger',
  closed: 'neutral',
};
const kinds: Record<string, string> = {
  global_id: 'ICF Global ID',
  credential: 'Credential',
  full_name: 'Name',
};

export function OwnRecord({ record }: { record: Own }) {
  const waiting = new Set(record.requests.filter((r) => r.open).map((r) => r.kind));
  const form = (kind: 'global_id' | 'credential' | 'full_name', label: string, fields: ReactNode) =>
    !waiting.has(kind) && (
      <details className="border-line border-t pt-2">
        <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
          {label}
        </summary>
        <div className="py-3">
          <UploadForm
            kind="credential"
            attach={requestOwnChangeAction}
            submit="Send to Membership"
            added="Sent. Membership will look at it."
          >
            <input type="hidden" name="kind" value={kind} />
            {fields}
            <TextAreaField label="Reason" name="reason" minLength={5} maxLength={1000} required />
          </UploadForm>
        </div>
      </details>
    );
  return (
    <>
      <Card
        title="Your membership record"
        status={<Chip tone={tones[record.status]}>{chapterStatusNames[record.status]}</Chip>}
      >
        <div className="grid gap-5">
          {record.standing === 'ended' && (
            <Alert
              tone="warning"
              title={`Your membership is ${chapterStatusNames[record.status].toLowerCase()}`}
            >
              You can still see your own record. Contact ICF Nigeria Membership if you have
              questions.
            </Alert>
          )}
          <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <Fact label="Name on the record">{record.name}</Fact>
            <Fact label="Chapter ID">{record.chapterId ?? 'None yet'}</Fact>
            <Fact label="Chapter status">{chapterStatusNames[record.status]}</Fact>
            <Fact label="ICF Global ID">{record.global.verified ?? 'None verified'}</Fact>
            <Fact label="ICF Global status">
              {globalStatusNames[record.global.status]}
              {record.global.validUntil && `, until ${day(record.global.validUntil)}`}
              {record.global.reportDate && (
                <span className="text-muted block text-sm">
                  From evidence dated {day(record.global.reportDate)}
                </span>
              )}
            </Fact>
            <Fact label="Verified credential">
              {record.credentials.length
                ? record.credentials
                    .map(
                      ({ credential, validUntil }) =>
                        `${credentials[credential as keyof typeof credentials] ?? credential}${validUntil ? `, until ${day(validUntil)}` : ''}`,
                    )
                    .join('; ')
                : 'None'}
            </Fact>
            {record.billing && (
              <Fact label="Billing status">
                {record.billing.status ? billingNames[record.billing.status] : 'Not invoiced'}
              </Fact>
            )}
          </dl>
        </div>
      </Card>

      <div id="corrections" className="scroll-mt-4">
        <Card title="Ask to correct your record">
          <p className="mb-3 max-w-prose">
            Send a document that shows the change. Membership checks it first, and your record stays
            as it is until then. Your Chapter ID never changes.
          </p>
          <p className="mb-3 max-w-prose">
            Tiers and eligibility cannot be changed here until ICF Nigeria approves its rules. To
            report a mistake in them, use{' '}
            <Link href="/account/privacy" className="text-indigo font-semibold underline">
              Your privacy
            </Link>
            .
          </p>
          {form('global_id', 'Add, change or renew your ICF Global ID', <GlobalIdFields />)}
          {form('credential', 'Change your credential', <CredentialFields />)}
          {form('full_name', 'Correct your name', <NameField />)}
          {record.requests.length > 0 && (
            <>
              <h3 className="text-ink mt-5 font-bold">Your requests</h3>
              <ul className="divide-line divide-y">
                {record.requests.map((request) => (
                  <li key={request.id} className="grid justify-items-start gap-2 py-3">
                    <p className="text-ink wrap-anywhere">
                      {kinds[request.kind]}: {valueWords(request.kind, request.value)}
                    </p>
                    <p className="text-muted text-sm">
                      Sent {formatDate(request.askedAt)}.{' '}
                      {request.open
                        ? 'Waiting for Membership.'
                        : request.withdrawn
                          ? 'You withdrew it.'
                          : request.decision === 'approved'
                            ? 'Approved.'
                            : 'Not approved.'}
                    </p>
                    {request.reason && <p className="wrap-anywhere">{request.reason}</p>}
                    {request.open && (
                      <ActionForm
                        action={withdrawOwnRequestAction}
                        submit="Withdraw"
                        about={kinds[request.kind]}
                        variant="secondary"
                      >
                        <input type="hidden" name="request" value={request.id} />
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
