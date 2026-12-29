'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { accessTo } from '@/app/routes';
import {
  IdentityError,
  requestMembershipEnd,
  withdrawMemberRequest,
  type IdentityProblem,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const path = '/admin/dashboard/members';
const problems: Partial<Record<IdentityProblem, string>> = {
  closed: 'This is not open yet. ICF Nigeria has not approved the rules.',
  invalid_input: 'Write a reason of at least 5 characters.',
  not_found: 'This record is no longer there. Reload the page.',
  own_record: 'You cannot do this for your own record.',
  already_requested: 'A change of the status is already waiting for the President.',
  not_open: 'This was already settled. Reload the page.',
  nothing_to_change: 'That is what the record already shows.',
  not_possible: 'This is not possible for this record as it is now. Reload the page.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  let answer: FormState = { done };
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    answer = refused(problems[error.code] ?? 'You cannot do this.', error.code);
  }
  revalidatePath(path);
  return answer;
}

export const askEndAction = async (_: FormState, form: FormData) =>
  run(requestMembershipEnd, form, 'Sent. The President decides.');

export const withdrawAction = async (_: FormState, form: FormData) =>
  run(withdrawMemberRequest, form, 'The request has been withdrawn.');
