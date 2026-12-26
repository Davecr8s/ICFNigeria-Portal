'use server';
import { revalidatePath } from 'next/cache';
import { refused } from '@/app/refused';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireActor, requireConfirmation } from '@/platform/auth/access';
import {
  changePassword,
  confirmIdentity,
  endOtherSessions,
  endOwnSession,
  replaceBackupCodes,
  type AccountResult,
} from '@/platform/auth/account';
import { requestOwnEmailChange, type EmailChangeResult } from '@/platform/auth/email-change';
import { getDatabase } from '@/platform/database/client';
import type { FormState } from '../action-form';
import { safeReturn } from './safe-return';

const problems: Record<Exclude<AccountResult, 'ok'>, string> = {
  wrong: 'Those details are not right. Check them and try again.',
  too_many: 'Too many attempts. Wait 15 minutes, then try again.',
  code_used: 'That code was already used. Wait for your app to show the next one.',
  weak: 'Use between 12 and 128 characters.',
};
const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.slice(0, 200) : '';
};

export async function confirmIdentityAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const result = await confirmIdentity(actor, await headers(), {
    password: text(form, 'password'),
    code: text(form, 'code').replaceAll(' ', ''),
  });
  if (result !== 'ok') return refused(problems[result], result);
  redirect(safeReturn(text(form, 'next')));
}

export async function changePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const newPassword = text(form, 'new');
  if (newPassword !== text(form, 'again'))
    return { error: 'The two new passwords are not the same.', field: 'again' };
  const result = await changePassword(actor, await headers(), {
    currentPassword: text(form, 'current'),
    newPassword,
  });
  if (result !== 'ok') return refused(problems[result], result);
  revalidatePath('/account/security');
  return { done: 'Your password has been changed and your other sessions have ended.' };
}

const emailProblems: Record<Exclude<EmailChangeResult, 'sent'>, string> = {
  invalid_email: 'Check the new email address.',
  confirmation_needed: 'Confirm that it is you, then try again.',
  too_many: 'Too many requests. Try again in an hour.',
  recovery_open: 'ICF Nigeria is already moving this account to another address.',
};

export async function changeEmailAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  requireConfirmation(actor, '/account/security');
  const result = await requestOwnEmailChange(getDatabase(), actor, form.get('email'));
  if (result !== 'sent') return refused(emailProblems[result], result);
  return { done: 'Open the link we sent to the new address. It works for 24 hours.' };
}

export async function replaceBackupCodesAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  const { result, codes } = await replaceBackupCodes(
    actor,
    await headers(),
    text(form, 'password'),
  );
  if (result !== 'ok') return refused(problems[result], result);
  return { done: 'Your old backup codes no longer work. Save these new ones.', codes };
}

export async function endSessionAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireActor();
  await endOwnSession(actor, text(form, 'session'));
  revalidatePath('/account/security');
  return { done: 'That session has ended.' };
}

export async function endOtherSessionsAction(): Promise<FormState> {
  const actor = await requireActor();
  await endOtherSessions(actor);
  revalidatePath('/account/security');
  return { done: 'All other sessions have ended.' };
}
