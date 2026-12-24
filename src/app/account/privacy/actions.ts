'use server';
import { revalidatePath } from 'next/cache';
import { askPrivacy, IdentityError, withdrawPrivacy } from '@/modules/identity';
import { requireActor } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import type { FormState } from '../../action-form';

const problems: Partial<Record<IdentityError['code'], string>> = {
  invalid_input: 'Choose what you need and describe it in at least 10 characters.',
  already_requested: 'You already have a request like this open. Withdraw it to send another.',
  too_many: 'You have sent many requests. Try again in an hour.',
  not_open: 'This was already settled. Reload the page.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requireActor();
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { error: problems[error.code] ?? 'This is not possible here.' };
  }
  revalidatePath('/account/privacy');
  return { done };
}
export async function askPrivacyAction(_: FormState, form: FormData) {
  return run(askPrivacy, form, 'Sent. You can follow it below.');
}
export async function withdrawPrivacyAction(_: FormState, form: FormData) {
  return run(withdrawPrivacy, form, 'Your request has been withdrawn.');
}
