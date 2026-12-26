'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { financeProblems } from '@/app/finance-words';
import { accessTo } from '@/app/routes';
import {
  addFee,
  copySchedule,
  createSchedule,
  decideSchedule,
  FinanceError,
  removeFee,
  retireSchedule,
  submitSchedule,
  updateSchedule,
  withdrawSchedule,
} from '@/modules/finance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const drafts = '/staff/finance/fees';
const approvals = '/staff/fees';

async function run<T>(command: () => Promise<T>): Promise<{ error: string } | { result: T }> {
  try {
    return { result: await command() };
  } catch (error) {
    if (!(error instanceof FinanceError)) throw error;
    return refused(financeProblems[error.code], error.code);
  } finally {
    revalidatePath(drafts);
    revalidatePath(approvals);
  }
}
const said = (answer: { error: string } | { result: unknown }, done: string): FormState =>
  'error' in answer ? answer : { done };

export async function createScheduleAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(drafts));
  const answer = await run(() => createSchedule(getDatabase(), actor, Object.fromEntries(form)));
  if ('error' in answer) return answer;
  redirect(`${drafts}?item=${answer.result}`);
}
export async function copyScheduleAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(drafts));
  const answer = await run(() => copySchedule(getDatabase(), actor, Object.fromEntries(form)));
  if ('error' in answer) return answer;
  redirect(`${drafts}?item=${answer.result}`);
}
export async function updateScheduleAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(drafts));
  return said(
    await run(() => updateSchedule(getDatabase(), actor, Object.fromEntries(form))),
    'The details have been saved.',
  );
}
export async function addFeeAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(drafts));
  const input = { ...Object.fromEntries(form), globalStatuses: form.getAll('globalStatuses') };
  return said(await run(() => addFee(getDatabase(), actor, input)), 'The fee has been added.');
}
export async function removeFeeAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(drafts));
  return said(
    await run(() => removeFee(getDatabase(), actor, Object.fromEntries(form))),
    'The fee has been removed.',
  );
}
export async function submitScheduleAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(drafts));
  return said(
    await run(() => submitSchedule(getDatabase(), actor, Object.fromEntries(form))),
    'The fees have been sent for approval.',
  );
}
export async function withdrawScheduleAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(drafts));
  return said(
    await run(() => withdrawSchedule(getDatabase(), actor, Object.fromEntries(form))),
    'The request has been withdrawn.',
  );
}

const back = (form: FormData) =>
  `${approvals}?item=${encodeURIComponent(String(form.get('schedule')))}`;
export async function decideScheduleAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(approvals));
  requireConfirmation(actor, back(form));
  return said(
    await run(() => decideSchedule(getDatabase(), actor, Object.fromEntries(form))),
    'Your decision has been recorded.',
  );
}
export async function retireScheduleAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(approvals));
  requireConfirmation(actor, back(form));
  return said(
    await run(() => retireSchedule(getDatabase(), actor, Object.fromEntries(form))),
    'No new invoice can use these fees.',
  );
}
