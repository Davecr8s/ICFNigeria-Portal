import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  application,
  applicationAssignment,
  applicationChange,
  applicationDeclaration,
  applicationEvidence,
  applicationVersion,
  declarations,
  evidenceReview,
  roleAssignment,
  storedFile,
  user,
} from '@/platform/database/schema';
import { removeFile } from '@/platform/files/retention';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import { decideOwn, type Actor } from '@/platform/permissions/policy';
import {
  declarationWords,
  documentKinds,
  documentLimit,
  incompleteSteps,
  needsDocument,
  readAnswers,
  type AnswerStep,
  type Answers,
  type DocumentKind,
  type FieldErrors,
} from './fields';
import { recordMatches } from './matches';

export type ApplicationProblem =
  | 'not_allowed'
  | 'closed'
  | 'changed'
  | 'not_open'
  | 'too_many'
  | 'invalid_file'
  | 'too_many_files'
  | 'incomplete'
  | 'document_needed'
  | 'being_checked'
  | 'agreement_needed'
  | 'document_sent'
  | 'invalid_input'
  | 'own_application'
  | 'not_team'
  | 'evidence_incomplete'
  | 'duplicates_unchecked'
  | 'already_member'
  | 'reason_away'
  | 'confirmation_needed';

/** A business refusal, named so that pages can explain it. */
export class ApplicationError extends Error {
  constructor(readonly code: ApplicationProblem) {
    super(code);
  }
}

const openStatuses = ['draft', 'submitted', 'information_requested'] as const;
export const applicationsOpen = () => getEnv().APPLICATIONS_MODE === 'open';
export const privacyWording = () => getEnv().PRIVACY_NOTICE_VERSION ?? 'placeholder';

const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Random, so it says nothing about how many people apply. No letters or numbers that look alike. */
export function newReference(prefix = 'APP'): string {
  const part = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `${prefix}-${part()}-${part()}`;
}

/** A person can only ever act on their own application, so no command takes an application ID. */
function authorise(actor: Actor) {
  if (decideOwn(actor, 'own_application:edit', actor.userId) !== 'allowed')
    throw new ApplicationError('not_allowed');
}

export const versionOf = (row: { updatedAt: Date }) => String(row.updatedAt.getTime());

async function lockDraft(tx: Transaction, actor: Actor) {
  const [row] = await tx
    .select()
    .from(application)
    .where(
      and(
        eq(application.applicantUserId, actor.userId),
        inArray(application.status, [...openStatuses]),
      ),
    )
    .for('update');
  return row;
}
/** The application while its owner may change it: a draft, or one that Membership asked about. */
async function requireEditable(tx: Transaction, actor: Actor) {
  const row = await lockDraft(tx, actor);
  if (!row) throw new ApplicationError('not_open');
  assertEditable(row.status);
  return row;
}
/** Closing applications stops new ones. Someone who was asked a question can still answer. */
function assertEditable(status: (typeof application.$inferSelect)['status']) {
  if (status === 'information_requested') return;
  if (status !== 'draft') throw new ApplicationError('not_open');
  if (!applicationsOpen()) throw new ApplicationError('closed');
}
/** Later than before even when two changes fall in one millisecond, so a version is never reused. */
const touch = (tx: Transaction, row: { id: string; updatedAt: Date }, change: object = {}) =>
  tx
    .update(application)
    .set({ ...change, updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) })
    .where(eq(application.id, row.id));

/**
 * Saves one step of the person's own draft, starting it if needed. `version` is what the form was loaded
 * with, so a second tab cannot quietly undo the first.
 */
