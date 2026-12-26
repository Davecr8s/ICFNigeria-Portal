import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import {
  countsWords,
  eventProblems,
  lengthOf,
  matchProblems,
  requestNames,
  requestTones,
  resultNames,
  resultTones,
  setAsideNames,
} from '@/app/event-words';
import { UploadForm } from '@/app/files/upload-form';
import { formatTime, timeRange } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  attendanceOpen,
  certificatesOpen,
  creditOpen,
  eligibilityOpen,
  getEligibility,
  getMatching,
  listDesigns,
  listOwnFiles,
  listRules,
  type Eligibility,
  type RowGroup,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { LinkedDecisions } from '../../../linked-decisions';
import {
  askExceptionAction,
  matchReportAction,
  reviewRowsAction,
  sendListAction,
  setEventRuleAction,
  withdrawExceptionAction,
  withdrawListAction,
} from '../events/actions';
import { CertificatesClosed, EligibilityClosed, Reason } from '../events/parts';

const path = '/staff/education/results';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';
/** Longer lists are settled in parts, so that the page stays usable. */
const shown = 25;

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const { event: chosen, row: corrected, person } = await searchParams;
  const db = getDatabase();
  const found = typeof chosen === 'string' ? await getEligibility(db, actor, chosen) : null;
  if (!found)
    return (
      <>
        <p>
          <Link href="/staff/education/attendance" className={link}>
            All events
          </Link>
        </p>
        <h1 className="text-title">{labelOf(path)}</h1>
        <PageState kind="empty" title="Choose an event that has begun" />
      </>
    );
  const { event, rule, people, lists } = found;
  const groups = (await getMatching(db, actor, event.id)) ?? [];
  const open = groups.filter((group) => group.open);
  const settled = groups.filter((group) => !group.open);
  const canReview = attendanceOpen() && !found.live;
  const correcting = canReview ? settled.find((group) => group.id === corrected) : undefined;
  const excepting = people.find((one) => one.id === person && one.result === 'too_short');
  const here = `${path}?event=${event.id}`;
  const hidden = <input type="hidden" name="event" value={event.id} />;
  const mayCredit = creditOpen() && decide(actor, 'certificate:credit') === 'allowed';
  const listed = people.filter((one) => ['eligible', 'exception'].includes(one.result)).length;
  return (
    <>
      <p>
        <Link href={`/staff/education/attendance?event=${event.id}`} className={link}>
          Back to the attendance report
        </Link>
      </p>
      <h1 className="text-title wrap-anywhere">Results: {event.title}</h1>
      <p>{timeRange(event.startsAt, event.endsAt, 'Africa/Lagos')} (Lagos time)</p>
      <EligibilityClosed />
      <LinkedDecisions actor={actor} kind="event" id={event.id} />
      {found.live && (
        <Alert tone="info" title="A list was sent, so nothing here can change">
          Withdraw it below if something is wrong. An approved list cannot be withdrawn.
        </Alert>
      )}
      {!found.report && <PageState kind="empty" title={eventProblems.no_report} />}
      {found.report && found.report.leftOut > 0 && (
        <Alert tone="warning" title={`Rows left out of the report: ${found.report.leftOut}`}>
          They could not be read, so someone may have attended longer than shown here.
        </Alert>
      )}

      {open.length > 0 && (
        <section aria-label="Rows that need an answer" className="grid gap-4">
          <h2 className="text-heading">1. Rows that need an answer: {found.openRows}</h2>
          <p className="max-w-prose">
            The portal matches only an exact registration number or email address. A name alone is
            never enough. Rows of the same person are answered together.
          </p>
          {canReview && (
            <ActionForm
              action={matchReportAction}
              submit="Look for certain matches again"
              variant="secondary"
            >
              {hidden}
            </ActionForm>
          )}
          {open.slice(0, shown).map((group) => (
            <Card
              key={group.id}
              level="h3"
              title={group.name || group.email || `Row ${group.numbers[0]}`}
              status={<Chip tone="warning">{matchProblems[group.problem ?? 'other_email']}</Chip>}
            >
              <Reported group={group} />
              {canReview && (
                <div className="mt-5">
                  <Answer group={group} people={people} event={event.id} />
                </div>
              )}
            </Card>
          ))}
          {open.length > shown && (
            <p>
              Showing {shown} of {open.length}. The others follow as you answer these.
            </p>
          )}
        </section>
      )}

      {correcting && (
        <Card title={`Correct ${correcting.name || correcting.email || 'this row'}`}>
          <div className="grid gap-5">
            <Reported group={correcting} />
            <Table
              caption="Answers so far"
              rows={correcting.history}
              rowKey={(row) => row.id}
              empty="None"
              columns={[
                {
                  header: 'Answer',
                  cell: (row) =>
                    row.outcome === 'matched'
                      ? (row.place ?? 'Matched')
                      : setAsideNames[row.outcome],
                },
                { header: 'Why', cell: (row) => row.reason },
                {
                  header: 'By',
                  cell: (row) =>
                    `${row.basis === 'person' ? row.by : 'The portal'}, ${formatTime(row.at)}`,
                },
              ]}
            />
            <Answer group={correcting} people={people} event={event.id} />
          </div>
        </Card>
      )}
      {settled.length > 0 && (
        <details open={correcting !== undefined}>
          <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
            Rows with an answer: {settled.length}
          </summary>
          <Table
            caption="Rows with an answer"
            rows={settled.slice(0, 200)}
            rowKey={(row) => row.id}
            empty="None"
            columns={[
              { header: 'In the report', cell: (row) => row.name || row.email || 'No name' },
              { header: 'Rows', cell: (row) => row.numbers.join(', ') },
              {
                header: 'Belongs to',
                cell: (row) => row.place ?? (row.setAside ? setAsideNames[row.setAside] : ''),
              },
              { header: 'Why', cell: (row) => row.history.at(-1)?.reason ?? 'Not recorded' },
              {
                header: 'Wrong?',
                cell: (row) =>
                  canReview ? (
                    <Link href={`${here}&row=${row.id}`} className={link}>
                      Correct it
                      <span className="sr-only"> for {row.name || row.email}</span>
                    </Link>
                  ) : (
                    'Closed'
                  ),
              },
            ]}
          />
        </details>
      )}

      <h2 className="text-heading">2. Who qualifies</h2>
      {rule ? (
        <p>
          {rule.name}, version {rule.version}: at least {rule.minutes} minutes. {countsWords(rule)}.
          Overlapping joins count once.
        </p>
      ) : (
        <Alert tone="info" title={eventProblems.no_rule}>
          Nobody can qualify without one. Times are counted between the planned start and end.
        </Alert>
      )}
      {!rule && found.canSetRule && !found.live && eligibilityOpen() && (
        <GiveRule event={event.id} rules={await listRules(db, actor)} />
      )}
      {excepting && !found.live && eligibilityOpen() && (
        <Card title={`Ask for an exception for ${excepting.name}`}>
          {excepting.isSelf ? (
            <p>{eventProblems.own_attendance}</p>
          ) : (
            <ActionForm action={askExceptionAction} submit="Ask for the exception">
              {hidden}
              <input type="hidden" name="place" value={excepting.id} />
              <p>
                Attended {lengthOf(excepting.seconds)}. The approver sees this apart from the others
                and decides.
              </p>
              <Reason />
            </ActionForm>
          )}
        </Card>
      )}
      <Table
        caption="Everyone with a place"
        rows={people}
        rowKey={(row) => row.id}
        empty="Nobody registered"
        columns={[
          { header: 'Name', cell: (row) => row.name },
          {
            header: 'Chapter ID',
            cell: (row) => (row.isMember ? (row.chapterId ?? 'None yet') : 'Not a member'),
          },
          {
            header: 'Time that counts',
            cell: (row) =>
              row.joins
                ? `${lengthOf(row.seconds)}, joined ${row.joins === 1 ? 'once' : `${row.joins} times`}`
                : 'None',
          },
          {
            header: 'First joined',
            cell: (row) =>
              !row.joins
                ? row.result === 'absent'
                  ? 'Never'
                  : 'Not known'
                : row.lateMinutes
                  ? `${row.lateMinutes} min after the start`
                  : 'On time',
          },
          {
            header: 'Result',
            cell: (row) => (
              <div className="grid justify-items-start gap-2">
                <Chip tone={resultTones[row.result]}>{resultNames[row.result]}</Chip>
                {row.exception && <span>{row.exception.reason}</span>}
                {!found.live && eligibilityOpen() && row.result === 'too_short' && (
                  <Link href={`${here}&person=${row.id}`} className={link}>
                    Ask for an exception
                    <span className="sr-only"> for {row.name}</span>
                  </Link>
                )}
                {!found.live && row.exception && (
                  <ActionForm
                    action={withdrawExceptionAction}
                    submit="Take it back"
                    about={`the exception for ${row.name}`}
                    variant="secondary"
                  >
                    {hidden}
                    <input type="hidden" name="exception" value={row.exception.id} />
                  </ActionForm>
                )}
              </div>
            ),
          },
        ]}
      />
      <p>Having registered is never enough to qualify. This is not a claim about CCE credit.</p>

      <h2 className="text-heading">3. Approval</h2>
      {rule && found.report && !found.live && eligibilityOpen() && (
        <Send
          event={event}
          openRows={found.openRows}
          listed={listed}
          seen={found.seen}
          designs={certificatesOpen() ? await listDesigns(db, actor) : null}
          proofs={mayCredit ? await listOwnFiles(db, actor, 'credit_evidence') : null}
        />
      )}
      <CertificatesClosed />
      <Lists lists={lists} />
      {lists.some((list) => list.state === 'approved') && (
        <p>
          <Link href={`/staff/education/certificates?event=${event.id}`} className={link}>
            Certificates of this event
          </Link>
        </p>
      )}
    </>
  );
}

