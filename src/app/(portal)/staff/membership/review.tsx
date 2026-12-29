import Link from 'next/link';
import type { ReactNode } from 'react';
import { AnswerList } from '@/app/(portal)/application/answers';
import { ActionForm } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { activationHoldWords, invoiceHoldWords } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import type { DuesOutlook } from '@/modules/finance';
import type { ActivationHold } from '@/modules/identity';
import {
  documentKinds,
  statusName,
  type getApplicationForReview,
  type GlobalEvidence,
} from '@/modules/membership';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Checkbox, SelectField, TextAreaField } from '@/ui/field';
import { Alert, Chip, type Tone } from '@/ui/status';
import {
  assignAction,
  decideAction,
  requestInformationAction,
  reviewDocumentAction,
} from './actions';

type Review = NonNullable<Awaited<ReturnType<typeof getApplicationForReview>>>;

export const statusTones: Record<Review['status'], Tone> = {
  draft: 'neutral',
  submitted: 'info',
  information_requested: 'warning',
  approved: 'success',
  declined: 'neutral',
  withdrawn: 'neutral',
};
export const outcomes = {
  accepted: 'Accepted',
  unclear: 'Unclear',
  rejected: 'Not accepted',
} as const;
export const outcomeTones = {
  accepted: 'success',
  unclear: 'warning',
  rejected: 'danger',
} as const;
export const globalWords: Record<GlobalEvidence, [Tone, string]> = {
  not_claimed: ['neutral', 'Not claimed'],
  no_document: ['warning', 'Claimed, no document'],
  not_checked: ['info', 'Claimed, not checked'],
  accepted: ['success', 'Document accepted'],
  unclear: ['warning', 'Document unclear'],
  rejected: ['danger', 'Document not accepted'],
};
export const agreements: Record<string, string> = {
  global_id: 'ICF Global ID',
  email: 'email',
  phone: 'phone',
  linkedin: 'LinkedIn',
  name: 'name',
};
const link = 'text-indigo inline-block py-1 font-semibold underline';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted text-sm font-semibold">{label}</dt>
      <dd className="text-ink wrap-anywhere">{children}</dd>
    </div>
  );
}

function Reveal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details>
      <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
        {label}
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

/** What follows an approval, as the member record shows it. */
export type AfterApproval = { dues: DuesOutlook[]; activation: ActivationHold[] | null };

