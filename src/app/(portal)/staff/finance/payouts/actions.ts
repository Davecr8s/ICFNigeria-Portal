'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  agreePayout,
  decideExplanation,
  discardPayoutFile,
  explainDifference,
  FinanceError,
  importPayout,
  withdrawExplanation,
} from '@/modules/finance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

/** Every command checks the permission, the record and the person again. */
async function run(work: () => Promise<string>): Promise<FormState> {
  try {
    return { done: await work() };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    const words = financeProblems[error.code];
    return { error: error.detail ? `${words} See: ${error.detail}.` : words };
  } finally {
    revalidatePath('/staff', 'layout');
  }
}

const payouts = '/staff/finance/payouts';
export async function importPayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(payouts));
  return run(async () => {
    const result = await importPayout(getDatabase(), actor, Object.fromEntries(form));
    return `Added ${result.lines} ${result.lines === 1 ? 'line' : 'lines'}. ${result.differences === 0 ? 'All of them agree with the recorded payments.' : `${result.differences} do not agree. See Differences.`}`;
  });
}
export async function discardPayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(payouts));
  return run(async () => {
    await discardPayoutFile(getDatabase(), actor, Object.fromEntries(form));
    return 'Thrown away.';
  });
}
export async function agreePayoutAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(payouts));
  requireConfirmation(actor, `${payouts}?item=${encodeURIComponent(String(form.get('payout')))}`);
  return run(async () => {
    await agreePayout(getDatabase(), actor, Object.fromEntries(form));
    return 'Agreed. This payout is in the bank.';
  });
}

const differences = '/staff/finance/differences';
export async function explainAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(differences));
  return run(async () => {
    await explainDifference(getDatabase(), actor, Object.fromEntries(form));
    return 'Sent for approval.';
  });
}
export async function withdrawExplanationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(differences));
  return run(async () => {
    await withdrawExplanation(getDatabase(), actor, Object.fromEntries(form));
    return 'Withdrawn.';
  });
}

const approvals = '/staff/corrections';
export async function decideExplanationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(approvals));
  requireConfirmation(actor, approvals);
  return run(async () => {
    await decideExplanation(getDatabase(), actor, Object.fromEntries(form));
    return 'Your decision is recorded.';
  });
}
