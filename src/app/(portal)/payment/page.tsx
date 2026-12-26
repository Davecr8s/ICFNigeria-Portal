import type { Metadata } from 'next';
import Link from 'next/link';
import { formatTime } from '@/app/format';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, getOwnPayment, type OwnPayment } from '@/modules/finance';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { RefreshWhileChecking } from '../application/form/refresh';
import { Watch } from './watch';

export const metadata: Metadata = { title: labelOf('/payment') };

/**
 * One payment attempt. `returned` in the address only changes the words: it says that the person came back,
 * never that anything was paid. The status comes from our own record of the provider's answer.
 */
export default async function PaymentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo('/payment'));
  // An applicant without a member record has no payments, and is told so.
  await requireStanding(actor, 'current', 'waiting', 'none');
  const params = await searchParams;
  const reference = typeof params.attempt === 'string' ? params.attempt.slice(0, 100) : '';
  const payment = await getOwnPayment(getDatabase(), actor, reference);
  const invoices = (
    <Link
      href={decide(actor, 'member_area:view') === 'allowed' ? '/member/billing' : '/application'}
      className={buttonClass('secondary')}
    >
      See your invoices
    </Link>
  );
  return (
    <>
      <h1 className="text-title">{labelOf('/payment')}</h1>
      {payment ? (
        <>
          <Status payment={payment} returned={params.returned === '1'} />
          <Card title="What this payment is for" action={invoices}>
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <Fact label="Amount">{formatMoney(payment.amountMinor, payment.currency)}</Fact>
              <Fact label="Invoice">{payment.invoice}</Fact>
              <Fact label="For">{payment.beneficiary}</Fact>
              <Fact label="Paid by">{payment.payer}</Fact>
              <Fact label="Purpose">{payment.purpose}</Fact>
              <Fact label="Payment reference">{payment.reference}</Fact>
            </dl>
          </Card>
        </>
      ) : (
        <PageState kind="empty" title="There is no such payment" action={invoices} />
      )}
    </>
  );
}

function Status({ payment, returned }: { payment: OwnPayment; returned: boolean }) {
  const credit = BigInt(payment.creditMinor ?? 0);
  switch (payment.status) {
    case 'verified':
      if (payment.receipt)
        return (
          <Alert tone="success" title="Your payment is recorded">
            <Link
              href={`/payment/receipts?item=${payment.receipt}`}
              prefetch={false}
              className="text-indigo font-semibold underline"
            >
              Your receipt number is {payment.receipt}.
            </Link>{' '}
            The payment provider confirmed the payment. Your invoice shows the balance.
            {credit > 0n &&
              ` ${formatMoney(credit, payment.currency)} was not needed and is kept as credit. Contact ICF Nigeria about it.`}
          </Alert>
        );
      if (payment.posted)
        return (
          <Alert tone="info" title="ICF Nigeria received this payment">
            Your invoice did not need this money, so it is kept as credit. Contact ICF Nigeria about
            it, and quote the payment reference.
          </Alert>
        );
      if (payment.hold)
        return (
          <Alert tone="warning" title="ICF Nigeria must check this payment">
            The payment provider confirmed it, but your invoice was already settled or cancelled. Do
            not pay again. Quote the payment reference if you contact ICF Nigeria.
          </Alert>
        );
      return (
        <Alert tone="info" title="The payment provider confirmed this payment">
          It will be on your invoice in a few minutes. Do not pay again. This is not a receipt.
          <RefreshWhileChecking />
        </Alert>
      );
    case 'mismatched':
      return (
        <Alert tone="warning" title="ICF Nigeria must check this payment">
          The payment provider reported another amount or currency than your invoice. Do not pay
          again. Quote the payment reference if you contact ICF Nigeria.
        </Alert>
      );
    case 'failed':
      return (
        <Alert tone="danger" title="This payment did not go through">
          Nothing was recorded on your invoice. You can try again from your invoices. If your bank
          shows that money left your account, do not pay again: contact ICF Nigeria first.
        </Alert>
      );
    case 'expired':
      return (
        <Alert tone="warning" title="This payment ran out of time">
          Do not use its payment page any more. You can start again from your invoices. If your bank
          shows that money left your account, do not pay again: contact ICF Nigeria first.
        </Alert>
      );
  }
  const link = payment.checkoutUrl && (
    // Another site, so a plain link.
    <a
      href={payment.checkoutUrl}
      rel="noreferrer"
      className={buttonClass(returned ? 'secondary' : 'primary')}
    >
      {returned ? 'Go back to the payment page' : 'Continue to the payment page'}
    </a>
  );
  const until = payment.expiresAt && formatTime(payment.expiresAt);
  if (!payment.checkoutUrl)
    return (
      <Card title="Opening the payment page">
        <p className="mb-4 max-w-prose">
          The payment provider has not answered yet. Please wait. Do not start another payment.
        </p>
        <Watch key={payment.status} reference={payment.reference} status={payment.status} />
      </Card>
    );
  if (!returned)
    return (
      <Card title="Ready to pay">
        <p className="mb-4 max-w-prose">
          You pay on the payment provider&apos;s own page. ICF Nigeria never sees your card details.
          Nothing is taken until you confirm it there. The page stays open until {until}.
        </p>
        {link}
      </Card>
    );
  return (
    <Card title="Verifying payment">
      <div className="grid justify-items-start gap-4">
        <p role="status" className="max-w-prose">
          We are asking the payment provider whether your payment arrived. Do not pay again. If you
          did not finish paying, you can go back until {until}.
        </p>
        <Watch key={payment.status} reference={payment.reference} status={payment.status} />
        {link}
      </div>
    </Card>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-muted text-sm font-semibold">{label}</dt>
    <dd className="text-ink wrap-anywhere">{children}</dd>
  </div>
);
