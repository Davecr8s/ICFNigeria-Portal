'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { accessTo } from '@/app/routes';
import { ApplicationError, approveAsStandIn, type ApplicationProblem } from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { confirmIdentity } from '@/platform/auth/account';
import { getDatabase } from '@/platform/database/client';

const path = '/admin/dashboard/applications';
const problems: Partial<Record<ApplicationProblem, string>> = {
  closed: 'This is not open yet.',
  invalid_input: 'Write at least 5 characters in each field.',
  reason_away: 'Say why the Membership Director cannot decide.',
  // Nothing is lost: what they wrote is still in the form.
  confirmation_needed: 'More than 10 minutes have passed. Copy your words, then reload the page.',
  changed: 'Someone else changed this application. Reload the page to see the latest version.',
  not_open: 'This step is no longer possible. Reload the page.',
  own_application: 'You cannot approve your own application.',
  incomplete: 'Required answers are missing. Membership must ask the applicant for them.',
  evidence_incomplete: 'Membership has not finished checking the documents.',
  duplicates_unchecked: 'Confirm that you have checked the possible duplicates.',
  already_member:
    'This person already has a member record, so this cannot be approved as a new one.',
};

export async function approveAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await approveAsStandIn(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (!(error instanceof ApplicationError)) throw error;
    return refused(problems[error.code] ?? 'You cannot do this.', error.code);
  }
  revalidatePath(path);
  return { done: 'Approved.' };
}

const refusals = {
  wrong: 'Those details are not right. Check them and try again.',
  too_many: 'Too many attempts. Wait 15 minutes, then try again.',
  code_used: 'That code was already used. Wait for your app to show the next one.',
  weak: 'Those details are not right. Check them and try again.',
} as const;

/** The portal's own check, asked here so that nobody loses the application they were reading. */
export async function confirmAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  const text = (name: string) => String(form.get(name) ?? '').slice(0, 200);
  const result = await confirmIdentity(actor, await headers(), {
    password: text('password'),
    code: text('code').replaceAll(' ', ''),
  });
  if (result !== 'ok') return refused(refusals[result], result);
  revalidatePath(path);
  return { done: 'Confirmed.' };
}
