'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { noticeProblems } from '@/app/notice-words';
import { accessTo } from '@/app/routes';
import {
  cancelNotice,
  decideNotice,
  NoticeError,
  saveNotice,
  submitNotice,
  withdrawNotice,
} from '@/modules/notifications';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const page = '/staff/notices';

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  input: object,
  done: string,
  confirm?: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(page));
  if (confirm) requireConfirmation(actor, confirm);
  try {
    await command(getDatabase(), actor, input);
  } catch (error) {
    if (error instanceof NoticeError) return refused(noticeProblems[error.code], error.code);
    throw error;
  } finally {
    revalidatePath('/staff', 'layout');
  }
  return { done };
}

export async function saveNoticeAction(_: FormState, form: FormData) {
  let id = '';
  const answer = await run(
    async (db, actor, input) => {
      id = await saveNotice(db, actor, input);
    },
    {
      ...Object.fromEntries(form),
      notice: form.get('notice') ?? undefined,
      audience: form.getAll('audience'),
    },
    'Saved.',
  );
  if (answer.done && !form.get('notice')) redirect(`${page}?notice=${id}`);
  return answer;
}
export async function submitNoticeAction(_: FormState, form: FormData) {
  return run(submitNotice, Object.fromEntries(form), 'Sent for approval.');
}
export async function decideNoticeAction(_: FormState, form: FormData) {
  return run(
    decideNotice,
    Object.fromEntries(form),
    'Your decision has been recorded.',
    `${page}?notice=${encodeURIComponent(String(form.get('notice')))}`,
  );
}
export async function withdrawNoticeAction(_: FormState, form: FormData) {
  return run(withdrawNotice, Object.fromEntries(form), 'Taken back. You can change it now.');
}
export async function cancelNoticeAction(_: FormState, form: FormData) {
  return run(cancelNotice, Object.fromEntries(form), 'Cancelled. Nobody will get it.');
}