export async function saveStep(
  db: Database,
  actor: Actor,
  step: AnswerStep,
  version: string,
  input: unknown,
): Promise<{ ok: true } | { ok: false; errors: FieldErrors }> {
  authorise(actor);
  if (!(await withinLimit(db, 'saveApplication', actor.userId)))
    throw new ApplicationError('too_many');
  const result = readAnswers(step, input);
  if (!result.ok) return result;
  await db.transaction(async (tx) => {
    let row = await lockDraft(tx, actor);
    if (!row && !applicationsOpen()) throw new ApplicationError('closed');
    if (row ? versionOf(row) !== version : version !== '') throw new ApplicationError('changed');
    if (row) assertEditable(row.status);
    if (!row) {
      // Whether a person may apply again after a decision is for ICF Nigeria to say.
      const decided = await tx.$count(
        application,
        and(
          eq(application.applicantUserId, actor.userId),
          inArray(application.status, ['approved', 'declined']),
        ),
      );
      if (decided) throw new ApplicationError('not_open');
      if (!(await withinLimit(tx, 'newApplication', actor.userId)))
        throw new ApplicationError('too_many');
      [row] = await tx
        .insert(application)
        .values({ reference: newReference(), applicantUserId: actor.userId, updatedAt: new Date() })
        .onConflictDoNothing()
        .returning();
      if (!row) throw new ApplicationError('changed'); // Another tab started it just now.
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'application.started',
        targetType: 'application',
        targetId: row.id,
      });
    }
    await touch(tx, row, { answers: { ...row.answers, ...result.answers } });
    // The account takes the applicant's name, unless it also belongs to a member of staff.
    const roles = await getActiveRoles(tx, actor.userId);
    if (result.answers.fullName && roles.every((role) => role === 'applicant'))
      await tx
        .update(user)
        .set({ name: result.answers.fullName, updatedAt: new Date() })
        .where(eq(user.id, actor.userId));
  });
  return { ok: true };
}

export const documentsOf = (db: Executor, applicationId: string) =>
  db
    .select({
      id: storedFile.id,
      evidenceId: applicationEvidence.id,
      kind: applicationEvidence.kind,
      name: storedFile.originalName,
      status: storedFile.scanStatus,
      refusal: storedFile.refusal,
      removedAt: storedFile.removedAt,
    })
    .from(applicationEvidence)
    .innerJoin(storedFile, eq(storedFile.id, applicationEvidence.fileId))
    .where(eq(applicationEvidence.applicationId, applicationId))
    .orderBy(asc(applicationEvidence.createdAt));

const documentInput = z.object({
  file: z.uuid(),
  kind: z.enum(Object.keys(documentKinds) as DocumentKind[]),
});

/** Files that Membership has already received. They stay, because a decision may rest on them. */
async function sentFiles(db: Executor, applicationId: string) {
  const rows = await db
    .select({ fileIds: applicationVersion.fileIds })
    .from(applicationVersion)
    .where(eq(applicationVersion.applicationId, applicationId));
  return new Set(rows.flatMap((row) => row.fileIds));
}

/** Counts removed files too, so that adding and removing cannot go on for ever. */
const everAdded = 15;

/** Adds a file that this person has just uploaded to their own draft. */
export async function addDocument(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor);
  const parsed = documentInput.safeParse(input);
  if (!parsed.success) throw new ApplicationError('invalid_file');
  await db.transaction(async (tx) => {
    const draft = await requireEditable(tx, actor);
    const all = await documentsOf(tx, draft.id);
    const sent = await sentFiles(tx, draft.id);
    const unsent = all.filter((row) => !row.removedAt && !sent.has(row.id));
    if (unsent.length >= documentLimit || all.length >= everAdded)
      throw new ApplicationError('too_many_files');
    const [file] = await tx
      .select({ id: storedFile.id })
      .from(storedFile)
      .where(
        and(
          eq(storedFile.id, parsed.data.file),
          eq(storedFile.uploadedBy, actor.userId),
          eq(storedFile.kind, 'credential'),
          isNull(storedFile.removedAt),
        ),
      );
    if (!file) throw new ApplicationError('invalid_file');
    const added = await tx
      .insert(applicationEvidence)
      .values({
        applicationId: draft.id,
        fileId: file.id,
        kind: parsed.data.kind,
        submittedBy: actor.userId,
      })
      .onConflictDoNothing()
      .returning({ id: applicationEvidence.id });
    if (!added.length) throw new ApplicationError('invalid_file'); // Already used.
  });
}

