import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate } from '@/app/format';
import { JanuaryRecords } from '@/app/january-records';
import { accessTo, labelOf } from '@/app/routes';
import {
  accountFilters,
  accountPageSize,
  formatMoney,
  getAccount,
  listAccounts,
  type AccountView,
} from '@/modules/finance';
import { getEarlierRecords } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Table } from '@/ui/table';
import { billingNames } from '../../membership/members/messages';
import { Fact } from '../../membership/members/request-card';
import { link } from '../corrections/facts';
import { History } from './history';

const path = '/staff/finance/accounts';
export const metadata: Metadata = { title: labelOf(path) };

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, accountFilters);
  if (state.item) {
    const account = await getAccount(getDatabase(), actor, state.item);
    const earlier = account && (await getEarlierRecords(getDatabase(), actor, account.id));
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">{account ? account.name : 'Member account'}</h1>
        {account ? (
          <>
            <Account account={account} />
            <Earlier records={earlier!} />
          </>
        ) : (
          <PageState kind="empty" title="It does not exist" />
        )}
      </>
    );
  }
  const { rows, total } = await listAccounts(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Queue
        path={path}
        title="Member accounts"
        state={state}
        statuses={accountFilters}
        rows={rows}
        total={total}
        pageSize={accountPageSize}
        rowKey={(row) => row.id}
        rowName={(row) => row.name}
        columns={[
          { header: 'Chapter ID', cell: (row) => row.chapterId ?? 'None yet' },
          { header: 'Owes', numeric: true, cell: (row) => formatMoney(row.owedMinor, 'NGN') },
          {
            header: 'Credit not applied',
            numeric: true,
            cell: (row) => formatMoney(row.creditMinor, 'NGN'),
          },
        ]}
        nothingYet="Nobody has an account yet"
      />
    </>
  );
}

/** Kept apart from the account above, and in none of its totals. */
function Earlier({ records }: { records: Awaited<ReturnType<typeof getEarlierRecords>> }) {
  const { payments, balances, register } = records;
  if (!payments.length && !balances.length && !register.length) return null;
  const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));
  return (
    <>
      <h2 className="text-heading">Before the portal</h2>
      <p>
        From ICF Nigeria&apos;s own earlier records. They are not part of the totals above, settle
        no invoice and have no new receipt.
      </p>
      <JanuaryRecords records={register} forStaff />
      <Table
        caption="Earlier payments"
        rows={payments}
        rowKey={(row) => row.id}
        empty="No earlier payments"
        columns={[
          { header: 'Reference', cell: (row) => row.sourceReference },
          { header: 'Paid', cell: (row) => day(row.paidOn) },
          { header: 'Receipt already issued', cell: (row) => row.receiptNumber ?? 'Not given' },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => formatMoney(row.amountMinor, row.currency),
          },
        ]}
      />
      <Table
        caption="Opening balances"
        rows={balances}
        rowKey={(row) => row.id}
        empty="No opening balance"
        columns={[
          { header: 'As at', cell: (row) => day(row.asAt) },
          {
            header: 'Meaning',
            cell: (row) =>
              row.amountMinor > 0n ? 'Owed' : row.amountMinor < 0n ? 'In credit' : 'Settled',
          },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) =>
              formatMoney(row.amountMinor < 0n ? -row.amountMinor : row.amountMinor, row.currency),
          },
        ]}
      />
    </>
  );
}

function Account({ account }: { account: AccountView }) {
  return (
    <>
      <p>{account.chapterId ?? 'No Chapter ID yet'}</p>
      {account.sums.map((sum) => {
        const money = (minor: bigint) => formatMoney(minor, sum.currency);
        return (
          <div key={sum.currency} className="grid gap-6 md:grid-cols-2">
            <Card title="Invoices">
              <dl className="grid gap-4">
                <Fact label="Invoiced">{money(sum.invoicedMinor)}</Fact>
                <Fact label="Settled with money">{money(sum.settledMinor)}</Fact>
                <Fact label="Excused">{money(sum.exemptedMinor)}</Fact>
                <Fact label="Balance: invoiced, less settled and excused">
                  {money(sum.balanceMinor)}
                </Fact>
              </dl>
            </Card>
            <Card title="Money received">
              <dl className="grid gap-4">
                <Fact label="Received: the sum of the three below">{money(sum.receivedMinor)}</Fact>
                <Fact label="Applied to invoices">{money(sum.appliedMinor)}</Fact>
                <Fact label="Credit not applied">{money(sum.creditMinor)}</Fact>
                <Fact label="Went back">{money(sum.returnedMinor)}</Fact>
              </dl>
            </Card>
          </div>
        );
      })}
      <Table
        caption="Invoices"
        rows={account.invoices}
        rowKey={(row) => row.reference}
        empty="No invoices"
        columns={[
          {
            header: 'Invoice',
            cell: (row) => (
              <Link
                href={`/staff/finance/invoices?item=${encodeURIComponent(row.reference)}`}
                className={link}
              >
                {row.reference}
              </Link>
            ),
          },
          { header: 'About', cell: (row) => row.period ?? 'Other purpose' },
          {
            header: 'Total',
            numeric: true,
            cell: (row) => formatMoney(row.totalMinor, row.currency),
          },
          {
            header: 'Balance',
            numeric: true,
            cell: (row) =>
              row.balanceMinor === null ? 'None' : formatMoney(row.balanceMinor, row.currency),
          },
          { header: 'Status', cell: (row) => (row.billing ? billingNames[row.billing] : 'Void') },
        ]}
      />
      <Table
        caption="Payments"
        rows={account.payments}
        rowKey={(row) => row.id}
        empty="No payments"
        columns={[
          {
            header: 'Payment',
            cell: (row) => (
              <Link
                href={`${path}/payment?item=${encodeURIComponent(row.reference)}`}
                className={link}
              >
                {row.reference}
              </Link>
            ),
          },
          { header: 'Paid', cell: (row) => formatDate(row.paidAt) },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) =>
              `${formatMoney(row.amountMinor, row.currency)}${row.shared ? ', for several people' : ''}`,
          },
          {
            header: 'Credit',
            numeric: true,
            cell: (row) => formatMoney(row.creditMinor, row.currency),
          },
          {
            header: 'Went back',
            numeric: true,
            cell: (row) => formatMoney(row.returnedMinor, row.currency),
          },
        ]}
      />
      <History entries={account.entries} />
    </>
  );
}
