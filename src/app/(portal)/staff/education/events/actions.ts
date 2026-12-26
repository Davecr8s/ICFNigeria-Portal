'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/action-form';
import { refused } from '@/app/refused';
import { eventProblems } from '@/app/event-words';
import { accessTo, type ProtectedPath } from '@/app/routes';
import {
  askChange,
  askException,
  cancelEvent,
  decideCertificateChange,
  decideDesign,
  decideEvent,
  decideList,
  decideRule,
  discardEvent,
  discardReport,
  EventError,
  importReport,
  matchReport,
  proposeChange,
  proposeDesign,
  proposeRule,
  removePicture,
  requestSession,
  retryCertificate,
  retryZoomTask,
  reviewRows,
  saveEvent,
  saveJoining,
  sendList,
  setEventRule,
  setPicture,
  setPracticeAnswer,
  setSession,
  submitEvent,
  withdrawCertificateChange,
  withdrawChange,
  withdrawDesign,
  withdrawEvent,
  withdrawException,
  withdrawList,
  withdrawRule,
} from '@/modules/education';
import { requireConfirmation, requirePermission } from '@/platform/auth/access';
import { getDatabase, type Database } from '@/platform/database/client';
import type { Actor } from '@/platform/permissions/policy';

const drafts = '/staff/education/events';
const attendance = '/staff/education/attendance';
const zoom = '/staff/education/zoom';
const results = '/staff/education/results';
const rules = '/staff/education/rules';
const designs = '/staff/education/designs';
const certificates = '/staff/education/certificates';
const approvals = '/staff/events';
const attendanceApprovals = '/staff/attendance';

async function run<T>(
  path: ProtectedPath,
  command: (db: Database, actor: Actor, input: unknown) => Promise<T>,
  form: FormData,
  done: string | ((result: T) => string),
): Promise<FormState> {
  const actor = await requirePermission(...accessTo(path));
  if (path === approvals || path === attendanceApprovals) requireConfirmation(actor, path);
  try {
    const result = await command(getDatabase(), actor, Object.fromEntries(form));
    return { done: typeof done === 'string' ? done : done(result) };
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    const words = eventProblems[error.code];
    return refused(error.detail ? `${words} Missing: ${error.detail}.` : words, error.code);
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
export async function reviewRowsAction(_: FormState, form: FormData) {
  return run(results, reviewRows, form, 'Recorded.');
}
export async function matchReportAction(_: FormState, form: FormData) {
  return run(results, matchReport, form, (rows) => `Matched: ${rows}.`);
}
export async function setEventRuleAction(_: FormState, form: FormData) {
  return run(results, setEventRule, form, 'The event has its rule.');
}
export async function askExceptionAction(_: FormState, form: FormData) {
  return run(results, askException, form, 'Asked. The approver sees it with the list.');
}
export async function withdrawExceptionAction(_: FormState, form: FormData) {
  return run(results, withdrawException, form, 'Taken back.');
}
export async function sendListAction(_: FormState, form: FormData) {
  return run(results, sendList, form, (people) => `Sent for approval, with ${people} on the list.`);
}
export async function withdrawListAction(_: FormState, form: FormData) {
  return run(results, withdrawList, form, 'Withdrawn. You can change it again.');
}
export async function proposeRuleAction(_: FormState, form: FormData) {
  return run(rules, proposeRule, form, 'Sent for approval.');
}
export async function withdrawRuleAction(_: FormState, form: FormData) {
  return run(rules, withdrawRule, form, 'Withdrawn.');
}
export async function decideRuleAction(_: FormState, form: FormData) {
  return run(attendanceApprovals, decideRule, form, 'Your decision has been recorded.');
}
export async function decideListAction(_: FormState, form: FormData) {
  return run(attendanceApprovals, decideList, form, ({ issued }) =>
    issued
      ? `Your decision has been recorded. Certificates being made: ${issued}.`
      : 'Your decision has been recorded.',
  );
}
export async function proposeDesignAction(_: FormState, form: FormData) {
  return run(designs, proposeDesign, form, 'Sent for approval.');
}
export async function withdrawDesignAction(_: FormState, form: FormData) {
  return run(designs, withdrawDesign, form, 'Withdrawn.');
}
export async function decideDesignAction(_: FormState, form: FormData) {
  return run(attendanceApprovals, decideDesign, form, 'Your decision has been recorded.');
}
export async function askCertificateChangeAction(_: FormState, form: FormData) {
  return run(certificates, askChange, form, 'Sent for approval. Nothing has changed yet.');
}
export async function withdrawCertificateChangeAction(_: FormState, form: FormData) {
  return run(certificates, withdrawCertificateChange, form, 'Taken back.');
}
export async function decideCertificateChangeAction(_: FormState, form: FormData) {
  return run(
    attendanceApprovals,
    decideCertificateChange,
    form,
    'Your decision has been recorded.',
  );
}
export async function retryCertificateAction(_: FormState, form: FormData) {
  return run(certificates, retryCertificate, form, 'Trying again. Load the page in a minute.');
}
