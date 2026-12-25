import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney } from '@/modules/finance';
import { getRegisterDesk, type RegisterDesk } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { roleNames } from '@/platform/permissions/roles';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { ReasonField } from '../finance/corrections/facts';
import { decideRegisterAction, requestRegisterAction, withdrawRegisterAction } from './actions';
import { registerProblem } from './words';

const path = '/staff/register';
export const metadata: Metadata = { title: labelOf(path) };

const link = 'text-indigo inline-block py-1 font-semibold underline';
const naira = (minor: bigint) => formatMoney(minor, 'NGN');
const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));

export default async function RegisterPage() {
  const actor = await requirePermission(...accessTo(path));
  const desk = await getRegisterDesk(getDatabase(), actor);
  const nothing = !desk.totals && !desk.waiting && desk.added.length === 0;
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        Renewals that ICF Nigeria recorded by hand before the portal opened. They go in once, all
        three sheets together, after the Finance Director and the Membership Director have both
        approved. They stay beside the accounts: no invoice, no new receipt and no new membership
        period comes of them.
      </p>
      {desk.asks && (
        <p>
          <Link href="/staff/finance/history" className={link}>
            Add and check the three sheets
          </Link>
        </p>
      )}
      {(!desk.open || desk.locked) && (
        <Alert
          tone="info"
          title={
            desk.locked
              ? 'Real records can be added only in the authorised migration'
              : 'Earlier records are closed'
          }
        >
          You can look, but not ask or approve.
        </Alert>
      )}
      {desk.ended && (
        <Alert tone="warning" title="The last request ended and nothing was added">
          {desk.ended.decisions.find((one) => one.decision === 'returned')?.reason ??
            'It was withdrawn, or something changed before both directors had approved.'}
        </Alert>
      )}
      {nothing && <PageState kind="empty" title="No register has been checked yet" />}
      {desk.totals && <Totals totals={desk.totals} />}
      {desk.waiting ? <Waiting desk={desk} waiting={desk.waiting} /> : <Ask desk={desk} />}
      {desk.added.map((one) => (
        <Added key={one.id} one={one} />
      ))}
    </>
  );
}

