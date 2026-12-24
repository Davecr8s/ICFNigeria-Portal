'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { problemMessages } from '@/app/(portal)/application/messages';
import { accessTo } from '@/app/routes';
import {
  ApplicationError,
  assignApplication,
  decideApplication,
  requestInformation,
  reviewDocument,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const path = '/staff/membership';

const messages = {
  ...problemMessages,
  not_allowed: 'Your role does not allow this.',
  changed: 'Someone else changed this application. Reload the page to see the latest version.',
  not_open: 'This step is no longer possible. Reload the page.',
  incomplete: 'Required answers are missing. Ask the applicant for them.',
};

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof ApplicationError) return { error: messages[error.code] };
    throw error;
  }
  revalidatePath(path);
  return { done };
}

export async function assignAction(_: FormState, form: FormData) {
  return run(assignApplication, form, 'Saved.');
}
export async function reviewDocumentAction(_: FormState, form: FormData) {
  return run(reviewDocument, form, 'Your finding has been recorded.');
}
export async function requestInformationAction(_: FormState, form: FormData) {
  return run(requestInformation, form, 'Sent to the applicant.');
}
export async function decideAction(_: FormState, form: FormData) {
  return run(decideApplication, form, 'Your decision has been recorded.');
}