export async function removeDocument(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor);
  const parsed = z.object({ file: z.uuid() }).safeParse(input);
  if (!parsed.success) throw new ApplicationError('invalid_file');
  await db.transaction(async (tx) => {
    const draft = await requireEditable(tx, actor);
    if ((await sentFiles(tx, draft.id)).has(parsed.data.file))
      throw new ApplicationError('document_sent');
    const found = (await documentsOf(tx, draft.id)).some((row) => row.id === parsed.data.file);
    if (!found) throw new ApplicationError('invalid_file');
    await removeFile(tx, actor.userId, parsed.data.file, 'Taken out by the applicant');
  });
}

/** What still stands between this draft and sending it. */
function problemWith(
  answers: Answers,
  documents: Awaited<ReturnType<typeof documentsOf>>,
): ApplicationProblem | null {
  if (incompleteSteps(answers).length) return 'incomplete';
  const present = documents.filter((row) => !row.removedAt);
  if (present.some((row) => row.status === 'pending')) return 'being_checked';
  if (needsDocument(answers) && !present.some((row) => row.status === 'clean'))
    return 'document_needed';
  return null;
}

const noteInput = z
  .string()
  .trim()
  .max(2000)
  .nullish()
  .transform((value) => value || null);

/**
 * Sends the person's own draft, or their reply to a request, once. The answers, agreement, status, alerts
 * and audit are saved together. Sending again answers with the same reference and changes nothing.
 */
export async function submitApplication(
  db: Database,
  actor: Actor,
  version: string,
  input: Record<string, unknown>,
): Promise<string> {
  authorise(actor);
  return db.transaction(async (tx) => {
    // One at a time, so that two applications from the same person notice each other.
    await tx.execute(sql`select pg_advisory_xact_lock(72419004)`);
    const row = await lockDraft(tx, actor);
    if (!row) throw new ApplicationError('not_open');
    if (row.status === 'submitted') return row.reference;
    assertEditable(row.status);
    if (versionOf(row) !== version) throw new ApplicationError('changed');
    const first = row.status === 'draft';
    const documents = await documentsOf(tx, row.id);
    const problem = problemWith(row.answers, documents);
    if (problem) throw new ApplicationError(problem);
    // The privacy notice and the Global check were agreed the first time.
    const needed = first ? declarations : (['accurate'] as const);
    if (needed.some((name) => input[name] !== 'on')) throw new ApplicationError('agreement_needed');
    const note = first ? { success: true as const, data: null } : noteInput.safeParse(input.note);
    if (!note.success) throw new ApplicationError('invalid_input');

    const number =
      1 + (await tx.$count(applicationVersion, eq(applicationVersion.applicationId, row.id)));
    await tx.insert(applicationVersion).values({
      applicationId: row.id,
      version: number,
      answers: row.answers,
      fileIds: documents
        .filter((file) => !file.removedAt && file.status === 'clean')
        .map((file) => file.id),
      note: note.data,
      accurateWording: declarationWords.accurate.wording,
    });
    if (first)
      await tx.insert(applicationDeclaration).values(
        declarations.map((statement) => ({
          applicationId: row.id,
          statement,
          wording: declarationWords[statement].wording ?? privacyWording(),
        })),
      );
    await tx.insert(applicationChange).values({
      applicationId: row.id,
      fromStatus: row.status,
      toStatus: 'submitted',
      actorId: actor.userId,
    });
    const [person] = await tx
      .select({ email: user.email })
      .from(user)
      .where(eq(user.id, actor.userId));
    const matches = await recordMatches(tx, { ...row, email: person!.email });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: first ? 'application.submitted' : 'application.replied',
      targetType: 'application',
      targetId: row.id,
      metadata: { matches, version: number },
    });

    const about = ['application', row.id] as const;
    const key = first ? row.id : `${row.id}:${number}`;
    await queueMessage(tx, { kind: 'application.received', to: actor.userId, about, key });
    await queueMessage(tx, {
      kind: first ? 'application.waiting' : 'application.replied',
      to: { mailbox: 'membership' },
      about,
      key,
    });
    for (const userId of await membershipTeam(tx))
      await queueMessage(tx, {
        kind: first ? 'application.waiting_notice' : 'application.replied_notice',
        to: userId,
        about,
        key,
      });
    return row.reference;
  });
}

