'use server';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { answerInvite, IdentityError } from '@/modules/identity';
import { requireActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

async function answer(form: FormData, choice: 'accepted' | 'declined', next: string) {
  const actor = await requireActor();
  try {
    await answerInvite(getDatabase(), actor, { invite: form.get('invite'), answer: choice });
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    return {
      error: 'This invitation no longer works. Contact ICF Nigeria Membership for a new one.',
    };
  }
  redirect(next);
}
export async function acceptRecordAction(_: FormState, form: FormData): Promise<FormState> {
  return answer(form, 'accepted', '/member/profile');
}
export async function declineRecordAction(_: FormState, form: FormData): Promise<FormState> {
  return answer(form, 'declined', '/account/claim?answer=declined');
}
