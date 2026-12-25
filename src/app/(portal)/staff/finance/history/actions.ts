'use server';
import { revalidatePath } from 'next/cache';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  approveImport,
  cancelImport,
  decideRow,
  explainDifference,
  ImportError,
  matchColumns,
  startImport,
} from '@/modules/membership';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';
import { importMessages } from '../../membership/imports/messages';

const path = '/staff/finance/history';

async function run(
  command: (db: Database, actor: Actor, input: unknown) => Promise<unknown>,
  form: FormData,
  done: string,
  sensitive = false,
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  if (sensitive) requireConfirmation(actor, `${path}?item=${String(form.get('reference'))}`);
  try {
    await command(getDatabase(), actor, Object.fromEntries(form));
  } catch (error) {
    if (error instanceof ImportError)
      return {
        error: importMessages[error.code] + (error.reference ? `, as ${error.reference}.` : ''),
      };
    throw error;
  }
  revalidatePath(path);
  return { done };
}

export async function startImportAction(_: FormState, form: FormData) {
  return run(startImport, form, 'Received.');
}
export async function matchColumnsAction(_: FormState, form: FormData) {
  return run(matchColumns, form, 'The check has started.');
}
export async function decideRowAction(_: FormState, form: FormData) {
  return run(decideRow, form, 'Your decision has been recorded.');
}
export async function approveImportAction(_: FormState, form: FormData) {
  return run(approveImport, form, 'The import has been approved.', true);
}
export async function explainDifferenceAction(_: FormState, form: FormData) {
  return run(explainDifference, form, 'The explanation has been recorded.');
}
export async function cancelImportAction(_: FormState, form: FormData) {
  return run(cancelImport, form, 'The import has been cancelled.');
}
