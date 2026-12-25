import Link from 'next/link';
import { formatDate } from '@/app/format';
import { PayOnline } from '@/app/pay-online';
import { formatMoney, type OwnInvoice, type OwnPayment } from '@/modules/finance';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { Chip, type Tone } from '@/ui/status';

const day = (date: string) => formatDate(new Date(`${date}T12:00Z`));
const standing: Record<NonNullable<OwnInvoice['billing']>, [Tone, string]> = {
  due: ['warning', 'Payment due'],
  part_paid: ['warning', 'Part paid'],
  paid: ['success', 'Paid'],
  overpaid: ['info', 'Overpaid'],
  exempt: ['info', 'Exempt'],
};

/** What a person was asked to pay. Never worded as proof that anything was paid. */
export function OwnInvoices({
  invoices,
  payments,
}: {
  invoices: OwnInvoice[];
  /** Online payments on their way. Null while paying online is closed. */
  payments: OwnPayment[] | null;
}) {
  if (!invoices.length) return <PageState kind="empty" title="You have no invoices" />;
  return (
    <>
      <p className="max-w-prose">
        An invoice says what is owed. <strong>This is not a receipt.</strong>{' '}
        {payments
          ? 'Your balance changes only when ICF Nigeria has recorded a confirmed payment.'
          : 'You cannot pay in the portal yet: follow the instructions that ICF Nigeria gives you, and quote the invoice number.'}
      </p>
      <p>
        <Link href="/payment/history" className={buttonClass('secondary')}>
          Your payment history
        </Link>
      </p>
      {invoices.map((bill) => {
        const [tone, words] = bill.billing
          ? standing[bill.billing]
          : (['neutral', 'Void'] as const);
        return (
          <Card
            key={bill.id}
            title={`Invoice ${bill.reference}`}
            status={<Chip tone={tone}>{words}</Chip>}
          >
            {bill.status === 'void' && (
              <p className="mb-4 font-semibold">This invoice was cancelled. Do not pay it.</p>
            )}
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <Item label="For">{bill.beneficiary}</Item>
              {bill.payer && bill.payer !== bill.beneficiary && (
                <Item label="Paid by">{bill.payer}</Item>
              )}
              {bill.renewalYear && (
                <Item label="Membership year">
                  {bill.renewalYear}
                  {bill.termStartsOn &&
                    bill.termEndsOn &&
                    `, ${day(bill.termStartsOn)} to ${day(bill.termEndsOn)}`}
                </Item>
              )}
              {bill.tierName && <Item label="Tier">{bill.tierName}</Item>}
              {bill.issuedAt && <Item label="Issued">{formatDate(bill.issuedAt)}</Item>}
              {bill.dueOn && bill.status === 'issued' && <Item label="Due">{day(bill.dueOn)}</Item>}
            </dl>
            <ul className="divide-line border-line mt-5 divide-y border-y">
              {bill.lines.map((line) => (
                <li key={line.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
                  <span className="wrap-anywhere">
                    {line.description}
                    {line.quantity > 1 && `, ${line.quantity} times`}
                  </span>
                  <span className="text-ink tabular-nums">
                    {formatMoney(line.amountMinor, bill.currency)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 grid gap-2">
              <Sum label="Total" value={formatMoney(bill.totalMinor, bill.currency)} />
              {bill.balanceMinor !== null && bill.allocatedMinor !== null && (
                <>
                  <Sum
                    label="Confirmed payments"
                    value={formatMoney(bill.allocatedMinor, bill.currency)}
                  />
                  <Sum
                    label="Balance"
                    value={formatMoney(
                      bill.balanceMinor > 0n ? bill.balanceMinor : 0n,
                      bill.currency,
                    )}
                  />
                </>
              )}
            </dl>
            {bill.receipts.length > 0 && (
              <div className="mt-4">
                <h3 className="text-ink font-semibold">Receipts</h3>
                <ul>
                  {bill.receipts.map((one) => (
                    <li key={one.reference}>
                      <Link
                        href={`/payment/receipts?item=${one.reference}`}
                        prefetch={false}
                        className="text-indigo inline-block py-1 font-semibold underline"
                      >
                        {one.reference}
                      </Link>
                      : {formatMoney(one.amountMinor, one.currency)}, paid {formatDate(one.paidAt)}
                      {one.corrected &&
                        '. This payment was corrected later. The balance above counts.'}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {bill.plan && (
              <div className="mt-4">
                <h3 className="text-ink font-semibold">You may pay in parts</h3>
                <ul>
                  {bill.plan.parts.map((part) => (
                    <li key={part.position}>
                      Part {part.position}: {formatMoney(part.amountMinor, bill.currency)}, due{' '}
                      {day(part.dueOn)}
                      {part.leftMinor === 0n
                        ? ', paid'
                        : part.leftMinor !== null &&
                          part.leftMinor < part.amountMinor &&
                          `, ${formatMoney(part.leftMinor, bill.currency)} left`}
                    </li>
                  ))}
                </ul>
                {bill.renewalYear && (
                  <p>Your membership starts or renews once every part is paid.</p>
                )}
              </div>
            )}
            {payments && <PayOnline bill={bill} payments={payments} />}
          </Card>
        );
      })}
    </>
  );
}

const Item = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-muted text-sm font-semibold">{label}</dt>
    <dd className="text-ink wrap-anywhere">{children}</dd>
  </div>
);
const Sum = ({ label, value }: { label: string; value: string }) => (
  <div className="text-ink flex justify-between gap-6 font-semibold">
    <dt>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);
