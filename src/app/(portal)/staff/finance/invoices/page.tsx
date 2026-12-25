import type { Metadata } from 'next';
import Link from 'next/link';
import { ActionForm } from '@/app/action-form';
import { globalConditionNames } from '@/app/finance-words';
import { formatDate, formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import {
  formatMoney,
  getInvoice,
  invoiceFilters,
  invoicePageSize,
  listInvoices,
  type InvoiceView,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';
import { Queue } from '@/ui/queue';
import { queueHref, readQueueState, type SearchParams } from '@/ui/queue-state';
import { Alert, Chip, type Tone } from '@/ui/status';
import { Table } from '@/ui/table';
import { billingNames } from '../../membership/members/messages';
import { day, Fact } from '../../membership/members/request-card';
import { voidInvoiceAction } from './actions';

export const metadata: Metadata = { title: labelOf('/staff/finance/invoices') };

const path = '/staff/finance/invoices';
const link = 'text-indigo inline-block py-1 font-semibold underline';
const tones: Record<NonNullable<InvoiceView['billing']>, Tone> = {
  due: 'warning',
  part_paid: 'warning',
  paid: 'success',
  overpaid: 'danger',
  exempt: 'info',
};
const Standing = ({ billing }: { billing: InvoiceView['billing'] }) =>
  billing ? (
    <Chip tone={tones[billing]}>{billingNames[billing]}</Chip>
  ) : (
    <Chip tone="neutral">Void</Chip>
  );

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const state = readQueueState(await searchParams, invoiceFilters);
  if (state.item) {
    const item = await getInvoice(getDatabase(), actor, state.item);
    return (
      <>
        <p>
          <Link href={queueHref(path, state, { item: undefined })} className={link}>
            Back to the list
          </Link>
        </p>
        <h1 className="text-title wrap-anywhere">
          {item ? `Invoice ${item.reference}` : 'Invoice'}
        </h1>
        {item ? (
          <Invoice key={item.id} item={item} />
        ) : (
          <PageState kind="empty" title="This invoice does not exist" />
        )}
      </>
    );
  }
  const { rows, total } = await listInvoices(getDatabase(), actor, state);
  return (
    <>
      <p>
        <Link href="/staff/finance" className={link}>
          Back to Finance
        </Link>
      </p>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p>
        <Link href="/staff/finance/invoices/new" className={buttonClass('secondary')}>
          New invoice
        </Link>
      </p>
      <Queue
        path={path}
        title="Invoices"
        state={state}
        statuses={invoiceFilters}
        rows={rows}
        total={total}
        pageSize={invoicePageSize}
        rowKey={(row) => row.reference}
        rowName={(row) => row.reference}
        columns={[
          { header: 'For', cell: (row) => row.beneficiary },
          { header: 'About', cell: (row) => row.period ?? 'Other purpose' },
          { header: 'Due', cell: (row) => (row.dueOn ? day(row.dueOn) : 'Not recorded') },
          {
            header: 'Total',
            numeric: true,
            cell: (row) => formatMoney(row.totalMinor, row.currency),
          },
          { header: 'Status', cell: (row) => <Standing billing={row.billing} /> },
        ]}
        nothingYet="No invoices have been issued yet"
      />
    </>
  );
}

function Invoice({ item }: { item: InvoiceView }) {
  const money = (minor: bigint) => formatMoney(minor, item.currency);
  const other = (reference: string) => (
    <Link href={`${path}?item=${encodeURIComponent(reference)}`} className={link}>
      {reference}
    </Link>
  );
  return (
    <>
      {item.status === 'void' && (
        <Alert tone="info" title="This invoice was voided">
          {item.voidReason}
          {item.voidedAt && ` (${formatTime(item.voidedAt)})`}
        </Alert>
      )}
      <Card title="Details" status={<Standing billing={item.billing} />}>
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Fact label="For">
            {item.beneficiary}, {item.chapterId ?? 'no Chapter ID when issued'}
          </Fact>
          <Fact label="Paid by">{item.payer ?? item.beneficiary}</Fact>
          <Fact label="Issued">
            {item.issuedAt ? formatDate(item.issuedAt) : 'Not recorded'}
            {item.issuedBy && ` by ${item.issuedBy}`}
          </Fact>
          <Fact label="Due">{item.dueOn ? day(item.dueOn) : 'Not recorded'}</Fact>
          <Fact label="Fees from">{item.schedule ?? 'Not recorded'}</Fact>
          {item.renewalYear && (
            <>
              <Fact label="Membership year">
                {item.renewalYear}
                {item.termStartsOn &&
                  item.termEndsOn &&
                  `, ${day(item.termStartsOn)} to ${day(item.termEndsOn)}`}
              </Fact>
              <Fact label="Tier">{item.tierName}</Fact>
              <Fact label="ICF Global status when issued">
                {item.globalStatus && globalConditionNames[item.globalStatus]}
                {item.fromApplication && ', from the approved application'}
              </Fact>
            </>
          )}
          {item.replaces && <Fact label="Replaces">{other(item.replaces)}</Fact>}
          {item.replacedBy && <Fact label="Replaced by">{other(item.replacedBy)}</Fact>}
        </dl>
      </Card>
      <Table
        caption="Lines"
        rows={item.lines}
        rowKey={(line) => line.id}
        empty="No lines"
        columns={[
          { header: 'For', cell: (line) => line.description },
          { header: 'How many', numeric: true, cell: (line) => line.quantity },
          { header: 'Each', numeric: true, cell: (line) => money(line.unitMinor) },
          { header: 'Amount', numeric: true, cell: (line) => money(line.amountMinor) },
        ]}
      />
      <Card title="Balance">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
          <Fact label="Total">{money(item.totalMinor)}</Fact>
          {item.allocatedMinor !== null && item.balanceMinor !== null && (
            <>
              <Fact label="Verified payments applied">{money(item.allocatedMinor)}</Fact>
              <Fact label="Balance">{money(item.balanceMinor)}</Fact>
            </>
          )}
        </dl>
        <p className="mt-4">This is an invoice, not a receipt.</p>
      </Card>
      {item.status === 'issued' && !item.isOwn && (
        <Card title="Void this invoice">
          {item.hasMoney ? (
            <p>Money was applied to it, so it cannot be voided.</p>
          ) : (
            <>
              <p className="mb-3 max-w-prose">
                An issued invoice never changes. If something is wrong, void it and issue a
                replacement. It stays on record, and the member is told not to pay it.
              </p>
              <ActionForm action={voidInvoiceAction} submit="Void the invoice" variant="danger">
                <input type="hidden" name="invoice" value={item.id} />
                <input type="hidden" name="reference" value={item.reference} />
                <TextAreaField
                  label="Reason"
                  hint="For staff. The member does not see it."
                  name="reason"
                  minLength={5}
                  maxLength={1000}
                  required
                />
              </ActionForm>
            </>
          )}
        </Card>
      )}
      {item.status === 'void' && !item.replacedBy && !item.isOwn && (
        <p>
          <Link
            href={`${path}/new?member=${item.memberId}&replaces=${item.id}`}
            className={buttonClass('secondary')}
          >
            Issue a replacement
          </Link>
        </p>
      )}
    </>
  );
}
