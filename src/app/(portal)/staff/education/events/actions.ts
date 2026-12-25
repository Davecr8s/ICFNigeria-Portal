'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { eventProblems } from '@/app/event-words';
import { accessTo, type ProtectedPath } from '@/app/routes';
import {
  cancelEvent,
  decideEvent,
  discardEvent,
  discardReport,
  EventError,
  importReport,
  proposeChange,
  removePicture,
  requestSession,
  retryZoomTask,
  saveEvent,
  saveJoining,
  setPicture,
  setPracticeAnswer,
  setSession,
  submitEvent,
  withdrawChange,
  withdrawEvent,
} from '@/modules/education';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const drafts = '/staff/education/events';
const attendance = '/staff/education/attendance';
const zoom = '/staff/education/zoom';
const approvals = '/staff/events';

async function run<T>(
  path: ProtectedPath,
  command: (db: Database, actor: Actor, input: unknown) => Promise<T>,
  form: FormData,
  done: string | ((result: T) => string),
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  if (path === approvals) requireConfirmation(actor, approvals);
  try {
    const result = await command(getDatabase(), actor, Object.fromEntries(form));
    return { done: typeof done === 'string' ? done : done(result) };
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    const words = eventProblems[error.code];
    return { error: error.detail ? `${words} Missing: ${error.detail}.` : words };
  } finally {
    revalidatePath('/staff', 'layout');
  }
}

export async function saveEventAction(_: FormState, form: FormData) {
  let id = '';
  const state = await run(drafts, saveEvent, form, (saved) => {
    id = saved;
    return 'Saved.';
  });
  if (id && !form.get('event')) redirect(`${drafts}?event=${id}`);
  return state;
}
export async function setPictureAction(_: FormState, form: FormData) {
  return run(drafts, setPicture, form, 'Added. It is being checked.');
}
export async function removePictureAction(_: FormState, form: FormData) {
  return run(drafts, removePicture, form, 'Taken out.');
}
export async function submitEventAction(_: FormState, form: FormData) {
  return run(drafts, submitEvent, form, 'Sent for approval.');
}
export async function withdrawEventAction(_: FormState, form: FormData) {
  return run(drafts, withdrawEvent, form, 'Withdrawn. You can change it again.');
}
export async function discardEventAction(_: FormState, form: FormData) {
  return run(drafts, discardEvent, form, 'Thrown away.');
}
export async function saveJoiningAction(_: FormState, form: FormData) {
  return run(drafts, saveJoining, form, 'Saved.');
}
export async function proposeChangeAction(_: FormState, form: FormData) {
  return run(drafts, proposeChange, form, 'Sent for approval.');
}
export async function withdrawChangeAction(_: FormState, form: FormData) {
  return run(drafts, withdrawChange, form, 'The change has been withdrawn.');
}
export async function decideEventAction(_: FormState, form: FormData) {
  return run(approvals, decideEvent, form, 'Your decision has been recorded.');
}
export async function cancelEventAction(_: FormState, form: FormData) {
  return run(approvals, cancelEvent, form, 'Cancelled. Everyone with a place is told.');
}
export async function setSessionAction(_: FormState, form: FormData) {
  return run(zoom, setSession, form, 'Saved.');
}
export async function requestSessionAction(_: FormState, form: FormData) {
  return run(zoom, requestSession, form, 'Asked. Load the page again in a minute.');
}
export async function retryZoomAction(_: FormState, form: FormData) {
  return run(zoom, retryZoomTask, form, 'Trying again.');
}
export async function setPracticeAnswerAction(_: FormState, form: FormData) {
  return run(zoom, setPracticeAnswer, form, 'Changed.');
}
export async function discardReportAction(_: FormState, form: FormData) {
  return run(attendance, discardReport, form, 'Thrown away.');
}
export async function importReportAction(_: FormState, form: FormData) {
  const state = await run(attendance, importReport, form, 'Added.');
  // The trial run has nothing more to show once its file was used.
  if (state.done) redirect(`${attendance}?event=${String(form.get('event'))}`);
  return state;
}
