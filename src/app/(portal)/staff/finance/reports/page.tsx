import type { Metadata } from 'next';
import Link from 'next/link';
import { bankStateTones, financeProblems } from '@/app/finance-words';
import { accessTo, labelOf } from '@/app/routes';
import {
  bankStateNames,
  formatMoney,
  getBankSummary,
  listPayments,
  readPeriod,
  reportFilters,
  reportPageSize,
  type PaymentRow,
  type Period,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { Button, buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { Field, SelectField } from '@/ui/field';
import { readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Table } from '@/ui/table';
import { day, Fact } from '../../membership/members/request-card';
import { link } from '../corrections/facts';

const path = '/staff/finance/reports';
export const metadata: Metadata = { title: labelOf(path) };
const text = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim().slice(0, 10) : '';

/** What was received in a period, and what of it is known to be in the bank. */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const params = await searchParams;
  const state = readQueueState(params, reportFilters);
  const period = readPeriod(text(params.from), text(params.to));
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        A confirmed payment and money in the bank are two different things. Each payment shows both.
        Amounts are as they stand now, also for earlier months.
      </p>
      <form
        action={path}
        role="search"
        aria-label="Payments"
        className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_1.5fr_auto]"
      >
        <Field
          label="First day"
          name="from"
          type="date"
          defaultValue={period?.from ?? text(params.from)}
        />
        <Field
          label="Last day"
          name="to"
          type="date"
          defaultValue={period?.to ?? text(params.to)}
        />
        <Field label="Search" name="q" type="search" maxLength={100} defaultValue={state.q} />
        <SelectField label="Status" name="status" defaultValue={state.status}>
          <option value="">All</option>
          {reportFilters.map((status) => (
            <option key={status}>{status}</option>
          ))}
        </SelectField>
        <Button type="submit">Show</Button>
      </form>
      {period ? (
        <Results actor={actor} period={period} state={state} />
      ) : (
        <Alert tone="danger" title={financeProblems.long_period} />
      )}
    </>
  );
}

async function Results({
  actor,
  period,
  state,
}: {
  actor: Actor;
  period: Period;
  state: ReturnType<typeof readQueueState>;
}) {
  const db = getDatabase();
  const { rows, total, totals } = await listPayments(db, actor, period, state);
  const pages = Math.max(1, Math.ceil(total / reportPageSize));
  const page = (number: number) =>
    `${path}?${new URLSearchParams({ ...period, q: state.q, status: state.status, page: String(number) })}`;
  return (
    <>
      {totals.map((sum) => {
        const money = (minor: bigint) => formatMoney(minor, sum.currency);
        return (
          <Card
            key={sum.currency}
            title={`${sum.count} ${sum.count === 1 ? 'payment' : 'payments'}, ${day(period.from)} to ${day(period.to)}`}
          >
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Fact label="Received">{money(sum.receivedMinor)}</Fact>
              <Fact label="On invoices">{money(sum.appliedMinor)}</Fact>
              <Fact label="Went back">{money(sum.returnedMinor)}</Fact>
              <Fact label="Credit not applied">{money(sum.creditMinor)}</Fact>
              <Fact label="Of what was received, reached the bank">{money(sum.inBankMinor)}</Fact>
              <Fact label="Provider fees in payouts">{money(sum.feesMinor)}</Fact>
            </dl>
          </Card>
        );
      })}
      <Table
        caption={`Payments: ${total} ${total === 1 ? 'result' : 'results'}`}
        rows={rows}
        rowKey={(row) => row.id}
        empty="No payments on these days"
        columns={[
          {
            header: 'Payment',
            cell: (row) => (
              <Link
                href={`/staff/finance/accounts/payment?item=${encodeURIComponent(row.reference)}`}
                className={link}
              >
                {row.reference}
              </Link>
            ),
          },
          { header: 'Paid', cell: (row) => day(row.paidOn) },
          { header: 'For', cell: (row) => who(row) },
          { header: 'Purpose', cell: (row) => what(row) },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => (
              <span className="whitespace-nowrap">
                {formatMoney(row.amountMinor, row.currency)}
              </span>
            ),
          },
          {
            header: 'Bank',
            cell: (row) => (
              <Chip tone={bankStateTones[row.state]}>{bankStateNames[row.state]}</Chip>
            ),
          },
        ]}
      />
      {pages > 1 && (
        <nav aria-label="Payments pages" className="flex flex-wrap items-center gap-4">
          {state.page > 1 && (
            <Link href={page(Math.min(state.page - 1, pages))} className={buttonClass('secondary')}>
              Previous
            </Link>
          )}
          <span>
            Page {Math.min(state.page, pages)} of {pages}
          </span>
          {state.page < pages && (
            <Link href={page(state.page + 1)} className={buttonClass('secondary')}>
              Next
            </Link>
          )}
        </nav>
      )}
      {decide(actor, 'settlement:view') === 'allowed' && <Bank actor={actor} period={period} />}
      {decide(actor, 'finance_report:export') === 'allowed' && (
        <Download period={period} status={state.status} />
      )}
    </>
  );
}
const list = (values: (string | null | undefined)[]) =>
  [...new Set(values.filter(Boolean))].join(', ');
