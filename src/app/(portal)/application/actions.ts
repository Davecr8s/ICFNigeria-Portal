'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { accessTo } from '@/app/routes';
import {
  addDocument,
  answerSteps,
  ApplicationError,
  removeDocument,
  saveStep,
  steps,
  submitApplication,
  withdrawApplication,
} from '@/modules/membership';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { problemMessages } from './messages';

const formPath = '/application/form';

/** Turns a business refusal into words. Anything else is a fault and is shown as one. */
async function attempt(work: () => Promise<unknown>): Promise<FormState> {
  try {
    await work();
    return {};
  } catch (error) {
    if (error instanceof ApplicationError) return { error: problemMessages[error.code] };
    throw error;
  }
}

export interface StepState {
  error?: string;
  errors?: Record<string, string>;
  /** What was typed, so nothing is lost when something is wrong. */
  values?: Record<string, string>;
  /** Changes with every answer, so the form shows the values again. */
  attempt?: number;
}

export async function saveStepAction(state: StepState, form: FormData): Promise<StepState> {
  const actor = await requirePermission(...accessTo(formPath));
  const { step, version, ...rest } = Object.fromEntries(form);
  const known = answerSteps.find((one) => one === step);
  if (!known) return { error: problemMessages.not_open };
  const values = Object.fromEntries(
    Object.entries(rest).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  let errors: Record<string, string> | undefined;
  const { error } = await attempt(async () => {
    const result = await saveStep(getDatabase(), actor, known, String(version ?? ''), values);
    if (!result.ok) errors = result.errors;
  });
  if (error || errors) return { error, errors, values, attempt: (state.attempt ?? 0) + 1 };
  revalidatePath('/application', 'layout');
  redirect(
    values.next === 'later'
      ? '/application'
      : `${formPath}?step=${steps[steps.indexOf(known) + 1]}`,
  );
}

export async function addDocumentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(formPath));
  const result = await attempt(() => addDocument(getDatabase(), actor, Object.fromEntries(form)));
  revalidatePath('/application', 'layout');
  return result;
}

export async function removeDocumentAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(formPath));
  const result = await attempt(() =>
    removeDocument(getDatabase(), actor, Object.fromEntries(form)),
  );
  revalidatePath('/application', 'layout');
  return result;
}

export async function submitApplicationAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requirePermission(...accessTo(formPath));
  const input = Object.fromEntries(form);
  const result = await attempt(() =>
    submitApplication(getDatabase(), actor, String(input.version ?? ''), input),
  );
  if (result.error) return result;
  revalidatePath('/application', 'layout');
  redirect('/application');
}

export async function withdrawApplicationAction(): Promise<FormState> {
  const actor = await requirePermission(...accessTo('/application'));
  const result = await attempt(() => withdrawApplication(getDatabase(), actor));
  revalidatePath('/application', 'layout');
  return result;
}