const Reported = ({ group }: { group: RowGroup }) => (
  <div className="grid gap-3">
    <p className="wrap-anywhere">
      {group.numbers.length === 1 ? 'Row' : 'Rows'} {group.numbers.join(', ')}. Name:{' '}
      {group.name || 'none'}. Email: {group.email || 'none'}.
      {group.registrantId && ` Registration number: ${group.registrantId}.`}
    </p>
    <ul className="grid gap-1">
      {group.joins.slice(0, 10).map((join, index) => (
        <li key={index}>
          {formatTime(join.joinedAt)} to {formatTime(join.leftAt)} (Lagos time)
        </li>
      ))}
      {group.joins.length > 10 && <li>And {group.joins.length - 10} more</li>}
    </ul>
  </div>
);

function Answer({
  group,
  people,
  event,
}: {
  group: RowGroup;
  people: Eligibility['people'];
  event: string;
}) {
  const suggested = people.filter((one) => group.suggestions.includes(one.id));
  const others = people.filter((one) => !group.suggestions.includes(one.id));
  const options = (rows: typeof people) =>
    rows.map((one) => (
      <option key={one.id} value={`place:${one.id}`}>
        {one.name}, {one.email}
      </option>
    ));
  return (
    <ActionForm
      action={reviewRowsAction}
      submit="Record the answer"
      about={`for ${group.name || group.email || `row ${group.numbers[0]}`}`}
    >
      <input type="hidden" name="event" value={event} />
      <input type="hidden" name="rows" value={group.rows} />
      <input type="hidden" name="seen" value={group.seen} />
      <SelectField label="Who is this?" name="owner" defaultValue="" required>
        <option value="" disabled>
          Choose
        </option>
        {suggested.length > 0 && (
          <optgroup label="Perhaps, by name or another address">{options(suggested)}</optgroup>
        )}
        <optgroup label="Nobody on the list">
          {Object.entries(setAsideNames).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </optgroup>
        {others.length > 0 && <optgroup label="Everyone with a place">{options(others)}</optgroup>}
      </SelectField>
      <Reason label="How you know" hint="Such as: confirmed by phone on 3 March." />
    </ActionForm>
  );
}

function GiveRule({
  event,
  rules,
}: {
  event: string;
  rules: Awaited<ReturnType<typeof listRules>>;
}) {
  return (
    <Card title="Give this event a rule">
      {rules.length === 0 ? (
        <p>
          There is no approved rule.{' '}
          <Link href="/staff/education/rules" className={link}>
            Ask for one
          </Link>
        </p>
      ) : (
        <ActionForm action={setEventRuleAction} submit="Use this rule">
          <input type="hidden" name="event" value={event} />
          <p>An event keeps its rule for good.</p>
          <SelectField label="Rule" name="rule" defaultValue="" required>
            <option value="" disabled>
              Choose
            </option>
            {rules.map((rule) => (
              <option key={rule.id} value={rule.id}>
                {rule.name}, version {rule.version}: at least {rule.minutes} minutes
              </option>
            ))}
          </SelectField>
          <Reason />
        </ActionForm>
      )}
    </Card>
  );
}

function Send({
  event,
  openRows,
  listed,
  seen,
  designs,
  proofs,
}: {
  event: Eligibility['event'];
  openRows: number;
  listed: number;
  seen: string;
  /** Null while certificates are closed. */
  designs: Awaited<ReturnType<typeof listDesigns>> | null;
  /** Null for whoever may not enter credit. */
  proofs: Awaited<ReturnType<typeof listOwnFiles>> | null;
}) {
  const ready = proofs?.filter((file) => file.status === 'clean') ?? [];
  const problem = openRows
    ? eventProblems.rows_open
    : event.endsAt > new Date()
      ? eventProblems.not_over
      : listed === 0
        ? eventProblems.nobody
        : null;
  return (
    <Card title="Send the list for approval">
      {problem ? (
        <p>{problem}</p>
      ) : designs?.length === 0 ? (
        <p>
          There is no approved certificate design.{' '}
          <Link href="/staff/education/designs" className={link}>
            Ask for one
          </Link>
        </p>
      ) : (
        <div className="grid gap-6">
          <ActionForm action={sendListAction} submit="Send for approval">
            <input type="hidden" name="event" value={event.id} />
            <input type="hidden" name="seen" value={seen} />
            <p>
              People who qualify or have an exception: {listed}. The approver sees everyone, with
              their times.{' '}
              {designs
                ? 'An approval issues their certificates at once.'
                : 'An approval makes no certificate while certificates are closed.'}
            </p>
            {designs && (
              <SelectField label="Certificate design" name="design" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                {designs.map((design) => (
                  <option key={design.id} value={design.id}>
                    {design.name}, version {design.version}
                  </option>
                ))}
              </SelectField>
            )}
            {designs && proofs && <Credit proofs={ready} />}
            <Reason hint="What the approver should know." />
          </ActionForm>
          {designs && proofs && (
            <details>
              <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
                Add a proof for credit
              </summary>
              <p className="mb-4">Checked and ready: {ready.length}.</p>
              <UploadForm kind="credit_evidence" submit="Send the proof" />
            </details>
          )}
        </div>
      )}
    </Card>
  );
}

/** Everything empty means that the certificates say nothing about credit. */
const Credit = ({ proofs }: { proofs: Awaited<ReturnType<typeof listOwnFiles>> }) => (
  <details>
    <summary className="text-indigo min-h-11 cursor-pointer py-2 font-semibold underline">
      Credit, only if someone authorised it
    </summary>
    <div className="grid gap-4">
      <p>
        Fill in all four, or none. Left empty, the certificates say nothing about credit. The
        approver sees this apart from the list.
      </p>
      <Field label="Type of credit" name="creditType" maxLength={80} autoComplete="off" />
      <TextAreaField
        label="Exact words to print"
        hint="As they were authorised."
        name="creditWording"
        maxLength={300}
        rows={2}
      />
      <TextAreaField
        label="Who authorised it, and when"
        name="creditAuthority"
        maxLength={300}
        rows={2}
      />
      <SelectField label="Proof" hint="Add it below first." name="creditEvidence" defaultValue="">
        <option value="">None</option>
        {proofs.map((file) => (
          <option key={file.id} value={file.id}>
            {file.name}, added {formatTime(file.at)}
          </option>
        ))}
      </SelectField>
    </div>
  </details>
);

const Lists = ({ lists }: { lists: Eligibility['lists'] }) => (
  <Table
    caption="Lists that were sent"
    rows={lists}
    rowKey={(row) => row.id}
    empty="None yet"
    columns={[
      { header: 'Sent', cell: (row) => `${row.by}, ${formatTime(row.sentAt)}` },
      { header: 'People on it', numeric: true, cell: (row) => row.people },
      {
        header: 'Status',
        cell: (row) => (
          <div className="grid justify-items-start gap-2">
            <Chip tone={requestTones[row.state]}>{requestNames[row.state]}</Chip>
            {row.answer && <span>{row.answer}</span>}
            {row.state === 'waiting' && (
              <ActionForm action={withdrawListAction} submit="Withdraw" variant="secondary">
                <input type="hidden" name="list" value={row.id} />
              </ActionForm>
            )}
          </div>
        ),
      },
    ]}
  />
);
