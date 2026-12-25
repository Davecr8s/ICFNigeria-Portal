import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { accessTo, labelOf } from '@/app/routes';
import { formatMoney, gatewayReady, getOwnPayment } from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import type { SearchParams } from '@/ui/queue-state';
import { Alert } from '@/ui/status';
import { practiceAction } from '../actions';

export const metadata: Metadata = { title: labelOf('/payment/practice') };

const choices = [
  ['succeeded', 'The payment succeeds'],
  ['failed', 'The payment fails'],
  ['wrong_amount', 'Another amount is paid'],
  ['wrong_currency', 'Another currency is paid'],
  ['', 'Leave without finishing'],
] as const;

/** Stands in for the provider's page. Staging and production refuse to start with it switched on. */
export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requirePermission(...accessTo('/payment/practice'));
  if (!gatewayReady(getEnv())) notFound();
  const { attempt } = await searchParams;
  const payment = await getOwnPayment(getDatabase(), actor, String(attempt ?? ''));
  if (!payment) notFound();
  return (
    <>
      <h1 className="text-title">{labelOf('/payment/practice')}</h1>
      <Alert tone="warning" title="This is practice. No money moves.">
        It stands in for the payment provider&apos;s page. Never type card or bank details here.
      </Alert>
      <Card title={`Pay ${formatMoney(payment.amountMinor, payment.currency)}`}>
        <p className="mb-4 wrap-anywhere">Payment {payment.reference}. Choose what happens:</p>
        <form action={practiceAction} className="flex flex-wrap gap-3">
          <input type="hidden" name="attempt" value={payment.reference} />
          {choices.map(([outcome, words]) => (
            <Button
              key={outcome}
              type="submit"
              name="outcome"
              value={outcome}
              variant={outcome === 'succeeded' ? 'primary' : 'secondary'}
            >
              {words}
            </Button>
          ))}
        </form>
      </Card>
    </>
  );
}
