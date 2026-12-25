import type { Metadata } from 'next';
import Link from 'next/link';
import { attemptStateNames, attemptStateTones, postingHoldWords } from '@/app/finance-words';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  attemptFilters,
  attemptPageSize,
  formatMoney,
  getAttempt,
  listAttempts,
  paymentsOpen,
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
import { recheckPaymentAction } from './actions';
import { Recheck } from './recheck';

const path = '/staff/finance/payments';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline';

/** A row of the list. One opened attempt also says whether it can be checked again. */
type Row = Omit<AttemptView, 'mayRecheck'>;
const State = ({ row }: { row: Row }) => {
  if (row.hold) return <Chip tone="danger">Confirmed, held</Chip>;
  if (row.closed) return <Chip tone="neutral">Did not agree, closed</Chip>;
  const words = row.posted ? 'Recorded' : attemptStateNames[row.status];
  return <Chip tone={attemptStateTones[row.status]}>{row.late ? `${words}, late` : words}</Chip>;
};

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
      <Alert tone="info" title="These are attempts to pay">
        One is recorded on its invoice once the payment provider has confirmed it. Nobody can
        confirm one by hand.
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
  const question = (
    <Link href={`/staff/finance/exceptions?item=${item.id}`} className={link}>
      Open the question
    </Link>
  );
  return (
    <>
      {item.status === 'mismatched' && !item.closed && (
        <Alert tone="warning" title="The provider reported something else than the invoice">
          Nothing was recorded. The member cannot pay this invoice online until it is settled.{' '}
          {question}
        </Alert>
      )}
      {item.hold && (
        <Alert tone="warning" title="This payment is held">
          {postingHoldWords[item.hold]} Nothing was recorded on the invoice. {question}
        </Alert>
      )}
      {item.late && (
        <Alert tone="info" title="This was confirmed late">
          The member may have paid again. Compare it with other payments for this invoice.
        </Alert>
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
          {item.posted && (
            <Fact label="Recorded payment">
              <Link
                href={`/staff/finance/accounts/payment?item=${encodeURIComponent(item.reference)}`}
                className={link}
              >
                {item.receipt ? `Receipt ${item.receipt}` : 'Credit, without a receipt'}
              </Link>
            </Fact>
          )}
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
      {item.mayRecheck && paymentsOpen() && (
        <Recheck action={recheckPaymentAction} name="payment" value={item.reference} />
      )}
    </>
  );
}
