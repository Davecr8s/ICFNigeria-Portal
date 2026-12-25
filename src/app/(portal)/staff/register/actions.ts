'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  decideRegister,
  ImportError,
  requestRegister,
  withdrawRegister,
} from '@/modules/membership';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { registerProblem } from './words';

const path = '/staff/register';

async function run(command: () => Promise<string>): Promise<FormState> {
  try {
    const done = await command();
    revalidatePath(path);
    return { done };
  } catch (error) {
    if (!(error instanceof ImportError)) throw error;
    revalidatePath(path);
    return { error: registerProblem(error.code, error.reference) };
  }
}

export async function requestRegisterAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  return run(async () => {
    await requestRegister(getDatabase(), actor, Object.fromEntries(form));
    return 'Sent to the Finance Director and the Membership Director.';
  });
}
export async function withdrawRegisterAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  return run(async () => {
    await withdrawRegister(getDatabase(), actor, Object.fromEntries(form));
    return 'Withdrawn. Nothing was added.';
  });
}
export async function decideRegisterAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  requireConfirmation(actor, path);
  return run(async () => {
    const result = await decideRegister(getDatabase(), actor, Object.fromEntries(form));
    return result === 'added'
      ? 'Both have approved. The register is added.'
      : result === 'waiting'
        ? 'Your approval is recorded. The other director must still approve.'
        : 'Sent back to Finance. Nothing was added.';
  });
}
