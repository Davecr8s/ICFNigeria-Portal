'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { attemptStateNames, financeProblems, noticeOutcomeNames } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  createPaymentGateway,
  FinanceError,
  paymentsOpen,
  recheckNotice,
  recheckPayment,
  type PaymentGateway,
} from '@/modules/finance';
import { requirePermission } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

async function ask(
  path: '/staff/finance/payments' | '/staff/finance/notices',
  work: (gateway: PaymentGateway) => Promise<string>,
): Promise<FormState> {
  try {
    if (!paymentsOpen()) throw new FinanceError('payments_closed');
    const done = await work(createPaymentGateway(getEnv()));
    revalidatePath(path);
    return { done };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  }
}

export async function recheckPaymentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/staff/finance/payments'));
  return ask('/staff/finance/payments', async (gateway) => {
    const status = await recheckPayment(getDatabase(), gateway, actor, Object.fromEntries(form));
    return status
      ? `Checked. Now: ${attemptStateNames[status]}.`
      : 'The provider did not answer. Nothing changed. Try again later.';
  });
}

export async function recheckNoticeAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/staff/finance/notices'));
  return ask('/staff/finance/notices', async (gateway) => {
    const outcome = await recheckNotice(getDatabase(), gateway, actor, Object.fromEntries(form));
    return outcome === 'received'
      ? 'There is no final answer yet. Nothing changed. Try again later.'
      : `Checked. Now: ${noticeOutcomeNames[outcome]}.`;
  });
}
