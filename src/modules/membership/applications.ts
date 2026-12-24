import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  application,
  applicationChange,
  applicationDeclaration,
  applicationEvidence,
  applicationMatch,
  declarations,
  roleAssignment,
  storedFile,
  user,
} from '@/platform/database/schema';
import { removeFile } from '@/platform/files/retention';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import { decide, decideOwn, type Actor } from '@/platform/permissions/policy';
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
  | 'agreement_needed';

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
export function newReference(): string {
  const part = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `APP-${part()}-${part()}`;
}

/** A person can only ever act on their own application, so no command takes an application ID. */
function authorise(actor: Actor) {
  if (decideOwn(actor, 'own_application:edit', actor.userId) !== 'allowed')
    throw new ApplicationError('not_allowed');
}

const versionOf = (row: { updatedAt: Date }) => String(row.updatedAt.getTime());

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
async function requireDraft(tx: Transaction, actor: Actor) {
  const row = await lockDraft(tx, actor);
  if (row?.status !== 'draft') throw new ApplicationError('not_open');
  return row;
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
  if (!applicationsOpen()) throw new ApplicationError('closed');
  if (!(await withinLimit(db, 'saveApplication', actor.userId)))
    throw new ApplicationError('too_many');
  const result = readAnswers(step, input);
  if (!result.ok) return result;
  await db.transaction(async (tx) => {
    let row = await lockDraft(tx, actor);
    if (row ? versionOf(row) !== version : version !== '') throw new ApplicationError('changed');
    if (row && row.status !== 'draft') throw new ApplicationError('not_open');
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

const documentsOf = (db: Executor, applicationId: string) =>
  db
    .select({
      id: storedFile.id,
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

/** Counts removed files too, so that adding and removing cannot go on for ever. */
const everAdded = 15;

/** Adds a file that this person has just uploaded to their own draft. */
export async function addDocument(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor);
  if (!applicationsOpen()) throw new ApplicationError('closed');
  const parsed = documentInput.safeParse(input);
  if (!parsed.success) throw new ApplicationError('invalid_file');
  await db.transaction(async (tx) => {
    const draft = await requireDraft(tx, actor);
    const all = await documentsOf(tx, draft.id);
    if (all.filter((row) => !row.removedAt).length >= documentLimit || all.length >= everAdded)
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
    const draft = await requireDraft(tx, actor);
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

/**
 * Sends the person's own draft, once. The answers, agreement, status, alerts and audit are saved
 * together. Sending again answers with the same reference and changes nothing.
 */
export async function submitApplication(
  db: Database,
  actor: Actor,
  version: string,
  input: Record<string, unknown>,
): Promise<string> {
  authorise(actor);
  if (!applicationsOpen()) throw new ApplicationError('closed');
  return db.transaction(async (tx) => {
    // One at a time, so that two applications from the same person notice each other.
    await tx.execute(sql`select pg_advisory_xact_lock(72419004)`);
    const row = await lockDraft(tx, actor);
    if (!row) throw new ApplicationError('not_open');
    if (row.status === 'submitted') return row.reference;
    if (row.status !== 'draft') throw new ApplicationError('not_open');
    if (versionOf(row) !== version) throw new ApplicationError('changed');
    const problem = problemWith(row.answers, await documentsOf(tx, row.id));
    if (problem) throw new ApplicationError(problem);
    if (declarations.some((name) => input[name] !== 'on'))
      throw new ApplicationError('agreement_needed');

    await tx.insert(applicationDeclaration).values(
      declarations.map((statement) => ({
        applicationId: row.id,
        statement,
        wording: declarationWords[statement].wording ?? privacyWording(),
      })),
    );
    await tx.insert(applicationChange).values({
      applicationId: row.id,
      fromStatus: 'draft',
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
      action: 'application.submitted',
      targetType: 'application',
      targetId: row.id,
      metadata: { matches },
    });

    const about = ['application', row.id] as const;
    await queueMessage(tx, { kind: 'application.received', to: actor.userId, about, key: row.id });
    await queueMessage(tx, {
      kind: 'application.waiting',
      to: { mailbox: 'membership' },
      about,
      key: row.id,
    });
    for (const userId of await membershipTeam(tx))
      await queueMessage(tx, {
        kind: 'application.waiting_notice',
        to: userId,
        about,
        key: row.id,
      });
    return row.reference;
  });
}

async function membershipTeam(tx: Transaction): Promise<string[]> {
  const rows = await tx
    .selectDistinct({ userId: roleAssignment.userId })
    .from(roleAssignment)
    .where(
      and(
        inArray(roleAssignment.role, ['membership_director', 'membership_support']),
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
  const [timeline, documents] = await Promise.all([
    // No name or reason: those are staff details until P11 decides what an applicant is told.
    db
      .select({ status: applicationChange.toStatus, at: applicationChange.changedAt })
      .from(applicationChange)
      .where(eq(applicationChange.applicationId, row.id))
      .orderBy(asc(applicationChange.changedAt)),
    documentsOf(db, row.id),
  ]);
  return {
    reference: row.reference,
    status: row.status,
    answers: row.answers,
    version: versionOf(row),
    startedAt: row.createdAt,
    timeline,
    documents: documents.filter((file) => !file.removedAt || file.status === 'rejected'),
    problem: row.status === 'draft' ? problemWith(row.answers, documents) : null,
  };
}

export const waitingPageSize = 25;

/** Applications waiting for Membership, oldest first. Reviewing them arrives with P11. */
export async function listWaitingApplications(db: Database, actor: Actor, page: number) {
  if (decide(actor, 'application_queue:view') !== 'allowed')
    throw new ApplicationError('not_allowed');
  const current = Number.isInteger(page) && page > 0 && page < 100_000 ? page : 1;
  const waiting = inArray(application.status, ['submitted', 'information_requested']);
  const submittedAt = sql<Date>`(select max(${applicationChange.changedAt}) from ${applicationChange} where ${applicationChange.applicationId} = ${application.id} and ${applicationChange.toStatus} = 'submitted')`;
  const [rows, total] = await Promise.all([
    db
      .select({
        reference: application.reference,
        name: sql<string>`coalesce(${application.answers}->>'fullName', ${user.name})`,
        status: application.status,
        submittedAt: submittedAt.mapWith(applicationChange.changedAt),
        matches: sql<number>`(select count(*)::int from ${applicationMatch} where ${applicationMatch.applicationId} = ${application.id})`,
      })
      .from(application)
      .innerJoin(user, eq(user.id, application.applicantUserId))
      .where(waiting)
      .orderBy(submittedAt, application.id)
      .limit(waitingPageSize)
      .offset((current - 1) * waitingPageSize),
    db.$count(application, waiting),
  ]);
  return { rows, total, page: current };
}
