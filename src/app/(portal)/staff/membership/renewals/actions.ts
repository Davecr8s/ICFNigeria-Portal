'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { financeProblems } from '@/app/finance-words';
import { accessTo, type ProtectedPath } from '@/app/routes';
import {
  decideCycle,
  decideExemption,
  FinanceError,
  saveCycle,
  stopCycle,
  submitCycle,
  withdrawCycle,
} from '@/modules/finance';
import { renewIfReady } from '@/modules/identity';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const drafts = '/staff/membership/renewals';
const approvals = '/staff/renewals';

async function run(
  path: ProtectedPath,
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  if (path === approvals) requireConfirmation(actor, approvals);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
    return { done };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  } finally {
    revalidatePath(drafts);
    revalidatePath(approvals);
  }
}

export async function saveCycleAction(_: FormState, form: FormData) {
  return run(drafts, saveCycle, form, 'The dates have been saved.');
}
export async function submitCycleAction(_: FormState, form: FormData) {
  return run(drafts, submitCycle, form, 'The dates have been sent for approval.');
}
export async function withdrawCycleAction(_: FormState, form: FormData) {
  return run(drafts, withdrawCycle, form, 'The request has been withdrawn.');
}
export async function decideCycleAction(_: FormState, form: FormData) {
  return run(approvals, decideCycle, form, 'Your decision has been recorded.');
}
export async function stopCycleAction(_: FormState, form: FormData) {
  return run(approvals, stopCycle, form, 'This renewal has been stopped.');
}
export async function decideExemptionAction(_: FormState, form: FormData) {
  return run(
    approvals,
    async (db, actor, input) => {
      const memberId = await decideExemption(db, actor, input);
      // At once, instead of when the worker looks next. Nothing happens if the dues are not settled.
      await renewIfReady(db, memberId);
    },
    form,
    'Your decision has been recorded.',
  );
}
