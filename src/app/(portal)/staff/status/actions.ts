'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { decideMemberRequest, IdentityError, withdrawMemberRequest } from '@/modules/identity';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { problems } from '../membership/members/messages';

const path = '/staff/status';

async function run(
  command: typeof decideMemberRequest,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  requireConfirmation(actor, path);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    revalidatePath(path);
    return { error: problems[error.code] };
  }
  revalidatePath(path);
  return { done };
}
export async function decideStatusAction(_: FormState, form: FormData) {
  return run(decideMemberRequest, form, 'Your decision has been recorded.');
}
export async function withdrawStatusAction(_: FormState, form: FormData) {
  return run(withdrawMemberRequest, form, 'The request has been withdrawn.');
}
