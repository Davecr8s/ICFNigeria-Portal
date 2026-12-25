import Link from 'next/link';
import { startPaymentAction } from '@/app/(portal)/payment/actions';
import { formatMoney, type OwnInvoice, type OwnPayment } from '@/modules/finance';
import { buttonClass } from '@/ui/button';
import { SelectField } from '@/ui/field';
import { ActionForm } from './action-form';
import { PayerFields } from './payer-fields';

/** Paying one invoice, or what became of a payment that is on its way. */
export function PayOnline({ bill, payments }: { bill: OwnInvoice; payments: OwnPayment[] }) {
  // Also on a settled invoice: a second payment for it is held, and the person must know.
  const current =
    payments.find((one) => one.invoiceId === bill.id && one.status === 'mismatched') ??
    payments.find((one) => one.invoiceId === bill.id);
  if (current) {
    const done = current.status === 'verified' || current.status === 'mismatched';
    return (
      <div className="border-line mt-5 border-t pt-5">
        <p className="mb-3 max-w-prose">
          {done
            ? 'The payment provider reported an online payment that is not recorded on this invoice. Do not pay again.'
            : 'You started an online payment for this invoice.'}
        </p>
        <Link
          href={`/payment?attempt=${current.reference}${done ? '' : '&returned=1'}`}
          className={buttonClass('secondary')}
        >
          See this payment<span className="sr-only"> for {bill.reference}</span>
        </Link>
      </div>
    );
  }
  if (bill.status !== 'issued' || (bill.balanceMinor ?? 0n) <= 0n) return null;
  const next = bill.plan?.next;
  const other = bill.payer && bill.payer !== bill.beneficiary ? bill.payer : '';
  return (
    <div className="border-line mt-5 border-t pt-5">
      <ActionForm action={startPaymentAction} submit="Pay online" about={bill.reference}>
        <input type="hidden" name="invoice" value={bill.id} />
        {next && (
          <SelectField label="How much to pay now" name="part" defaultValue="next">
            <option value="next">
              Part {next.position}: {formatMoney(next.amountMinor, bill.currency)}
            </option>
            <option value="whole">
              The whole balance: {formatMoney(bill.balanceMinor!, bill.currency)}
            </option>
          </SelectField>
        )}
        <PayerFields kind={other ? (bill.payerKind ?? 'organisation') : 'member'} name={other} />
        <p>
          {next
            ? 'You pay'
            : `You pay the whole balance of ${formatMoney(bill.balanceMinor!, bill.currency)}`}{' '}
          on the payment provider&apos;s page. Nothing is taken when you press this button.
        </p>
      </ActionForm>
    </div>
  );
}