function Facts({ facts }: { facts: readonly (readonly [string, string | number])[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
      {facts.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-1">
          <dt>{label}</dt>
          <dd className="text-ink tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Totals({ totals }: { totals: NonNullable<RegisterDesk['totals']> }) {
  return (
    <Card title="What the sheets say now">
      <p className="mb-4">Compare these with the Summary sheet of the register.</p>
      <Facts
        facts={[
          ['Renewals', totals.renewals],
          ['Paid in full', totals.full],
          ['Part paid', totals.part],
          ['Unpaid', totals.none],
          ['Paid too much', totals.over],
          ['Receipts already issued', totals.receipts],
          ['Total due', naira(totals.due)],
          ['Received and counted', naira(totals.counted)],
          ['Not yet received', naira(totals.outstanding)],
          ['Recorded but not counted', naira(totals.notCounted)],
          [`Without an owner: ${totals.openRows}`, naira(totals.open)],
        ]}
      />
    </Card>
  );
}

function Decisions({
  decisions,
}: {
  decisions: NonNullable<RegisterDesk['waiting']>['decisions'];
}) {
  if (!decisions.length) return <p>Nobody has decided yet.</p>;
  return (
    <ul className="grid gap-2">
      {decisions.map((one) => (
        <li key={one.as} className="wrap-anywhere">
          <strong className="text-ink">
            {one.by}, {roleNames[one.as]}
          </strong>
          : {one.decision === 'approved' ? 'approved' : 'sent back'}, {formatTime(one.at)}.{' '}
          {one.reason}
        </li>
      ))}
    </ul>
  );
}

function Waiting({
  desk,
  waiting,
}: {
  desk: RegisterDesk;
  waiting: NonNullable<RegisterDesk['waiting']>;
}) {
  const first = waiting.decisions.length === 0;
  return (
    <Card title={`Waiting for approval: dues for ${waiting.year}`}>
      <div className="grid gap-5">
        <p className="wrap-anywhere">
          {waiting.by} asked on {formatTime(waiting.at)}: {waiting.reason}
        </p>
        <Decisions decisions={waiting.decisions} />
        {waiting.problem && (
          <Alert tone="warning" title="This can no longer be approved as it is">
            {registerProblem(waiting.problem.code, waiting.problem.reference)}
          </Alert>
        )}
        {desk.open && !desk.locked && waiting.refusal === null ? (
          <ActionForm action={decideRegisterAction} submit="Record the decision">
            <input type="hidden" name="request" value={waiting.id} />
            <p>
              {first
                ? 'You are the first director. Nothing is added until the other one approves too.'
                : 'You are the second director. If you approve, the register is added at once. It cannot be undone in the portal.'}
            </p>
            <SelectField label="Decision" name="decision" defaultValue="" required>
              <option value="" disabled>
                Choose
              </option>
              <option value="approved">Approve</option>
              <option value="returned">Send back to Finance</option>
            </SelectField>
            <ReasonField />
          </ActionForm>
        ) : (
          waiting.refusal &&
          waiting.refusal !== 'not_allowed' && <p>{registerProblem(waiting.refusal)}</p>
        )}
        {waiting.isRequester && (
          <ActionForm
            action={withdrawRegisterAction}
            submit="Withdraw the request"
            variant="secondary"
          >
            <input type="hidden" name="request" value={waiting.id} />
          </ActionForm>
        )}
      </div>
    </Card>
  );
}

function Ask({ desk }: { desk: RegisterDesk }) {
  if (!desk.asks || !desk.totals || !desk.open || desk.locked) return null;
  return (
    <Card title="Ask for approval">
      {desk.problem ? (
        <Alert tone="warning" title="Not ready yet">
          {registerProblem(desk.problem.code, desk.problem.reference)}
        </Alert>
      ) : (
        <ActionForm action={requestRegisterAction} submit="Send to both directors">
          <p>
            Whoever added a sheet, and whoever asks, cannot approve. Nor can a director whose own
            renewal is in the register.
          </p>
          <Field
            label="Membership year of these dues"
            hint="Four digits. The portal will not bill these people again for this year."
            name="year"
            inputMode="numeric"
            minLength={4}
            maxLength={4}
            required
          />
          <ReasonField hint="Say how you know that these are the final sheets." />
        </ActionForm>
      )}
    </Card>
  );
}

const states = {
  unpaid: ['Unpaid', 'warning'],
  part_paid: ['Part paid', 'warning'],
  overpaid: ['Paid too much', 'info'],
  paid: ['Paid', 'success'],
} as const;

function Added({ one }: { one: RegisterDesk['added'][number] }) {
  const withAmounts = one.unmatched !== null;
  return (
    <>
      <Card title={`Added: dues for ${one.year}`}>
        <div className="grid gap-5">
          <Facts
            facts={[
              ['Renewals', one.renewals],
              ['Total due', naira(one.dueMinor)],
              ['Received and counted', naira(one.paidMinor)],
              ['Rows left out', one.leftOut.reduce((sum, file) => sum + file.n, 0)],
            ]}
          />
          <Decisions decisions={one.decisions} />
          {withAmounts && one.leftOut.length > 0 && (
            <p>
              Files with rows left out:{' '}
              {one.leftOut.map((file) => (
                <Link
                  key={file.file}
                  href={`/staff/finance/history?item=${file.file}`}
                  className={`${link} mr-3`}
                >
                  {file.file}
                </Link>
              ))}
            </p>
          )}
        </div>
      </Card>
      <Alert tone="info" title="Nobody below is billed or loses a membership by itself">
        ICF Nigeria has not decided yet how these balances are settled or when a January renewal
        extends a membership (D02, D03, D07).
      </Alert>
      <Table
        caption={`Dues for ${one.year} that are not settled: ${one.toDecide.length}`}
        rows={one.toDecide}
        rowKey={(row) => row.reference}
        empty="Everyone paid in full"
        columns={[
          { header: 'Renewal', cell: (row) => row.reference },
          {
            header: 'Member',
            cell: (row) => `${row.name}${row.chapterId ? `, ${row.chapterId}` : ''}`,
          },
          {
            header: 'Status',
            cell: (row) => <Chip tone={states[row.state][1]}>{states[row.state][0]}</Chip>,
          },
          ...(withAmounts
            ? [
                {
                  header: 'Due',
                  numeric: true,
                  cell: (row: (typeof one.toDecide)[number]) =>
                    formatMoney(row.dueMinor!, row.currency),
                },
                {
                  header: 'Received',
                  numeric: true,
                  cell: (row: (typeof one.toDecide)[number]) =>
                    formatMoney(row.paidMinor!, row.currency),
                },
              ]
            : []),
        ]}
      />
      {one.unmatched && (
        <Table
          caption={`Money without an owner: ${one.unmatched.filter((row) => !row.settledBy).length}`}
          rows={one.unmatched}
          rowKey={(row) => row.reference}
          empty="None"
          columns={[
            { header: 'Item', cell: (row) => row.reference },
            { header: 'Received on', cell: (row) => day(row.paidOn) },
            { header: 'Bank reference', cell: (row) => row.bankReference ?? 'Not given' },
            {
              header: 'Status',
              cell: (row) =>
                row.settledBy
                  ? `Recorded since as ${row.settledBy}`
                  : row.refundRequested
                    ? 'Refund requested'
                    : 'Open. Counts for nobody',
            },
            {
              header: 'Amount',
              numeric: true,
              cell: (row) => formatMoney(row.amountMinor, row.currency),
            },
          ]}
        />
      )}
    </>
  );
}
