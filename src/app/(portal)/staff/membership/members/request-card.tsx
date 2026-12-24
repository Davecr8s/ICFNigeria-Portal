import type { ReactNode } from 'react';
import { ActionForm, type FormState } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate, formatTime } from '@/app/format';
import { chapterStatusNames, type RequestView } from '@/modules/identity';
import { credentials } from '@/modules/membership';
import { Card } from '@/ui/card';
import { SelectField, TextAreaField } from '@/ui/field';
import { Alert, Chip } from '@/ui/status';
import { basisNames, holdWords, kindNames } from './messages';

type Action = (state: FormState, form: FormData) => Promise<FormState>;

export const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));

export function Fact({
  label,
  wide = false,
  children,
}: {
  label: string;
  /** Uses the whole row, for long text. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-muted text-sm font-semibold">{label}</dt>
      <dd className="text-ink wrap-anywhere">{children}</dd>
    </div>
  );
}

export function valueWords(kind: RequestView['kind'], value: string | null) {
  if (!value) return 'None';
  if (kind === 'chapter_status')
    return chapterStatusNames[value as keyof typeof chapterStatusNames] ?? value;
  if (kind === 'credential') return credentials[value as keyof typeof credentials] ?? value;
  return value;
}

/** One request with the old and the new value side by side, what holds it, and the decision. */
export function RequestCard({
  request,
  decide,
  withdraw,
  level = 'h2',
}: {
  request: RequestView;
  decide: Action;
  withdraw: Action;
  /** Use h3 when the card sits under another heading. */
  level?: 'h2' | 'h3';
}) {
  const hidden = (
    <>
      <input type="hidden" name="request" value={request.id} />
      <input type="hidden" name="member" value={request.memberId} />
    </>
  );
  const held = request.holds.length > 0;
  const compares = !['merge', 'link_account'].includes(request.kind);
  return (
    <Card
      title={kindNames[request.kind]}
      level={level}
      status={held ? <Chip tone="warning">Held</Chip> : <Chip tone="info">Waiting</Chip>}
    >
      <div className="grid gap-5">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Member">
            {request.memberName}
            {request.chapterId && `, ${request.chapterId}`}
          </Fact>
          {request.kind === 'merge' && (
            <>
              <Fact label="Record that would be joined and closed">
                {request.otherName}, record {request.otherId!.slice(0, 8).toUpperCase()}
              </Fact>
              <Fact label="What shows that it is one person">{basisNames[request.basis!]}</Fact>
            </>
          )}
          {request.kind === 'link_account' && <Fact label="Account">{request.value}</Fact>}
          {compares && (
            <>
              <Fact label="Now">{valueWords(request.kind, request.oldValue)}</Fact>
              <Fact label="Would become">{valueWords(request.kind, request.value)}</Fact>
            </>
          )}
          {request.evidenceOn && (
            <Fact label="Date of the evidence">{day(request.evidenceOn)}</Fact>
          )}
          {(request.validUntil || request.kind === 'global_id') && (
            <Fact label="Valid until">
              {request.validUntil
                ? day(request.validUntil)
                : 'Not shown. The status will be Unclear.'}
            </Fact>
          )}
          <Fact label="Asked by">
            {request.askedBy}
            {request.byMember && ' (the member)'}, {formatTime(request.askedAt)}
          </Fact>
          <Fact label="Reason">{request.reason}</Fact>
        </dl>
        {request.file &&
          (request.file.status === 'clean' ? (
            <DownloadButton fileId={request.file.id} name={request.file.name} />
          ) : (
            <p>
              {request.file.name}:{' '}
              {request.file.status === 'rejected' ? 'not accepted' : 'being checked'}.
            </p>
          ))}
        {!request.file && <p className="text-muted">No document was added.</p>}
        {held && (
          <Alert tone="warning" title="Held. It cannot be approved for now.">
            <ul className="list-disc pl-5">
              {request.holds.map((hold) => (
                <li key={hold}>{holdWords[hold] ?? hold}</li>
              ))}
            </ul>
          </Alert>
        )}
        {request.canDecide && (
          <ActionForm action={decide} submit="Record the decision" about={kindNames[request.kind]}>
            {hidden}
            <SelectField label="Decision" name="decision" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              {!held && <option value="approved">Approve</option>}
              <option value="returned">Do not approve</option>
            </SelectField>
            <TextAreaField
              label="Reason"
              hint={request.byMember ? 'The member will read this.' : undefined}
              name="reason"
              minLength={5}
              maxLength={1000}
              required
            />
          </ActionForm>
        )}
        {!request.canDecide && !request.blockedBy && (
          <p className="text-muted">
            The {request.kind === 'chapter_status' ? 'President' : 'Membership Director'} decides.
          </p>
        )}
        {request.blockedBy === 'own_request' && (
          <p className="text-muted">You asked for this, so someone else must decide.</p>
        )}
        {request.blockedBy === 'own_record' && (
          <p className="text-muted">This is about your own record, so someone else must decide.</p>
        )}
        {request.canWithdraw && (
          <ActionForm
            action={withdraw}
            submit="Withdraw"
            about={kindNames[request.kind]}
            variant="secondary"
          >
            {hidden}
          </ActionForm>
        )}
      </div>
    </Card>
  );
}

/** Requests that are settled, newest first. */
export function SettledRequests({ requests }: { requests: RequestView[] }) {
  return (
    <ul className="divide-line divide-y">
      {requests.map((request) => (
        <li key={request.id} className="grid gap-1 py-3">
          <p className="text-ink font-semibold wrap-anywhere">
            {kindNames[request.kind]}
            {request.value && `: ${valueWords(request.kind, request.value)}`}
          </p>
          <p className="text-muted text-sm">
            {request.memberName}. Asked by {request.askedBy}, {formatDate(request.askedAt)}.{' '}
            {request.withdrawnAt
              ? 'Withdrawn.'
              : `${request.decision === 'approved' ? 'Approved' : 'Not approved'} by ${request.decidedBy}${request.decidedAt ? `, ${formatDate(request.decidedAt)}` : ''}.`}
          </p>
          <p className="wrap-anywhere">{request.reason}</p>
          {request.decisionReason && (
            <p className="wrap-anywhere">Decision: {request.decisionReason}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
