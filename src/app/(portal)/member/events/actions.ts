'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { eventProblems } from '@/app/event-words';
import { accessTo } from '@/app/routes';
import { cancelOwnPlace, EventError, registerMember } from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const path = '/member/events';
async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
    return {};
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    return { error: eventProblems[error.code] };
  } finally {
    revalidatePath(path);
  }
}

export async function registerAction(_: FormState, form: FormData) {
  return run(registerMember, form);
}
export async function cancelPlaceAction(_: FormState, form: FormData) {
  return run(cancelOwnPlace, form);
}
