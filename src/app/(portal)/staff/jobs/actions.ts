'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { JobActionError, retryFailedJob, type JobProblem } from '@/modules/notifications';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const messages: Record<JobProblem, string> = {
  not_allowed: 'Your role does not allow this.',
  invalid_input: 'Give a reason of at least five characters.',
  not_open: 'This has already been dealt with. Reload the page.',
};

export async function retryJobAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/staff/jobs'));
  try {
    await retryFailedJob(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof JobActionError) return { error: messages[error.code] };
    throw error;
  }
  revalidatePath('/staff/jobs');
  return { done: 'Queued again.' };
}
