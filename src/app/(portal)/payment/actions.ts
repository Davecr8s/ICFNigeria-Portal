'use server';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  checkOwnPayment,
  createPaymentGateway,
  createPracticeGateway,
  FinanceError,
  getOwnPayment,
  noticeSecret,
  paymentsOpen,
  practiceNotice,
  practiceOutcomes,
  signatureHeader,
  startPayment,
  type AttemptStatus,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';

export async function startPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/payment'));
  let reference: string;
  try {
    if (!paymentsOpen()) throw new FinanceError('payments_closed');
    const input = Object.fromEntries(form);
    reference = await startPayment(getDatabase(), createPaymentGateway(getEnv()), actor, input);
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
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

/** A provider tells us from outside, so this one uses the public address too. A lost notice must not matter. */
async function sendPracticeNotice(reference: string) {
  const secret = noticeSecret();
  if (!secret) return;
  const { body, signature } = practiceNotice(reference, secret);
  try {
    await fetch(new URL('/api/webhooks/payments', getEnv().APP_URL), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [signatureHeader]: signature },
      body,
      signal: AbortSignal.timeout(5000),
    });
  } catch (error) {
    logger.warn({ err: (error as Error).name }, 'practice notice not sent');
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
  if (outcome && outcome !== 'failed') await sendPracticeNotice(payment.reference);
  redirect(`${back.pathname}${back.search}`);
}
