'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { accessTo } from '@/app/routes';
import {
  AccessError,
  decideHandover,
  requestHandover,
  requestRecovery,
  stopHandover,
  type AccessErrorCode,
} from '@/modules/governance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const page = '/staff/handovers';

const problems: Record<AccessErrorCode, string> = {
  not_allowed: 'Your role does not allow this.',
  confirmation_needed: 'Confirm it is you, then try again.',
  own_access: 'This is about you, so somebody else must do it.',
  invalid_input:
    'Check the details. The day cannot be in the past, and a reason needs at least five characters.',
  test_address: 'That is a test address and cannot be used here.',
  needs_super_admin: 'Neither of the other two offices is free, so the super admin must decide.',
  already_held: 'The new person already has that role.',
  already_requested: 'A handover for this role or person is already open.',
  needs_other_officer: 'Somebody else must do this. Two people of two offices agree together.',
  requester_left: 'The person who asked no longer holds that office. Return this request.',
  not_open: 'This has already been dealt with. Reload the page.',
  no_two_step: 'This person has not set up two-step verification.',
  closed: 'Handovers are not open yet.',
  not_found: 'There is no such handover.',
  same_person: 'That is the address of the person who leaves. The new person needs their own.',
  file_not_ready: 'The proof has not passed its safety check yet. Wait a minute and try again.',
  nobody_left: 'Nobody would be left who could authorise access, so nothing was changed.',
  not_vacant: 'Somebody can still do this in the usual way, so a recovery is not needed.',
  too_many: 'Too many requests. Try again in an hour.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(page));
  const handover = form.get('handover');
  requireConfirmation(
    actor,
    handover ? `${page}?handover=${encodeURIComponent(String(handover))}` : page,
  );
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof AccessError) return refused(problems[error.code], error.code);
    throw error;
  } finally {
    revalidatePath('/staff', 'layout');
  }
  return { done };
}

export async function requestHandoverAction(_: FormState, form: FormData) {
  return run(requestHandover, form, 'Sent for approval.');
}
export async function requestRecoveryAction(_: FormState, form: FormData) {
  return run(requestRecovery, form, 'Sent for approval.');
}
export async function decideHandoverAction(_: FormState, form: FormData) {
  return run(decideHandover, form, 'Your decision has been recorded.');
}
export async function stopHandoverAction(_: FormState, form: FormData) {
  return run(stopHandover, form, 'Stopped. Nothing changes.');
}
