'use server';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  checkOwnPayment,
  createPaymentGateway,
  createPracticeGateway,
  FinanceError,
  getOwnPayment,
  paymentsOpen,
  practiceOutcomes,
  startPayment,
  type AttemptStatus,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export async function startPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/payment'));
  let reference: string;
  try {
    if (!paymentsOpen()) throw new FinanceError('payments_closed');
    const input = Object.fromEntries(form);
    reference = await startPayment(getDatabase(), createPaymentGateway(getEnv()), actor, input);
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return { error: financeProblems[error.code] };
  }
  redirect(`/payment?attempt=${reference}`);
}

/** The page asks this after someone returns. The answer comes from the provider, not from the address. */
export async function checkPaymentAction(reference: string): Promise<AttemptStatus | null> {
  const actor = await requirePermission(...accessTo('/payment'));
  if (!paymentsOpen()) return null;
  try {
    return await checkOwnPayment(getDatabase(), createPaymentGateway(getEnv()), actor, reference);
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return null;
  }
}

/** Development and tests only: plays the part of the provider's page. */
export async function practiceAction(form: FormData): Promise<void> {
  const actor = await requirePermission(...accessTo('/payment/practice'));
  const gateway = createPracticeGateway(getEnv());
  const outcome = practiceOutcomes.find((one) => one === form.get('outcome')) ?? null;
  const payment = await getOwnPayment(getDatabase(), actor, String(form.get('attempt')));
  if (!payment) redirect('/payment');
  const back = new URL(await gateway.settle(payment.reference, outcome));
  redirect(`${back.pathname}${back.search}`);
}
