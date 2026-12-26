'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { financeProblems } from '@/app/finance-words';
import { accessTo, type ProtectedPath } from '@/app/routes';
import {
  cancelRefund,
  decideClosure,
  decideCorrection,
  decidePlan,
  endPlan,
  FinanceError,
  recordHeld,
  recordRefund,
  requestClosure,
  requestCorrection,
  requestPlan,
  resolveNotice,
  withdrawClosure,
  withdrawCorrection,
  withdrawPlan,
} from '@/modules/finance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

type Command = (db: Database, actor: Actor, input: unknown) => Promise<unknown>;

/** Every command checks the permission, the record and the person again. */
async function run(
  actor: Actor,
  command: Command,
  input: unknown,
  done: string,
): Promise<FormState> {
  try {
    await command(getDatabase(), actor, input);
    return { done };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  } finally {
    revalidatePath('/staff', 'layout');
  }
}
const withItem = (path: ProtectedPath, form: FormData, name: string) =>
  `${path}?item=${encodeURIComponent(String(form.get(name)))}`;

const payment = '/staff/finance/accounts/payment';
const corrections = '/staff/finance/corrections';
const exceptions = '/staff/finance/exceptions';
const invoices = '/staff/finance/invoices';
const approvals = '/staff/corrections';

export async function requestCorrectionAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(payment));
  return run(actor, requestCorrection, Object.fromEntries(form), 'Sent for approval.');
}
export async function withdrawCorrectionAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(corrections));
  return run(actor, withdrawCorrection, Object.fromEntries(form), 'Withdrawn.');
}
/** Not redirected to confirm first: the page shows that link, so that no file is sent in vain. */
export async function recordRefundAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(corrections));
  return run(actor, recordRefund, Object.fromEntries(form), 'Recorded.');
}
export async function cancelRefundAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(corrections));
  return run(actor, cancelRefund, Object.fromEntries(form), 'Stopped. Nothing was refunded.');
}

export async function recordHeldAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(exceptions));
  requireConfirmation(actor, withItem(exceptions, form, 'attempt'));
  const result = await run(actor, recordHeld, Object.fromEntries(form), 'Recorded as received.');
  // The question is gone, so show the payment that took its place.
  if (result.done) redirect(withItem(payment, form, 'reference'));
  return result;
}
export async function requestClosureAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(exceptions));
  return run(actor, requestClosure, Object.fromEntries(form), 'Sent for approval.');
}
export async function withdrawClosureAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(exceptions));
  return run(actor, withdrawClosure, Object.fromEntries(form), 'Withdrawn.');
}
export async function resolveNoticeAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(exceptions));
  return run(actor, resolveNotice, Object.fromEntries(form), 'The notice is dealt with.');
}

export async function requestPlanAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(invoices));
  const amounts = form.getAll('amount').map(String);
  const days = form.getAll('dueOn').map(String);
  const parts = amounts.map((amount, index) => ({ amount, dueOn: days[index] ?? '' }));
  const input = { ...Object.fromEntries(form), parts };
  return run(actor, requestPlan, input, 'The President has been asked to decide.');
}
export async function withdrawPlanAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(invoices));
  return run(actor, withdrawPlan, Object.fromEntries(form), 'Withdrawn.');
}
export async function endPlanAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(invoices));
  return run(actor, endPlan, Object.fromEntries(form), 'Ended. The whole balance is due.');
}

async function decided(command: Command, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(approvals));
  requireConfirmation(actor, approvals);
  return run(actor, command, Object.fromEntries(form), 'Your decision is recorded.');
}
export const decideCorrectionAction = async (_: FormState, form: FormData) =>
  decided(decideCorrection, form);
export const decideClosureAction = async (_: FormState, form: FormData) =>
  decided(decideClosure, form);
export const decidePlanAction = async (_: FormState, form: FormData) => decided(decidePlan, form);