const Holds = ({ words }: { words: string[] }) =>
  words.length > 0 && (
    <ul className="list-disc pl-5">
      {words.map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  );

/** Everything a reviewer may see. Each form carries the version shown, so an old screen changes nothing. */
export function ApplicationReview({ item, next }: { item: Review; next: AfterApproval | null }) {
  const open = item.status === 'submitted' || item.status === 'information_requested';
  const waiting = item.status === 'submitted';
  const hidden = (
    <>
      <input type="hidden" name="reference" value={item.reference} />
      <input type="hidden" name="version" value={item.version} />
    </>
  );
  const [tone, words] = globalWords[item.globalEvidence];
  const reason = (id: string, label: string, hint: string) => (
    <TextAreaField
      id={id}
      label={label}
      hint={hint}
      name="reason"
      minLength={5}
      maxLength={1000}
      required
    />
  );

  return (
    <>
      <Card title={item.name}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Reference">{item.reference}</Fact>
          <Fact label="Status">
            <Chip tone={statusTones[item.status]}>{statusName(item.status)}</Chip>
          </Fact>
          <Fact label="Looked after by">{item.owner?.name ?? 'Nobody yet'}</Fact>
          <Fact label="ICF Global evidence">
            <Chip tone={tone}>{words}</Chip>
          </Fact>
          <Fact label="Email">{item.email}</Fact>
        </dl>
        {item.status === 'approved' && (
          <div className="mt-5">
            <Alert
              tone={item.held ? 'warning' : 'info'}
              title={item.held ? 'Held: no approved fees' : 'Approved'}
            >
              {item.held
                ? 'No invoice can be issued until ICF Nigeria approves its fees.'
                : 'Finance issues the invoice. The member record shows how far it is.'}{' '}
              Approval alone does not make this person a member.
            </Alert>
          </div>
        )}
      </Card>

      {item.memberId && next && (
        <Card
          title="Member record"
          action={
            <Link
              href={`/staff/membership/members?item=${item.memberId.toUpperCase()}`}
              className={buttonClass('secondary')}
            >
              Open the member record
            </Link>
          }
        >
          <h3 className="text-ink font-bold">Tier and dues</h3>
          {next.dues.map((one) => (
            <div key={one.year ?? 'none'} className="mt-2">
              <p>
                {one.year && `Membership year ${one.year}: `}
                {one.holds.length ? 'held.' : `tier ${one.tierName}.`}
              </p>
              <Holds words={one.holds.map((hold) => invoiceHoldWords[hold])} />
            </div>
          ))}
          {next.activation && next.activation.length > 0 && (
            <>
              <h3 className="text-ink mt-5 font-bold">Still needed before activation</h3>
              <Holds words={next.activation.map((hold) => activationHoldWords[hold])} />
            </>
          )}
        </Card>
      )}

      {item.matches.length > 0 && (
        <Card title="Possible duplicates">
          <p>
            These records share details with this application. That does not prove it is one person.
          </p>
          <ul className="divide-line mt-3 divide-y">
            {item.matches.map((match) => (
              <li key={match.id} className="py-3">
                <p className="text-ink font-semibold wrap-anywhere">
                  {match.member ? (
                    `${match.member}: member record, ${match.chapterStatus}${match.chapterId ? `, ${match.chapterId}` : ', no Chapter ID'}`
                  ) : (
                    <Link
                      href={`/staff/membership?item=${encodeURIComponent(match.otherReference ?? '')}`}
                      className={link}
                    >
                      {match.otherName}: application {match.otherReference}
                    </Link>
                  )}
                </p>
                <p>Same {match.reasons.map((name) => agreements[name] ?? name).join(', ')}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Answers">
        <h3 className="text-ink font-bold">About the applicant</h3>
        <AnswerList part="about" answers={item.answers} />
        <h3 className="text-ink mt-6 font-bold">Coaching</h3>
        <AnswerList part="coaching" answers={item.answers} />
        <h3 className="text-ink mt-6 font-bold">ICF Global and credential</h3>
        <AnswerList part="global" answers={item.answers} />
      </Card>

      <Card title="Documents">
        {item.documents.length === 0 && <p>No documents were sent.</p>}
        <ul className="divide-line divide-y">
          {item.documents.map((file) => (
            <li key={file.id} className="grid gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid min-w-0 justify-items-start gap-1">
                  <p className="text-ink font-semibold wrap-anywhere">{file.name}</p>
                  <p className="text-muted text-sm">
                    {documentKinds[file.kind as keyof typeof documentKinds] ?? 'Document'}
                  </p>
                  {file.review ? (
                    <>
                      <Chip tone={outcomeTones[file.review.outcome]}>
                        {outcomes[file.review.outcome]}
                      </Chip>
                      <p className="wrap-anywhere">{file.review.reason}</p>
                      <p className="text-muted text-sm">
                        {file.review.by}, {formatTime(file.review.at)}
                      </p>
                    </>
                  ) : (
                    <Chip tone="info">No finding yet</Chip>
                  )}
                </div>
                {!file.removedAt && file.status === 'clean' && (
                  <DownloadButton fileId={file.id} name={file.name} />
                )}
              </div>
              {waiting && item.canPrepare && (
                <Reveal label={`Record a finding for ${file.name}`}>
                  <ActionForm action={reviewDocumentAction} submit="Record finding">
                    {hidden}
                    <input type="hidden" name="evidence" value={file.evidenceId} />
                    <SelectField
                      id={`outcome-${file.id}`}
                      label="Finding"
                      name="outcome"
                      defaultValue=""
                      required
                    >
                      <option value="" disabled>
                        Choose
                      </option>
                      {Object.entries(outcomes).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </SelectField>
                    {reason(`finding-${file.id}`, 'Reason', 'Only Membership sees this.')}
                  </ActionForm>
                </Reveal>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {open && item.canPrepare && (
        <Card title="Who looks after this">
          <ActionForm
            key={item.owner?.id ?? 'none'}
            action={assignAction}
            submit="Save"
            variant="secondary"
          >
            {hidden}
            <SelectField label="Person" name="owner" defaultValue={item.owner?.id ?? ''}>
              <option value="">Nobody</option>
              {item.owner && !item.team.some(({ id }) => id === item.owner!.id) && (
                <option value={item.owner.id} disabled>
                  {item.owner.name} (no longer in Membership)
                </option>
              )}
              {item.team.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          </ActionForm>
        </Card>
      )}

      {waiting && item.canPrepare && (
        <Card title="Ask for more information">
          <ActionForm action={requestInformationAction} submit="Send to the applicant">
            {hidden}
            {reason('request', 'What is needed', 'The applicant sees these words.')}
          </ActionForm>
        </Card>
      )}
      {item.status === 'information_requested' && (
        <Card title="Waiting for the applicant">
          <p>
            You see the version they last sent. Their changes appear when they send their reply.
          </p>
        </Card>
      )}

      {open && (
        <Card title="Decision">
          {!item.canDecide ? (
            <p>Only the Membership Director can approve or decline.</p>
          ) : (
            <div className="grid gap-4">
              <p>
                An approval does not make anyone a member. Membership starts only after a confirmed
                payment.
              </p>
              {waiting && !item.evidenceComplete && (
                <Alert tone="warning" title="Not ready to approve">
                  Record a finding for every document. A claim also needs at least one accepted
                  document.
                </Alert>
              )}
              <ActionForm action={decideAction} submit="Record decision">
                {hidden}
                <SelectField label="Decision" name="decision" defaultValue="" required>
                  <option value="" disabled>
                    Choose
                  </option>
                  {waiting && item.evidenceComplete && <option value="approve">Approve</option>}
                  <option value="decline">Decline</option>
                </SelectField>
                {reason(
                  'decision-reason',
                  'Reason',
                  'Kept on record. The applicant does not see it.',
                )}
                {waiting && item.matches.length > 0 && (
                  <Checkbox
                    name="duplicatesChecked"
                    label="I have checked the possible duplicates. This is a different person. Needed to approve."
                  />
                )}
              </ActionForm>
            </div>
          )}
        </Card>
      )}

      <Card title="History">
        <ol className="border-line grid gap-4 border-l-2 pl-4">
          {item.history.map((entry, index) => (
            <li key={index}>
              <p className="text-ink font-semibold">
                {entry.status === 'submitted' ? 'Sent by the applicant' : statusName(entry.status)}
              </p>
              {entry.reason && <p className="wrap-anywhere">{entry.reason}</p>}
              <p className="text-muted text-sm">
                {entry.by}, {formatTime(entry.at)}
              </p>
            </li>
          ))}
        </ol>
        {item.versions.some((version) => version.note) || item.versions.length > 1 ? (
          <div className="mt-5 grid gap-2">
            {item.versions.map((version, index) => (
              <Reveal
                key={version.id}
                label={`Version ${version.version}${index === 0 ? ' (latest)' : ''}, ${formatTime(version.sentAt)}`}
              >
                {version.note && (
                  <p className="mb-3 wrap-anywhere whitespace-pre-line">
                    <strong>Message:</strong> {version.note}
                  </p>
                )}
                <AnswerList part="about" answers={version.answers} />
                <AnswerList part="coaching" answers={version.answers} />
                <AnswerList part="global" answers={version.answers} />
              </Reveal>
            ))}
          </div>
        ) : null}
      </Card>
    </>
  );
}
