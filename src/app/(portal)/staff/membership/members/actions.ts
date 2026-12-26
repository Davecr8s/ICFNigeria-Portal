'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { accessTo } from '@/app/routes';
import {
  cancelInvite,
  decideMemberRequest,
  IdentityError,
  inviteMember,
  requestMemberChange,
  withdrawMemberRequest,
} from '@/modules/identity';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { problems } from './messages';

const path = '/staff/membership/members';

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
  sensitive = false,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  if (sensitive)
    requireConfirmation(actor, `${path}?item=${String(form.get('member')).toUpperCase()}`);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    revalidatePath(path);
    return refused(problems[error.code], error.code);
  }
  revalidatePath(path);
  return { done };
}

export async function requestChangeAction(_: FormState, form: FormData) {
  return run(requestMemberChange, form, 'Sent. Someone else must approve it.');
}
export async function decideRequestAction(_: FormState, form: FormData) {
  return run(decideMemberRequest, form, 'Your decision has been recorded.', true);
}
export async function withdrawRequestAction(_: FormState, form: FormData) {
  return run(withdrawMemberRequest, form, 'The request has been withdrawn.');
}
export async function inviteMemberAction(_: FormState, form: FormData) {
  return run(inviteMember, form, 'The invitation is on its way.', true);
}
export async function cancelInviteAction(_: FormState, form: FormData) {
  return run(cancelInvite, form, 'The invitation has been cancelled.');
}
