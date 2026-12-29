import Link from 'next/link';
import {
  agreements,
  globalWords,
  outcomes,
  outcomeTones,
  statusTones,
} from '@/app/(portal)/staff/membership/review';
import { Fact } from '@/app/(portal)/staff/membership/members/request-card';
import { ActionForm } from '@/app/action-form';
import { formatTime } from '@/app/format';
import {
  countryName,
  credentials,
  documentKinds,
  statusName,
  type OverseenApplication,
} from '@/modules/membership';
import { Card } from '@/ui/card';
import { Checkbox, Field, TextAreaField } from '@/ui/field';
import { Alert, Chip } from '@/ui/status';
import { approveAction, confirmAction } from './actions';

const path = '/admin/dashboard/applications';
const link = 'text-indigo font-semibold underline underline-offset-4';

/** Without the phone and birthday that the portal's own list of answers has a line for. */
const answerLines = (answers: OverseenApplication['answers']) => [
  ['Full name', answers.fullName],
  ['Other names', answers.otherNames],
  ['City or town', answers.city],
  ['Country', answers.country && countryName(answers.country)],
  ['Coaching niche', answers.niche],
  ['LinkedIn', answers.linkedin],
  ['ICF credential (claimed)', credentials[answers.credential as keyof typeof credentials]],
  [
    'ICF Global member (claimed)',
    answers.globalMember && (answers.globalMember === 'yes' ? 'Yes' : 'No'),
  ],
  ['ICF Global ID (claimed)', answers.globalId],
];

export function ApplicationRecord({ item, ready }: { item: OverseenApplication; ready: boolean }) {
  const [tone, evidence] = globalWords[item.globalEvidence];
  return (
    <div className="gap-stack grid">
      <Card title="Application">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="Reference">{item.reference}</Fact>
          <Fact label="Status">
            <Chip tone={statusTones[item.status]}>{statusName(item.status)}</Chip>
          </Fact>
          <Fact label="Email">{item.email}</Fact>
          <Fact label="ICF Global evidence">
            <Chip tone={tone}>{evidence}</Chip>
          </Fact>
        </dl>
        {item.memberId && (
          <p className="mt-5">
            Approval alone does not make this person a member.{' '}
            <Link
              href={`/admin/dashboard/members?item=${item.memberId.toUpperCase()}`}
              className={link}
            >
              Open the member record
            </Link>
          </p>
        )}
      </Card>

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
                    `${match.member}: member record, ${match.chapterStatus}, ${match.chapterId ?? 'no Chapter ID'}`
                  ) : (
                    <Link
                      href={`${path}?item=${encodeURIComponent(match.otherReference ?? '')}`}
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
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {answerLines(item.answers).map(([label, value]) => (
            <Fact key={label} label={label!}>
              {value || 'Not given'}
            </Fact>
          ))}
        </dl>
      </Card>

      <Card title="Documents">
        <p className="max-w-prose">
          {item.documents.length === 0
            ? 'No documents were sent.'
            : 'Membership checks the documents. You see what it found, not the documents.'}
        </p>
        {item.documents.length > 0 && (
          <ul className="divide-line mt-3 divide-y">
            {item.documents.map(({ kind, review }, index) => (
              <li key={index} className="grid justify-items-start gap-1 py-3">
                <p className="text-ink font-semibold">
                  {documentKinds[kind as keyof typeof documentKinds] ?? 'Document'}
                </p>
                {review ? (
                  <>
                    <Chip tone={outcomeTones[review.outcome]}>{outcomes[review.outcome]}</Chip>
                    <p className="wrap-anywhere">{review.reason}</p>
                    <p className="text-muted text-sm">
                      {review.by}, {formatTime(review.at)}
                    </p>
                  </>
                ) : (
                  <Chip tone="info">No finding yet</Chip>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {item.status === 'submitted' && <Approve item={item} ready={ready} />}

      <Card title="History">
        <ol className="divide-line divide-y">
          {item.history.map((entry, index) => (
            <li key={index} className="grid gap-1 py-3">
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
      </Card>
    </div>
  );
}

function Approve({ item, ready }: { item: OverseenApplication; ready: boolean }) {
  if (item.isDirector)
    return (
      <Card title="Decision">
        <p>
          You are the Membership Director.{' '}
          <Link
            href={`/staff/membership?item=${encodeURIComponent(item.reference)}`}
            className={link}
          >
            Decide on the page of Membership
          </Link>
        </p>
      </Card>
    );
  return (
    <Card title="Approve while the Membership Director is away">
      <div className="grid gap-5">
        <p className="max-w-prose">
          {item.tellsDirector
            ? 'The Membership Director gets a message at once. '
            : 'Nobody is the Membership Director at the moment, so nobody gets a message. '}
          Only Membership can decline or ask for more information.
        </p>
        {!item.evidenceComplete ? (
          <Alert tone="warning" title="Not ready to approve">
            Membership must record a finding for every document. A claim also needs at least one
            accepted document.
          </Alert>
        ) : !ready ? (
          <>
            <p>First confirm that it is you. It lasts 10 minutes.</p>
            <ActionForm action={confirmAction} submit="Confirm">
              <Field
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
              <Field
                label="Code from your authenticator app"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
              />
            </ActionForm>
          </>
        ) : (
          <>
            <p className="max-w-prose">
              An approval does not make anyone a member. Membership starts only after a confirmed
              payment.
            </p>
            <ActionForm action={approveAction} submit="Approve the application" about={item.name}>
              <input type="hidden" name="reference" value={item.reference} />
              <input type="hidden" name="version" value={item.version} />
              <TextAreaField
                label="Why you approve"
                hint="Kept on record. The applicant does not see it."
                name="reason"
                minLength={5}
                maxLength={1000}
                required
              />
              <TextAreaField
                label="Why the Membership Director cannot decide"
                hint="Kept on record. The portal cannot check this."
                name="away"
                minLength={5}
                maxLength={1000}
                rows={2}
                required
              />
              {item.matches.length > 0 && (
                <Checkbox
                  name="duplicatesChecked"
                  label="I have checked the possible duplicates. This is a different person."
                  required
                />
              )}
            </ActionForm>
          </>
        )}
      </div>
    </Card>
  );
}
