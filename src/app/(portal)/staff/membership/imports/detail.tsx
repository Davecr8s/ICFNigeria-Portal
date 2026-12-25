import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionForm, type FormState } from '@/app/action-form';
import { DownloadButton } from '@/app/files/download-button';
import { formatDate, formatTime } from '@/app/format';
import {
  importPageSize,
  importSourceNames,
  importStatusNames,
  type getImport,
} from '@/modules/membership';
import { refusals } from '@/platform/files/kinds';
import { Button, buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { Alert, Chip, type Tone } from '@/ui/status';
import {
  agreementWords,
  confidenceNames,
  dateOrders,
  fileProblems,
  outcomeNames,
  resultNames,
  rowWords,
} from './messages';
import { MoneyCheck, StatedTotals } from './money';
import { Refresh } from './refresh';

type Action = (state: FormState, form: FormData) => Promise<FormState>;
/** Each workspace has its own, because each one checks access to its own page. */
export type ImportActions = Record<'match' | 'decide' | 'explain' | 'approve' | 'cancel', Action>;

type Item = NonNullable<Awaited<ReturnType<typeof getImport>>>;
type ImportedRow = Item['rows'][number];

export const statusTones: Record<Item['status'], Tone> = {
  uploaded: 'info',
  checking: 'info',
  failed: 'danger',
  review: 'warning',
  committed: 'success',
  cancelled: 'neutral',
};
const resultTones: Record<ImportedRow['result'], Tone> = {
  ready: 'success',
  no_change: 'neutral',
  duplicate: 'warning',
  conflict: 'warning',
  held: 'info',
  rejected: 'danger',
};
const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));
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
function Reason({ id, hint }: { id: string; hint?: string }) {
  return (
    <TextAreaField
      id={id}
      label="Reason"
      hint={hint}
      name="reason"
      minLength={5}
      maxLength={1000}
      required
    />
  );
}

