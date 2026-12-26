'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  AccessError,
  decideSupportAccess,
  endSupportAccess,
  requestSupportAccess,
  type AccessErrorCode,
} from '@/modules/governance';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const page = '/staff/support';

const problems: Partial<Record<AccessErrorCode, string>> = {
  not_allowed: 'Your role does not allow this.',
  confirmation_needed: 'Confirm it is you, then try again.',
  own_access: 'This is your own record, so somebody else must do it.',
  invalid_input: 'Check the details. A reason needs at least five characters.',
  already_requested: 'The same request is already waiting.',
  needs_other_officer: 'You asked for this, so somebody else must decide.',
  not_open: 'This has already been dealt with. Reload the page.',
  closed: 'Support access is not open yet.',
  not_found: 'No single member record has exactly that Chapter ID or email address.',
  too_many: 'Too many requests. Try again in an hour.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
  confirm = true,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(page));
  if (confirm) requireConfirmation(actor, page);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof AccessError)
      return { error: problems[error.code] ?? 'That did not work. Reload the page.' };
    throw error;
  } finally {
    revalidatePath('/staff', 'layout');
  }
  return { done };
}

export async function requestSupportAction(_: FormState, form: FormData) {
  return run(requestSupportAccess, form, 'Sent for approval.');
}
export async function decideSupportAction(_: FormState, form: FormData) {
  return run(decideSupportAccess, form, 'Your decision has been recorded.');
}
export async function endSupportAction(_: FormState, form: FormData) {
  return run(endSupportAccess, form, 'Ended.', false);
}
