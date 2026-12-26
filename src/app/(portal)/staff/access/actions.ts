'use server';
import { revalidatePath } from 'next/cache';
import { accessTo } from '@/app/routes';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import {
  AccessError,
  decideAccessRequest,
  removeRole,
  requestRole,
  requestTwoStepReset,
  reviewRemoval,
  type AccessErrorCode,
} from '@/modules/governance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const page = '/staff/access';

const messages: Record<AccessErrorCode, string> = {
  not_allowed: 'Your role does not allow this.',
  confirmation_needed: 'Confirm it is you, then try again.',
  own_access: 'You cannot change your own access. Ask the other officer.',
  invalid_input:
    'Check the details. A reason needs at least five characters, and dates must be in order.',
  test_address: 'That is a test address and cannot be used here.',
  needs_super_admin:
    'This concerns the President or the Secretary, so the super admin must decide.',
  already_held: 'This person already has that role.',
  already_requested: 'The same request is already waiting.',
  needs_other_officer: 'The other officer must do this: President and Secretary act together.',
  requester_left: 'The person who asked no longer holds that office. Return this request.',
  not_open: 'This has already been dealt with. Reload the page.',
  no_two_step: 'This person has not set up two-step verification.',
  // Handovers and support access. Their pages say these in more detail.
  closed: 'This is not open yet.',
  not_found: 'Nothing matches.',
  same_person: 'Choose two different people.',
  file_not_ready: 'The file has not been checked yet.',
  nobody_left: 'Nobody would be left to authorise access.',
  not_vacant: 'Somebody can still do this in the usual way.',
  too_many: 'Too many requests. Try again in an hour.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(page));
  requireConfirmation(actor, page);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof AccessError) return refused(messages[error.code], error.code);
    throw error;
  }
  revalidatePath(page);
  return { done };
}

export async function requestRoleAction(_: FormState, form: FormData) {
  return run(requestRole, form, 'Sent for approval.');
}
export async function requestResetAction(_: FormState, form: FormData) {
  return run(requestTwoStepReset, form, 'Sent for approval.');
}
export async function decideAction(_: FormState, form: FormData) {
  return run(decideAccessRequest, form, 'Your decision has been recorded.');
}
export async function removeRoleAction(_: FormState, form: FormData) {
  return run(removeRole, form, 'Access removed. The person has been signed out everywhere.');
}
export async function reviewRemovalAction(_: FormState, form: FormData) {
  return run(reviewRemoval, form, 'Your review has been recorded.');
}