/** People who hold a Membership role now. */
export async function membershipTeam(
  tx: Executor,
  among: readonly ('membership_director' | 'membership_support')[] = [
    'membership_director',
    'membership_support',
  ],
): Promise<string[]> {
  const rows = await tx
    .selectDistinct({ userId: roleAssignment.userId })
    .from(roleAssignment)
    .where(
      and(
        inArray(roleAssignment.role, [...among]),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.startsAt} <= now()`,
        sql`(${roleAssignment.endsAt} is null or ${roleAssignment.endsAt} > now())`,
      ),
    );
  return rows.map((row) => row.userId);
}

/** Closes the person's own application. It is kept, and they may start another. */
export async function withdrawApplication(db: Database, actor: Actor): Promise<void> {
  authorise(actor);
  await db.transaction(async (tx) => {
    const row = await lockDraft(tx, actor);
    if (!row) throw new ApplicationError('not_open');
    await tx.insert(applicationChange).values({
      applicationId: row.id,
      fromStatus: row.status,
      toStatus: 'withdrawn',
      actorId: actor.userId,
    });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'application.withdrawn',
      targetType: 'application',
      targetId: row.id,
      metadata: { from: row.status },
    });
  });
}

/**
 * Whether somebody in Membership has begun: it has an owner, or a finding on a document. Worked out from their
 * work each time, so it cannot say more than what happened. Who that is stays inside Membership.
 */
async function isUnderReview(db: Executor, applicationId: string): Promise<boolean> {
  const [owner] = await db
    .select({ id: applicationAssignment.assignedTo })
    .from(applicationAssignment)
    .where(eq(applicationAssignment.applicationId, applicationId))
    .orderBy(desc(applicationAssignment.assignedAt))
    .limit(1);
  if (owner?.id) return true;
  const [finding] = await db
    .select({ id: evidenceReview.id })
    .from(evidenceReview)
    .innerJoin(applicationEvidence, eq(applicationEvidence.id, evidenceReview.evidenceId))
    .where(eq(applicationEvidence.applicationId, applicationId))
    .limit(1);
  return Boolean(finding);
}

/** The name given with the email, so that nobody types it twice. They can still correct it. */
export async function getOwnName(db: Database, actor: Actor): Promise<string> {
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, actor.userId));
  // Accounts from before the name was asked for have this one.
  return !row || row.name === 'Applicant' ? '' : row.name;
}

/** The person's own latest application, with what they may see of its progress. */
export async function getOwnApplication(db: Database, actor: Actor) {
  if (decideOwn(actor, 'own_application:view', actor.userId) !== 'allowed') return null;
  const [row] = await db
    .select()
    .from(application)
    .where(eq(application.applicantUserId, actor.userId))
    .orderBy(desc(application.createdAt))
    .limit(1);
  if (!row) return null;
  const [timeline, documents, sent, underReview] = await Promise.all([
    // Never the person's name. A reason is told only when it asks the applicant for something.
    db
      .select({
        status: applicationChange.toStatus,
        at: applicationChange.changedAt,
        request: sql<
          string | null
        >`case when ${applicationChange.toStatus} = 'information_requested' then ${applicationChange.reason} end`,
      })
      .from(applicationChange)
      .where(eq(applicationChange.applicationId, row.id))
      .orderBy(asc(applicationChange.changedAt)),
    documentsOf(db, row.id),
    sentFiles(db, row.id),
    row.status === 'submitted' && isUnderReview(db, row.id),
  ]);
  return {
    reference: row.reference,
    status: row.status,
    underReview,
    answers: row.answers,
    version: versionOf(row),
    startedAt: row.createdAt,
    timeline,
    documents: documents
      .filter((file) => !file.removedAt || file.status === 'rejected')
      .map((file) => ({ ...file, sent: sent.has(file.id) })),
    problem:
      row.status === 'draft' || row.status === 'information_requested'
        ? problemWith(row.answers, documents)
        : null,
  };
}
