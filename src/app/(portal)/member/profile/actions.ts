'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  IdentityError,
  removeOwnPhoto,
  requestOwnChange,
  setOwnPhoto,
  updateOwnProfile,
  withdrawMemberRequest,
  type IdentityProblem,
  type ProfileErrors,
} from '@/modules/identity';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const path = '/member/profile';
const problems: Partial<Record<IdentityProblem, string>> = {
  invalid_input: 'Check each field. The reason needs at least 5 characters.',
  invalid_file: 'Add a document that you have not sent before.',
  already_requested: 'You already have a request like this waiting.',
  nothing_to_change: 'That is what your record already shows.',
  not_open: 'This was already settled. Reload the page.',
  too_many: 'You have sent many requests. Try again in an hour.',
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
    if (!(error instanceof IdentityError)) throw error;
    revalidatePath(path);
    return { error: problems[error.code] ?? 'This change is not possible here.' };
  }
  revalidatePath(path);
  return { done };
}
export async function requestOwnChangeAction(_: FormState, form: FormData) {
  return run(requestOwnChange, form, 'Sent. Membership will look at it.');
}
export async function withdrawOwnRequestAction(_: FormState, form: FormData) {
  return run(withdrawMemberRequest, form, 'Your request has been withdrawn.');
}
export async function addPhotoAction(_: FormState, form: FormData) {
  return run(setOwnPhoto, form, 'Added. It appears once it has been checked.');
}
export async function removePhotoAction(_: FormState, form: FormData) {
  return run(removeOwnPhoto, form, 'Your photo has been removed.');
}

export type ProfileState = {
  error?: string;
  done?: boolean;
  errors?: ProfileErrors;
  /** What the window was filled in from. Kept through a refusal, so that it cannot save over newer details. */
  version?: string;
};
export async function saveProfileAction(
  before: ProfileState,
  form: FormData,
): Promise<ProfileState> {
  const actor = await requirePermission(...accessTo(path));
  const { version } = before;
  try {
    const result = await updateOwnProfile(getDatabase(), actor, Object.fromEntries(form));
    if ('errors' in result) return { version, errors: result.errors };
    revalidatePath(path);
    return { done: true, version: result.version };
  } catch (error) {
    if (!(error instanceof IdentityError)) throw error;
    const words: Partial<Record<IdentityProblem, string>> = {
      changed: 'Your profile was changed in another window. Reload the page, then try again.',
      too_many: 'You have saved many times. Try again in an hour.',
    };
    return { version, error: words[error.code] ?? 'You cannot change your profile at the moment.' };
  }
}
