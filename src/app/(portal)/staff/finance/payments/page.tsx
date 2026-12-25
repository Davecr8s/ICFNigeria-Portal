import type { Metadata } from 'next';
import Link from 'next/link';
import { attemptStateNames, attemptStateTones } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  attemptFilters,
  attemptPageSize,
  formatMoney,
  getAttempt,
  listAttempts,
  type AttemptView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip } from '@/ui/status';
import { Fact } from '../../membership/members/request-card';

const path = '/staff/finance/payments';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline';

const State = ({ row }: { row: AttemptView }) => (
  <Chip tone={attemptStateTones[row.status]}>
    {row.late ? `${attemptStateNames[row.status]}, late` : attemptStateNames[row.status]}
  </Chip>
);

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, attemptFilters);
  if (state.item) {
    const item = await getAttempt(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">Online payment</h1>
        {item ? <Attempt item={item} /> : <PageState kind="empty" title="It does not exist" />}
      </>
    );
  }
  const { rows, total } = await listAttempts(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <Alert tone="info" title="These are attempts to pay, not payments">
        Even a confirmed one does not change a balance yet. Nobody can confirm one by hand.
      </Alert>
      <Queue
        path={path}
        title="Online payments"
        state={state}
        statuses={attemptFilters}
        rows={rows}
        total={total}
        pageSize={attemptPageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'For', cell: (row) => row.beneficiary ?? 'Not recorded' },
          { header: 'Paid by', cell: (row) => row.payer ?? 'Not recorded' },
          { header: 'Invoice', cell: (row) => row.invoice },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => formatMoney(row.amountMinor, row.currency),
          },
          { header: 'Status', cell: (row) => <State row={row} /> },
        ]}
        nothingYet="Nobody has started an online payment yet"
      />
    </>
  );
}

function Attempt({ item }: { item: AttemptView }) {
  return (
    <>
      {item.status === 'mismatched' && (
        <Alert tone="warning" title="The provider reported something else than the invoice">
          Nothing was recorded. Check it with the provider. The member cannot pay this invoice
          online until it is settled.
        </Alert>
      )}
      {item.late && (
        <Alert tone="warning" title="This was confirmed after its time was up">
          The member may have paid again. Compare it with other payments for this invoice.
        </Alert>
      )}
      {item.late && item.invoiceStatus === 'void' && (
        <Alert tone="warning" title="The invoice was voided in the meantime" />
      )}
      <Card title={item.reference} status={<State row={item} />}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="For">{item.beneficiary ?? 'Not recorded'}</Fact>
          <Fact label="Paid by">{item.payer ?? 'Not recorded'}</Fact>
          <Fact label="Purpose">{item.purpose ?? 'Not recorded'}</Fact>
          <Fact label="Invoice">
            <Link
              href={`/staff/finance/invoices?item=${encodeURIComponent(item.invoice)}`}
              className={link}
            >
              {item.invoice}
            </Link>
          </Fact>
          <Fact label="Amount asked for">{formatMoney(item.amountMinor, item.currency)}</Fact>
          {item.reportedMinor !== null && item.reportedCurrency && (
            <Fact label="Amount the provider reported">
              {formatMoney(item.reportedMinor, item.reportedCurrency)}
            </Fact>
          )}
          <Fact label="Started">{formatTime(item.createdAt)}</Fact>
          <Fact label="Last checked">
            {item.checkedAt ? formatTime(item.checkedAt) : 'Not yet'}
          </Fact>
          {item.settledAt && <Fact label="Answer recorded">{formatTime(item.settledAt)}</Fact>}
          <Fact label="Provider">
            {item.provider === 'mock' ? 'Practice, no real money' : item.provider}
          </Fact>
        </dl>
      </Card>
    </>
  );
}