/** Each form carries the version shown, so an old screen changes nothing. */
export function ImportDetail({
  item,
  page,
  path,
  actions,
}: {
  item: Item;
  page: number;
  path: '/staff/membership/imports' | '/staff/finance/history';
  actions: ImportActions;
}) {
  const { open } = item;
  const hidden = (
    <>
      <input type="hidden" name="reference" value={item.reference} />
      <input type="hidden" name="version" value={item.version} />
    </>
  );
  const listHref = (list: string, number = 1) =>
    `${path}?item=${item.reference}&list=${list}${number > 1 ? `&page=${number}` : ''}#rows`;
  const { totals } = item;
  const labels = Object.fromEntries(
    (item.matching?.fields ?? []).map(({ name, label }) => [name, label]),
  );
  const waiting =
    item.status === 'checking' || (item.status === 'uploaded' && item.file.status === 'pending');

  const columnsForm = item.matching && open && (
    <ActionForm
      key={item.version}
      action={actions.match}
      submit={item.columns ? 'Check again' : 'Check the file'}
      variant={item.columns ? 'secondary' : 'primary'}
    >
      {hidden}
      {item.matching.fields.map((field) => (
        <SelectField
          key={field.name}
          label={field.label}
          name={`column_${field.name}`}
          defaultValue={field.chosen}
          required={field.required}
        >
          <option value="">{field.required ? 'Choose' : 'Not in this file'}</option>
          {item.matching!.headings.map(({ heading, example }) => (
            <option key={heading} value={heading}>
              {heading}
              {example && ` (such as ${example})`}
            </option>
          ))}
        </SelectField>
      ))}
      {item.needsDates && (
        <SelectField
          label="Order of day and month"
          hint="Look at a date in the file. The portal never guesses."
          name="dateFormat"
          defaultValue={item.dateFormat ?? ''}
          required
        >
          <option value="" disabled>
            Choose
          </option>
          {Object.entries(dateOrders).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      )}
      {item.source === 'opening_balance' && (
        <SelectField
          label="A balance without a minus sign means"
          hint="Ask whoever made the list. The portal never guesses."
          name="positiveMeans"
          defaultValue={item.positiveMeans ?? ''}
          required
        >
          <option value="" disabled>
            Choose
          </option>
          <option value="owes">The member owes ICF Nigeria</option>
          <option value="credit">ICF Nigeria holds money for the member</option>
        </SelectField>
      )}
      {item.isMoney && !item.isInterim && (
        <Field
          label="Currency of every amount"
          hint="Only when the file has no currency column. A three-letter code, such as NGN."
          name="fileCurrency"
          maxLength={3}
          defaultValue={item.currency ?? ''}
        />
      )}
      {item.isMoney && <StatedTotals item={item} />}
    </ActionForm>
  );

  return (
    <>
      <Card
        title={importSourceNames[item.source]}
        status={<Chip tone={statusTones[item.status]}>{importStatusNames[item.status]}</Chip>}
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Version">{item.versionLabel}</Fact>
          <Fact label="Date of the file">{day(item.fileDate)}</Fact>
          <Fact label="Added by">
            {item.by}, {formatTime(item.createdAt)}
          </Fact>
          <Fact label="File">{item.file.name}</Fact>
          <Fact label="File fingerprint (SHA-256)">
            <span className="font-mono text-sm">{item.fileSha256}</span>
          </Fact>
          {item.approval && (
            <Fact label="Approved by">
              {item.approval.by}, {formatTime(item.approval.at)}
              <br />
              {item.approval.reason}
            </Fact>
          )}
        </dl>
        {item.report && (
          <dl className="mt-4">
            <Fact label="Result fingerprint (SHA-256)">
              <span className="font-mono text-sm">{item.report.resultSha256}</span>
              <span className="text-muted block text-sm">
                The same file, checked again against the same records, gives the same fingerprint.
                {item.report.emptyRows > 0 &&
                  ` Rows with only a printed number, not counted: ${item.report.emptyRows}.`}
              </span>
            </Fact>
          </dl>
        )}
        {item.canApprove && item.file.status === 'clean' && !item.file.removedAt && (
          <div className="mt-5">
            <DownloadButton fileId={item.file.id} name={item.file.name} />
          </div>
        )}
      </Card>

      {waiting && (
        <Card title={item.status === 'checking' ? 'Checking every row' : 'Checking the file'}>
          <p>This page updates by itself. No member record changes.</p>
          <Refresh />
        </Card>
      )}
      {item.file.status === 'rejected' && (
        <Alert tone="danger" title="The file was not accepted">
          {refusals[item.file.refusal as keyof typeof refusals] ?? refusals.unsafe} Cancel this
          import and send another file.
        </Alert>
      )}
      {(item.problem || item.unreadable) && (
        <Alert tone="danger" title="The file cannot be read">
          {fileProblems[item.problem ?? item.unreadable ?? '']} Cancel this import and send a
          corrected file.
        </Alert>
      )}
      {!totals && columnsForm && (
        <Card title="Which column is which?">
          <p className="mb-4">Columns you do not choose are not copied.</p>
          {columnsForm}
        </Card>
      )}

      {totals && (
        <Card title={`Totals: ${totals.rows} ${totals.rows === 1 ? 'row' : 'rows'} in the file`}>
          <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {totals.results.map(({ name, count }) => (
              <li key={name} className="flex items-center justify-between gap-4">
                <Link
                  href={listHref(name)}
                  aria-current={item.list === name ? 'true' : undefined}
                  className={link}
                >
                  {resultNames[name]}
                </Link>
                <span className="tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
          {item.source === 'global_report' && (
            <>
              <h3 className="text-ink mt-5 font-bold">Also in this report</h3>
              <ul className="mt-1 grid gap-1">
                <li className="flex items-center justify-between gap-4">
                  <Link href={listHref('no_chapter_membership')} className={link}>
                    Valid with ICF Global, no current Chapter membership recorded
                  </Link>
                  <span className="tabular-nums">{totals.withoutChapterMembership}</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-1">
                  <span>Members with a verified ICF Global ID who are not in the report</span>
                  <span className="tabular-nums">{totals.missingFromReport}</span>
                </li>
              </ul>
              <p className="text-muted mt-2">Amounts owed are in Finance.</p>
            </>
          )}
          {totals.outcomes && (
            <>
              <h3 className="text-ink mt-5 font-bold">After the approval</h3>
              <dl className="mt-1 grid gap-1">
                {totals.outcomes.map(({ name, count }) => (
                  <div key={name} className="flex justify-between gap-4 py-1">
                    <dt>{outcomeNames[name]}</dt>
                    <dd className="tabular-nums">{count}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Card>
      )}

      {item.money && (
        <MoneyCheck item={item} open={open} hidden={hidden} explain={actions.explain} />
      )}
      {!item.whole && (
        <Alert tone="info" title="Amounts are for Finance only">
          You can say who a person is. Finance checks the money and approves the file.
        </Alert>
      )}

      {totals && item.list && (
        <div id="rows" className="scroll-mt-4">
          <Card title={`${resultNames[item.list]}: ${item.listTotal}`}>
            {item.rows.length === 0 && <p>No rows on this page.</p>}
            <ul className="divide-line divide-y">
              {item.rows.map((row) => (
                <li key={row.id} className="grid gap-3 py-5 first:pt-0 last:pb-0">
                  <Row row={row} labels={labels} />
                  {open && <Decide row={row} hidden={hidden} action={actions.decide} />}
                </li>
              ))}
            </ul>
            {item.listTotal > importPageSize && (
              <nav aria-label="Rows pages" className="mt-5 flex flex-wrap items-center gap-4">
                {page > 1 && (
                  <Link href={listHref(item.list, page - 1)} className={buttonClass('secondary')}>
                    Previous
                  </Link>
                )}
                <span>
                  Page {page} of {Math.ceil(item.listTotal / importPageSize)}
                </span>
                {page * importPageSize < item.listTotal && (
                  <Link href={listHref(item.list, page + 1)} className={buttonClass('secondary')}>
                    Next
                  </Link>
                )}
              </nav>
            )}
          </Card>
        </div>
      )}

      {totals && item.columns && (
        <Card title="Columns">
          <p>
            Used: {Object.values(item.columns).join(', ')}.
            {item.ignored.length > 0 && ` Not copied: ${item.ignored.join(', ')}.`}
          </p>
          {item.status === 'review' && columnsForm && (
            <Reveal label="Change the columns or check again">
              <p className="mb-4">
                A new check reads the file again. Decisions about rows start again too.
              </p>
              {columnsForm}
            </Reveal>
          )}
        </Card>
      )}

      {totals && item.status === 'review' && (
        <Card title="Approval">
          {item.isInterim ? (
            <p>
              The three sheets of the January register are approved together, by two directors:{' '}
              <Link href="/staff/register" className={link}>
                January register
              </Link>
            </p>
          ) : !item.canApprove ? (
            <p>Only the {item.isMoney ? 'Finance Director' : 'Membership Director'} can approve.</p>
          ) : item.ownFile ? (
            <p>
              You uploaded this file, so another{' '}
              {item.isMoney ? 'Finance Director' : 'Membership Director'} must approve it.
            </p>
          ) : item.locked ? (
            <p>Real records can be added only in the authorised migration.</p>
          ) : item.money && !item.money.agrees && !item.money.explanation ? (
            <p>The money does not agree yet. Explain the difference above first.</p>
          ) : (
            <div className="grid gap-4">
              <p>
                This applies the rows that are Ready and the ones you decided. Everything else is
                left out. It cannot be undone in the portal.
                {item.isMoney &&
                  ' Earlier records settle no invoice, start no membership and make no receipt.'}
              </p>
              {totals.undecided > 0 && (
                <Alert
                  tone="info"
                  title={`${totals.undecided} possible ${totals.undecided === 1 ? 'duplicate has' : 'duplicates have'} no decision and will be left out`}
                />
              )}
              {open && (
                <ActionForm action={actions.approve} submit="Approve and commit">
                  {hidden}
                  <Reason id="approve-reason" />
                </ActionForm>
              )}
            </div>
          )}
        </Card>
      )}

      {item.canExport && (
        <Card title="Download the log">
          <form method="post" action="/api/imports" className="grid max-w-md gap-4">
            <input type="hidden" name="reference" value={item.reference} />
            <input type="hidden" name="from" value={path} />
            <Field
              label="Reason for the download"
              hint="The file holds the columns used and what happened to each row. It has no names or emails."
              name="reason"
              minLength={5}
              maxLength={1000}
              required
            />
            <div>
              <Button type="submit" variant="secondary">
                Download the log
              </Button>
            </div>
          </form>
        </Card>
      )}

      {item.whole && ['uploaded', 'failed', 'review'].includes(item.status) && (
        <Card title="Cancel">
          <Reveal label="Cancel this import">
            <ActionForm action={actions.cancel} submit="Cancel import" variant="danger">
              {hidden}
              <Reason
                id="cancel-reason"
                hint="The file is deleted. The checked rows stay on record."
              />
            </ActionForm>
          </Reveal>
        </Card>
      )}
    </>
  );
}

const fallbackLabels: Record<string, string> = {
  sourceReference: 'Reference',
  renewalReference: 'Renewal reference',
  chapterId: 'Chapter ID',
  fullName: 'Full name',
  email: 'Email',
  globalId: 'ICF Global ID',
  credential: 'ICF credential',
  chapterStatus: 'Status in the list',
  expiresOn: 'Membership end date',
  globalStatus: 'Status in the report',
  phone: 'Phone',
  paidOn: 'Date',
  amount: 'Amount',
  currency: 'Currency',
  received: 'Amount received, in the register',
  receiptNumber: 'Receipt number',
  payerName: 'Payer',
  purpose: 'Purpose',
  tier: 'Tier',
  bankReference: 'Bank reference',
  onStatement: 'Seen on the bank statement',
  confirmedBy: 'Confirmed by',
  checkedBy: 'Checked by',
  fromUnmatched: 'Came from Unmatched',
  financeApproval: 'Finance Director approval',
  presidentApproval: 'President approval',
  counted: 'Counted, in the register',
  unmatchedStatus: 'Status',
  movedTo: 'Moved to payment',
};

function Row({ row, labels }: { row: ImportedRow; labels: Record<string, string> }) {
  const said = row.decision;
  const wordsFor = (code: string) =>
    code === 'now_unclear' && row.result === 'ready' ? rowWords.now_unclear_first : rowWords[code];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-ink font-bold wrap-anywhere">
          Row {row.number}:{' '}
          {row.data.fullName || row.data.sourceReference || row.data.renewalReference || 'No name'}
        </h3>
        <Chip tone={resultTones[row.result]}>{resultNames[row.result]}</Chip>
      </div>
      <ul className="list-disc pl-5">
        {[...row.reasons, ...row.notes].map((code) => (
          <li key={code}>{wordsFor(code) ?? code}</li>
        ))}
      </ul>
      <dl className="grid gap-3 sm:grid-cols-2">
        {Object.entries(fallbackLabels)
          .filter(([field]) => row.data[field as keyof typeof row.data] !== undefined)
          .map(([field, label]) => (
            <Fact key={field} label={labels[field] ?? label}>
              {row.data[field as keyof typeof row.data] || 'Empty'}
            </Fact>
          ))}
      </dl>
      {row.matched && (
        <p className="wrap-anywhere">
          <strong className="text-ink">Our record:</strong> {describe(row.matched)}
        </p>
      )}
      {row.candidates.length > 0 && (
        <div>
          <p className="text-ink font-semibold">May be the same person</p>
          <ul className="grid gap-2 pt-2">
            {row.candidates.map((one) => (
              <li key={one.memberId} className="wrap-anywhere">
                {describe(one.person)}
                <br />
                Same {one.reasons.map((name) => agreementWords[name] ?? name).join(', ')}.
                Confidence: {confidenceNames[one.confidence]}
              </li>
            ))}
          </ul>
        </div>
      )}
      {said && (
        <p className="wrap-anywhere">
          <strong className="text-ink">
            {said.decision === 'leave_out'
              ? 'Leave out'
              : said.decision === 'new_person'
                ? 'A different person: add a new record'
                : `Same person as ${said.person}`}
          </strong>
          . {said.reason}
          <span className="text-muted block text-sm">
            {said.by}, {formatTime(said.at)}
          </span>
        </p>
      )}
    </>
  );
}

const statusWords = {
  pending: 'Pending',
  active: 'Active',
  lapsed: 'Lapsed',
  suspended: 'Suspended',
  closed: 'Closed',
} as const;
const describe = (person: NonNullable<ImportedRow['matched']>) =>
  [
    person.name,
    person.chapterId ?? 'no Chapter ID',
    statusWords[person.chapterStatus],
    person.email ?? 'no email',
    person.verifiedGlobalId
      ? `ICF Global ID ${person.verifiedGlobalId}`
      : 'no verified ICF Global ID',
  ].join(', ');

function Decide({ row, hidden, action }: { row: ImportedRow; hidden: ReactNode; action: Action }) {
  const { choices } = row;
  if (!choices || !(choices.leaveOut || choices.newPerson || choices.samePerson.length))
    return null;
  const nameOf = (id: string) => {
    const person = row.candidates.find((one) => one.memberId === id)?.person ?? row.matched!;
    return `${person.name}, ${person.chapterId ?? 'no Chapter ID'}`;
  };
  return (
    <Reveal label={`Decide about row ${row.number}`}>
      <ActionForm action={action} submit="Record decision" about={`for row ${row.number}`}>
        {hidden}
        <input type="hidden" name="row" value={row.id} />
        <SelectField
          id={`choice-${row.id}`}
          label="Decision"
          name="choice"
          defaultValue=""
          required
        >
          <option value="" disabled>
            Choose
          </option>
          {choices.samePerson.map((id) => (
            <option key={id} value={`same_person:${id}`}>
              Same person as {nameOf(id)}
            </option>
          ))}
          {choices.newPerson && (
            <option value="new_person">A different person: add a new record</option>
          )}
          <option value="leave_out">Leave out</option>
        </SelectField>
        <Reason
          id={`reason-${row.id}`}
          hint="Say what you checked. A name or email alone does not prove who someone is."
        />
      </ActionForm>
    </Reveal>
  );
}
