'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { noticeProblems } from '@/app/notice-words';
import { accessTo } from '@/app/routes';
import { addResource, decideResource, NoticeError, removeResource } from '@/modules/notifications';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const page = '/staff/resources';

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
  confirm = false,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(page));
  if (confirm) requireConfirmation(actor, page);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof NoticeError)
      return {
        error:
          error.code === 'invalid_input'
            ? 'Check the details. Add either a PDF or an address that starts with https://, not both.'
            : noticeProblems[error.code],
      };
    throw error;
  } finally {
    revalidatePath('/staff', 'layout');
  }
  return { done };
}

export async function addResourceAction(_: FormState, form: FormData) {
  return run(addResource, form, 'Sent for approval.');
}
export async function decideResourceAction(_: FormState, form: FormData) {
  return run(decideResource, form, 'Your decision has been recorded.', true);
}
export async function removeResourceAction(_: FormState, form: FormData) {
  return run(removeResource, form, 'Done. Members cannot open it.');
}
