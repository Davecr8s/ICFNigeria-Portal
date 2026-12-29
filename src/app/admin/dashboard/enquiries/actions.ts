'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { accessTo } from '@/app/routes';
import { NoticeError, settleEnquiry, type NoticeProblem } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const path = '/admin/dashboard/enquiries';
const problems: Partial<Record<NoticeProblem, string>> = {
  closed: 'This is not open yet.',
  not_open: 'Somebody else already marked this one. Reload the page.',
};

export async function settleEnquiryAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await settleEnquiry(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof NoticeError)) throw error;
    return refused(problems[error.code] ?? 'You cannot do this.', error.code);
  }
  revalidatePath(path);
  return { done: 'Marked, and the words are erased.' };
}