const who = (row: PaymentRow) =>
  list(row.shares.map((one) => one.beneficiary)) || row.startedFor || 'Not known';
const what = (row: PaymentRow) =>
  list(row.shares.map((one) => one.purpose)) || 'Credit, not on an invoice';

async function Bank({ actor, period }: { actor: Actor; period: Period }) {
  const sums = await getBankSummary(getDatabase(), actor, period);
  return (
    <>
      <h2 className="text-heading">Bank statements for these days</h2>
      {sums.length === 0 && <p>No bank lines were added for these days.</p>}
      {sums.map((sum) => {
        const money = (minor: bigint) => formatMoney(minor, sum.currency);
        return (
          <Card
            key={sum.currency}
            title={`Money in: ${money(sum.receivedMinor)}`}
            status={
              sum.unexplained + Number(sum.unmatchedMinor > 0n) === 0 ? (
                <Chip tone="success">Everything is accounted for</Chip>
              ) : (
                <Chip tone="warning">Something is open</Chip>
              )
            }
          >
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Fact label="Member transfers">{money(sum.transfersMinor)}</Fact>
              <Fact label="Provider payouts, after fees">{money(sum.payoutsMinor)}</Fact>
              <Fact label="Not matched to anything">{money(sum.unmatchedMinor)}</Fact>
              <Fact label="Payouts before fees">{money(sum.grossMinor)}</Fact>
              <Fact label="Fees the provider kept">{money(sum.feesMinor)}</Fact>
              <Fact label="Payout lines with an open difference">{sum.unexplained}</Fact>
            </dl>
          </Card>
        );
      })}
    </>
  );
}

const Download = ({ period, status }: { period: Period; status: string }) => (
  <Card title="Download a report">
    <p className="mb-4 max-w-prose">
      The file holds names, purposes, amounts and references. It never holds email addresses or
      phone numbers. Bank descriptions are copied as the bank wrote them, so keep the file private.
      The download is recorded with your reason. Words you searched for do not make the file
      smaller.
    </p>
    <form method="post" action="/api/finance-reports" className="grid max-w-md gap-4">
      <SelectField label="Report" name="report" defaultValue="payments">
        <option value="payments">Payments, with receipts and approvals</option>
        <option value="reconciliation">Bank lines, with member and purpose</option>
      </SelectField>
      <SelectField
        key={status}
        label="Status of the payments"
        hint="Leave this on All for bank lines."
        name="status"
        defaultValue={status}
      >
        <option value="">All</option>
        {reportFilters.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </SelectField>
      <Field
        label="First day of the report"
        name="from"
        type="date"
        defaultValue={period.from}
        required
      />
      <Field
        label="Last day of the report"
        name="to"
        type="date"
        defaultValue={period.to}
        required
      />
      <Field
        label="Reason for the download"
        name="reason"
        minLength={5}
        maxLength={1000}
        autoComplete="off"
        required
      />
      <div>
        <Button type="submit" variant="secondary">
          Download the report
        </Button>
      </div>
    </form>
  </Card>
);
