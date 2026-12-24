'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { assignPrivacy, closePrivacy, IdentityError } from '@/modules/identity';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { problems } from '../members/messages';

const path = '/staff/membership/privacy';

async function run(command: () => Promise<void>, done: string): Promise<FormState> {
  try {
    await command();
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return {
      error:
        error.code === 'invalid_input'
          ? 'Check each field. The answer needs at least 10 characters.'
          : problems[error.code],
    };
  }
  revalidatePath(path);
  return { done };
}
export async function assignPrivacyAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(path));
  return run(
    () => assignPrivacy(getDatabase(), actor, Object.fromEntries(form)),
    'The request has been given to them.',
  );
}
export async function closePrivacyAction(_: FormState, form: FormData) {
  const actor = await requirePermission(...accessTo(path));
  requireConfirmation(actor, `${path}?item=${encodeURIComponent(String(form.get('request')))}`);
  return run(
    () => closePrivacy(getDatabase(), actor, Object.fromEntries(form)),
    'The answer has been sent.',
  );
}
