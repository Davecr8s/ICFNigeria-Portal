'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  IdentityError,
  requestOwnChange,
  withdrawMemberRequest,
  type IdentityProblem,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

const path = '/member/profile';
const problems: Partial<Record<IdentityProblem, string>> = {
  invalid_input: 'Check each field. The reason needs at least 5 characters.',
  invalid_file: 'Add a document that you have not sent before.',
  already_requested: 'You already have a request like this waiting.',
  nothing_to_change: 'That is what your record already shows.',
  not_open: 'This was already settled. Reload the page.',
  too_many: 'You have sent many requests. Try again in an hour.',
};

async function run(
  command: typeof requestOwnChange | typeof withdrawMemberRequest,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    revalidatePath(path);
    return { error: problems[error.code] ?? 'This change is not possible here.' };
  }
  revalidatePath(path);
  return { done };
}
export async function requestOwnChangeAction(_: FormState, form: FormData) {
  return run(requestOwnChange, form, 'Sent. Membership will look at it.');
}
export async function withdrawOwnRequestAction(_: FormState, form: FormData) {
  return run(withdrawMemberRequest, form, 'Your request has been withdrawn.');
}
