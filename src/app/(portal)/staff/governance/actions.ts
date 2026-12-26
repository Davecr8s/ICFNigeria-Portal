'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { recordProblems } from '@/app/record-words';
import { accessTo, type ProtectedPath } from '@/app/routes';
import {
  closeToBoard,
  decideMinutes,
  endDecisionLink,
  linkDecision,
  RecordError,
  recordDecision,
  saveMinutes,
  submitMinutes,
  withdrawMinutes,
} from '@/modules/governance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const register = '/staff/governance';
const decisions = '/staff/governance/decisions';

async function run<T>(
  path: ProtectedPath,
  command: (db: Database, actor: Actor, input: Record<string, unknown>) => Promise<T>,
  form: FormData,
  done: string,
  confirm?: string,
): Promise<FormState & { result?: T }> {
  const actor = await requirePermission(...accessTo(path));
  if (confirm) requireConfirmation(actor, confirm);
  try {
    const result = await command(getDatabase(), actor, Object.fromEntries(form));
    return { done, result };
  } catch (error) {
    if (!(error instanceof RecordError)) throw error;
    return { error: recordProblems[error.code] };
  } finally {
    revalidatePath('/staff', 'layout');
    revalidatePath('/board', 'layout');
  }
}
const said = ({ done, error }: FormState): FormState => ({ done, error });

export async function saveMinutesAction(_: FormState, form: FormData) {
  const attachments = [...form].flatMap(([name, use]) =>
    name.startsWith('use:') ? [{ file: name.slice(4), use }] : [],
  );
  const state = await run(
    register,
    (db, actor, input) => saveMinutes(db, actor, { ...input, attachments }),
    form,
    'Saved as a new version.',
  );
  if (state.result && !form.get('minutes')) redirect(`${register}?meeting=${state.result}`);
  return said(state);
}
export async function submitMinutesAction(_: FormState, form: FormData) {
  return said(await run(register, submitMinutes, form, 'Sent for approval.'));
}
export async function withdrawMinutesAction(_: FormState, form: FormData) {
  return said(
    await run(register, withdrawMinutes, form, 'Withdrawn. Save a new version to go on.'),
  );
}
export async function decideMinutesAction(_: FormState, form: FormData) {
  const here = `${register}?meeting=${encodeURIComponent(String(form.get('minutes')))}`;
  return said(await run(register, decideMinutes, form, 'Your decision has been recorded.', here));
}
export async function standInForMinutesAction(_: FormState, form: FormData) {
  const page = '/staff/minutes';
  return said(await run(page, decideMinutes, form, 'Your decision has been recorded.', page));
}
export async function closeToBoardAction(_: FormState, form: FormData) {
  return said(await run(register, closeToBoard, form, 'Closed. The Board cannot open it now.'));
}
export async function recordDecisionAction(_: FormState, form: FormData) {
  const state = await run(decisions, recordDecision, form, 'Saved.');
  if (state.result && !form.get('decision')) redirect(`${decisions}?decision=${state.result}`);
  return said(state);
}
export async function linkDecisionAction(_: FormState, form: FormData) {
  return said(await run(decisions, linkDecision, form, 'Joined.'));
}
export async function endDecisionLinkAction(_: FormState, form: FormData) {
  return said(await run(decisions, endDecisionLink, form, 'The link has ended.'));
}
