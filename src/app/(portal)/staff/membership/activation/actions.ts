'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import { closeAccountRequest, IdentityError } from '@/modules/identity';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { problems } from '../members/messages';

const path = '/staff/membership/activation';

export async function closeAccountRequestAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  requireConfirmation(actor, `${path}?item=${encodeURIComponent(String(form.get('request')))}`);
  try {
    await closeAccountRequest(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return { error: problems[error.code] };
  }
  revalidatePath(path);
  return { done: 'The request is closed. The person has been asked to contact Membership.' };
}
