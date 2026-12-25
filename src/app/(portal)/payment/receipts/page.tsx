import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { correctionKindNames } from '@/app/finance-words';
import { formatDate } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, getReceipt, listOwnReceipts, type ReceiptView } from '@/modules/finance';
import { auditRefusal, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { Table } from '@/ui/table';
import { PrintButton } from './print-button';

const path = '/payment/receipts';
export const metadata: Metadata = { title: labelOf(path) };
const link = 'text-indigo inline-block py-1 font-semibold underline';

/**
 * A person's receipts, or one of them. Open to former members too, because a receipt is about money they paid. A
 * receipt that is missing and one that belongs to someone else look the same.
 */
export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo(path));
  const { item } = await searchParams;
  if (typeof item !== 'string') return <Own actor={actor} />;
  const reference = /^[\w-]{3,60}$/.test(item) ? item : 'unreadable';
  const receipt = await getReceipt(getDatabase(), actor, reference);
  if (!receipt) {
    await auditRefusal(actor, 'receipt', reference);
    notFound();
  }
  return <Receipt receipt={receipt} />;
}

async function Own({ actor }: { actor: Actor }) {
  const rows =
    decide(actor, 'own_receipt:view') === 'allowed'
      ? await listOwnReceipts(getDatabase(), actor)
      : [];
  return (
    <>
      <h1 className="text-title">{labelOf(path)}</h1>
      <p className="max-w-prose">
        One receipt for each confirmed payment on your invoices. You can print it or save it as a
        PDF.
      </p>
      <Table
        caption="Receipts"
        rows={rows}
        rowKey={(row) => row.reference}
        empty="You have no receipts. A receipt appears once a payment is confirmed and on your invoice"
        columns={[
          {
            header: 'Receipt',
            cell: (row) => (
              <Link href={`${path}?item=${row.reference}`} prefetch={false} className={link}>
                {row.reference}
              </Link>
            ),
          },
          { header: 'Paid', cell: (row) => formatDate(row.paidAt) },
          { header: 'For', cell: (row) => row.purpose },
          { header: 'Invoice', cell: (row) => row.invoice },
          {
            header: 'Amount',
            numeric: true,
            cell: (row) => (
              <>
                {formatMoney(row.amountMinor, row.currency)}
                {row.corrected && <span className="block text-sm">Corrected later</span>}
              </>
            ),
          },
        ]}
      />
    </>
  );
}

function Receipt({ receipt }: { receipt: ReceiptView }) {
  const money = (minor: bigint) => formatMoney(minor, receipt.currency);
  const part = receipt.balanceMinor !== null && receipt.balanceMinor > 0n;
  return (
    <>
      <p className="flex flex-wrap items-center gap-x-8 gap-y-3 print:hidden">
        <PrintButton />
        {receipt.isOwn ? (
          <Link href={path} className={link}>
            All your receipts
          </Link>
        ) : (
          <Link
            href={`/staff/finance/accounts/payment?item=${encodeURIComponent(receipt.payment)}`}
            className={link}
          >
            Back to the payment
          </Link>
        )}
      </p>
      {receipt.corrections.length > 0 && (
        <Alert tone="warning" title="This payment was corrected later">
          {receipt.corrections
            .map(
              (one) =>
                `${correctionKindNames[one.kind]} ${one.reference} on ${formatDate(one.postedAt)}.`,
            )
            .join(' ')}{' '}
          Of this payment, {money(receipt.remainsMinor)} still counts for the invoice. The receipt
          below shows what was received at the time.
        </Alert>
      )}
      <article className="border-line rounded-panel max-w-3xl border bg-white p-6 md:p-10 print:max-w-none print:border-0 print:p-0">
        <div className="border-line flex flex-wrap items-start justify-between gap-6 border-b pb-6">
          <div>
            {/* next/image writes inline styles, which the security policy blocks. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/icf-nigeria-318.webp" alt="ICF Nigeria" width={106} height={44} />
            <h1 className="text-title mt-5">Receipt</h1>
            <p className="text-ink font-semibold">{receipt.reference}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-muted text-sm font-semibold">
              {part ? 'Part payment' : receipt.balanceMinor === null ? 'Payment' : 'Full payment'}
            </p>
            <p className="text-ink text-heading font-bold tabular-nums">
              {money(receipt.amountMinor)}
            </p>
            <p>Payment confirmed</p>
          </div>
        </div>
        <dl className="grid gap-x-8 gap-y-5 py-6 sm:grid-cols-2 print:grid-cols-2">
          <Item label="Paid by">{receipt.payer}</Item>
          <Item label="For">
            {receipt.beneficiary}
            {receipt.chapterId && `, Chapter ID ${receipt.chapterId}`}
          </Item>
          <Item label="Purpose">{receipt.purpose}</Item>
          <Item label="Day of payment">{formatDate(receipt.paidAt)}</Item>
          <Item label="Way">
            {receipt.channel === 'gateway' ? 'Online payment' : 'Bank transfer'}
          </Item>
          <Item label="Payment reference">{receipt.payment}</Item>
          <Item label="Invoice">
            {receipt.invoice}, {money(receipt.invoiceMinor)}
          </Item>
          {receipt.balanceMinor !== null && (
            <Item label="Left to pay after this payment">{money(receipt.balanceMinor)}</Item>
          )}
          <Item label="Receipt issued">{formatDate(receipt.issuedAt)}</Item>
        </dl>
        <p className="border-line max-w-prose border-t pt-6 text-sm">
          Issued by ICF Nigeria. This receipt is not an invoice. It shows that the payment was
          confirmed and put on the invoice above. It does not show when a payment provider pays the
          money out to ICF Nigeria&apos;s bank.
        </p>
      </article>
    </>
  );
}

const Item = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-muted text-sm font-semibold">{label}</dt>
    <dd className="text-ink wrap-anywhere">{children}</dd>
  </div>
);
