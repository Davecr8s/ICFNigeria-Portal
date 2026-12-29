import { and, asc, count, desc, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { joiningFeesApproved } from '@/modules/finance';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  application,
  applicationAssignment,
  applicationChange,
  applicationMatch,
  applicationVersion,
  chapterStatusChange,
  evidenceOutcomes,
  evidenceReview,
  member,
  memberProfile,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { holdRoles } from '@/platform/permissions/active-roles';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { ApplicationError, documentsOf, membershipTeam, versionOf } from './applications';
import { incompleteSteps, needsDocument } from './fields';

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new ApplicationError('not_allowed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApplicationError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(1000);
export const target = z.object({ reference: z.string().max(40), version: z.string().max(20) });

type Row = typeof application.$inferSelect;

/**
 * Locks a sent application at the version the reviewer was looking at, so that two people cannot decide
 * over each other. Nobody can work on their own application, and a draft looks as if it did not exist.
 */
async function lockSent(tx: Transaction, actor: Actor, input: z.infer<typeof target>) {
  const [row] = await tx
    .select()
    .from(application)
    .where(and(eq(application.reference, input.reference), ne(application.status, 'draft')))
    .for('update');
  if (!row) throw new ApplicationError('not_open');
  if (row.applicantUserId === actor.userId) throw new ApplicationError('own_application');
  if (versionOf(row) !== input.version) throw new ApplicationError('changed');
  return row;
}
/** Later than before, so that every other open screen becomes out of date. */
const touch = (tx: Transaction, row: Row) =>
  tx
    .update(application)
    .set({ updatedAt: new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1)) })
    .where(eq(application.id, row.id));
const isOpen = (row: Row) => row.status === 'submitted' || row.status === 'information_requested';

const audit = (
  tx: Transaction,
  actor: Actor,
  row: Row,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action,
    targetType: 'application',
    targetId: row.id,
    ...more,
  });

/** Says who looks after an application. An empty choice means nobody. */
export async function assignApplication(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'application:prepare');
  const data = parse(target.extend({ owner: z.string().max(100) }), input);
  await db.transaction(async (tx) => {
    await holdRoles(tx);
    const row = await lockSent(tx, actor, data);
    if (!isOpen(row)) throw new ApplicationError('not_open');
    const owner = data.owner || null;
    if (owner === row.applicantUserId || (owner && !(await membershipTeam(tx)).includes(owner)))
      throw new ApplicationError('not_team');
    await tx.insert(applicationAssignment).values({
      applicationId: row.id,
      assignedTo: owner,
      assignedBy: actor.userId,
      assignedAt: new Date(),
    });
    await touch(tx, row);
    await audit(tx, actor, row, 'application.assigned', { metadata: { assignedTo: owner } });
  });
}

/** Open applications that somebody looks after. What is about `to` cannot go to them. */
export async function openApplicationsOf(db: Executor, from: string, to: string | null) {
  const rows = await db
    .select({
      id: application.id,
      reference: application.reference,
      applicant: application.applicantUserId,
    })
    .from(application)
    .where(
      and(
        inArray(application.status, ['submitted', 'information_requested']),
        sql`${from} = (select x.assigned_to from application_assignment x
          where x.application_id = ${application.id} order by x.assigned_at desc limit 1)`,
      ),
    )
    .orderBy(asc(application.reference));
  return rows.map(({ applicant, ...row }) => ({ ...row, stays: applicant === to }));
}

/** At a handover. The caller has already changed the roles and holds the lock on them. */
export async function moveApplications(
  tx: Transaction,
  { from, to, by, handover }: { from: string; to: string; by: string; handover: string },
) {
  const cases = await openApplicationsOf(tx, from, to);
  const moved = [];
  for (const one of cases) {
    const [row] = await tx
      .select()
      .from(application)
      .where(eq(application.id, one.id))
      .for('update');
    if (!row || !isOpen(row)) continue; // Decided a moment ago.
    moved.push(one);
    if (one.stays) continue;
    await tx
      .insert(applicationAssignment)
      .values({ applicationId: row.id, assignedTo: to, assignedBy: by, assignedAt: new Date() });
    await touch(tx, row);
    await recordAudit(tx, {
      actorId: by,
      action: 'application.assigned',
      targetType: 'application',
      targetId: row.id,
      metadata: { assignedTo: to, handover },
    });
  }
  return moved;
}

/** Records what a document shows. It does not verify the person's credential or Global ID (P13). */
export async function reviewDocument(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'application:prepare');
  const data = parse(
    target.extend({ evidence: z.uuid(), outcome: z.enum(evidenceOutcomes), reason }),
    input,
  );
  await db.transaction(async (tx) => {
    const row = await lockSent(tx, actor, data);
    if (row.status !== 'submitted') throw new ApplicationError('not_open');
    const { documents } = await lastSent(tx, row.id);
    if (!documents.some((file) => file.evidenceId === data.evidence))
      throw new ApplicationError('invalid_file');
    await tx.insert(evidenceReview).values({
      evidenceId: data.evidence,
      outcome: data.outcome,
      reason: data.reason,
      reviewedBy: actor.userId,
      reviewedAt: new Date(),
    });
    await touch(tx, row);
    await audit(tx, actor, row, 'application.document_reviewed', {
      reason: data.reason,
      metadata: { outcome: data.outcome },
    });
  });
}

/** What Membership last received, with the newest finding on each document. */
async function lastSent(db: Executor, applicationId: string) {
  const [sent] = await db
    .select()
    .from(applicationVersion)
    .where(eq(applicationVersion.applicationId, applicationId))
    .orderBy(desc(applicationVersion.version))
    .limit(1);
  const files = (await documentsOf(db, applicationId)).filter((file) =>
    sent?.fileIds.includes(file.id),
  );
  const reviews = files.length
    ? await db
        .select({
          evidenceId: evidenceReview.evidenceId,
          outcome: evidenceReview.outcome,
          reason: evidenceReview.reason,
          at: evidenceReview.reviewedAt,
          by: user.name,
        })
        .from(evidenceReview)
        .innerJoin(user, eq(user.id, evidenceReview.reviewedBy))
        .where(
          inArray(
            evidenceReview.evidenceId,
            files.map((file) => file.evidenceId),
          ),
        )
        .orderBy(desc(evidenceReview.reviewedAt))
    : [];
  return {
    sent,
    documents: files.map((file) => ({
      ...file,
      review: reviews.find((review) => review.evidenceId === file.evidenceId) ?? null,
    })),
  };
}
type SentDocuments = Awaited<ReturnType<typeof lastSent>>['documents'];

/** Every document has been looked at, and a claim is supported by at least one accepted document. */
const evidenceComplete = (answers: Record<string, string>, documents: SentDocuments) =>
  documents.every((file) => file.review || file.removedAt) &&
  (!needsDocument(answers) || documents.some((file) => file.review?.outcome === 'accepted'));

const decisions = {
  request: 'information_requested',
  approve: 'approved',
  decline: 'declined',
} as const;

/** Asks the applicant for something. They see the words. */
export async function requestInformation(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'application:prepare');
  const data = parse(target.extend({ reason }), input);
  await db.transaction((tx) => change(tx, actor, 'request', data));
}

/** Approves or declines. Only the Membership Director may. The applicant never sees the reason. */
export async function decideApplication(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'application:decide');
  const data = parse(
    target.extend({
      decision: z.enum(['approve', 'decline']),
      reason,
      duplicatesChecked: z.literal('on').optional(),
    }),
    input,
  );
  await db.transaction((tx) => change(tx, actor, data.decision, data));
}

/** `acting` is recorded with the change when somebody decides in the place of the Membership Director. */
export async function change(
  tx: Transaction,
  actor: Actor,
  step: keyof typeof decisions,
  data: z.infer<typeof target> & { reason: string; duplicatesChecked?: 'on' },
  acting: Record<string, string | boolean> = {},
) {
  const row = await lockSent(tx, actor, data);
  // A decline may follow an unanswered question. The other two need an answer first.
  if (step === 'decline' ? !isOpen(row) : row.status !== 'submitted')
    throw new ApplicationError('not_open');
  let metadata: Record<string, string | number | boolean | null> = {};
  if (step === 'approve') {
    const { sent, documents } = await lastSent(tx, row.id);
    if (!sent || incompleteSteps(sent.answers).length) throw new ApplicationError('incomplete');
    if (!evidenceComplete(sent.answers, documents))
      throw new ApplicationError('evidence_incomplete');
    const matches = await tx.$count(applicationMatch, eq(applicationMatch.applicationId, row.id));
    if (matches && !data.duplicatesChecked) throw new ApplicationError('duplicates_unchecked');
    await createPendingMember(tx, actor, row, sent.answers);
    metadata = { version: sent.version, possibleDuplicates: matches };
  }
  await tx.insert(applicationChange).values({
    applicationId: row.id,
    fromStatus: row.status,
    toStatus: decisions[step],
    actorId: actor.userId,
    reason: data.reason,
    changedAt: new Date(),
  });
  await touch(tx, row);
  await audit(tx, actor, row, `application.${decisions[step]}`, {
    reason: data.reason,
    metadata: { ...metadata, ...acting },
  });
  await queueMessage(tx, {
    kind: step === 'request' ? 'application.information_requested' : 'application.decided',
    to: row.applicantUserId,
    about: ['application', row.id],
    key: `${row.id}:${data.version}`,
  });
  return row.id;
}

/**
 * The record that a later invoice needs. It starts as pending, with no Chapter ID, term or access: approval
 * alone never makes anyone a member (MEM-04).
 */
async function createPendingMember(
  tx: Transaction,
  actor: Actor,
  row: Row,
  answers: Record<string, string>,
) {
  const [person] = await tx
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, row.applicantUserId));
  if (row.memberId || (await tx.$count(member, eq(member.userId, row.applicantUserId))))
    throw new ApplicationError('already_member');
  const [created] = await tx
    .insert(member)
    .values({
      userId: row.applicantUserId,
      fullName: answers.fullName!,
      contactEmail: person!.email,
    })
    .returning({ id: member.id });
  const memberId = created!.id;
  await tx.insert(chapterStatusChange).values({
    memberId,
    toStatus: 'pending',
    reason: 'Application approved',
    actorId: actor.userId,
  });
  await tx.insert(memberProfile).values({
    memberId,
    phone: answers.phone,
    city: answers.city,
    country: answers.country,
    coachingNiche: answers.niche || null,
    linkedinUrl: answers.linkedin || null,
    birthday: answers.birthday || null,
  });
  // Still only what the applicant said.
  const credential = answers.credential === 'none' ? null : answers.credential;
  if (credential || answers.globalId)
    await tx.insert(affiliationClaim).values({
      memberId,
      globalId: answers.globalId || null,
      credential,
      submittedBy: row.applicantUserId,
    });
  await tx.update(application).set({ memberId }).where(eq(application.id, row.id));
}

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

const statusNames = {
  'Awaiting review': 'submitted',
  'Information requested': 'information_requested',
  Approved: 'approved',
  Declined: 'declined',
  Withdrawn: 'withdrawn',
} as const;
export const attention = [
  'No owner',
  'Possible duplicate',
  'Document needs attention',
  'Held: no approved fees',
] as const;
export const queueFilters = [
  ...Object.keys(statusNames),
  'Assigned to me',
  ...attention,
] as readonly string[];
export const statusName = (status: Row['status']) =>
  Object.entries(statusNames).find(([, value]) => value === status)?.[0] ?? 'Draft';

const ofThis = (column: SQL | unknown) => sql`${column} = ${application.id}`;
const ownerId = sql<string | null>`(select ${applicationAssignment.assignedTo}
  from ${applicationAssignment} where ${ofThis(applicationAssignment.applicationId)}
  order by ${applicationAssignment.assignedAt} desc limit 1)`;
const sentName = sql<string>`coalesce((select ${applicationVersion.answers}->>'fullName'
  from ${applicationVersion} where ${ofThis(applicationVersion.applicationId)}
  order by ${applicationVersion.version} desc limit 1), ${user.name})`;
/** Sent, then withdrawn, still counts as sent. A draft that was withdrawn was never seen. */
const wasSent = sql`exists (select 1 from ${applicationVersion} where ${ofThis(applicationVersion.applicationId)})`;
const open = inArray(application.status, ['submitted', 'information_requested']);
const hasMatch = sql`exists (select 1 from ${applicationMatch} where ${ofThis(applicationMatch.applicationId)})`;
/** The newest finding on a document that was sent is a refusal or a doubt. */
const doubtful = sql`exists (select 1 from application_evidence e
  join lateral (select r.outcome from evidence_review r where r.evidence_id = e.id
    order by r.reviewed_at desc limit 1) last on last.outcome <> 'accepted'
  where e.application_id = ${application.id})`;

function where(filter: string, actor: Actor, feesApproved: boolean): SQL | undefined {
  if (filter in statusNames)
    return eq(application.status, statusNames[filter as keyof typeof statusNames]);
  switch (filter) {
    case 'Assigned to me':
      return and(open, sql`${ownerId} = ${actor.userId}`);
    case 'No owner':
      return and(open, sql`${ownerId} is null`);
    case 'Possible duplicate':
      return and(open, hasMatch);
    case 'Document needs attention':
      return and(open, doubtful);
    case 'Held: no approved fees':
      return feesApproved ? sql`false` : eq(application.status, 'approved');
    default:
      return undefined;
  }
}

export const queuePageSize = 25;

type Wanted = { q: string; status: string; page: number };

/** Applications that were sent, those still open first and the oldest first. Never drafts. */
export async function listApplications(db: Database, actor: Actor, wanted: Wanted) {
  authorise(actor, 'application_queue:view');
  return readApplications(db, actor, wanted);
}
/** Checks no permission. The caller has. */
export async function readApplications(db: Database, actor: Actor, { q, status, page }: Wanted) {
  const fees = await joiningFeesApproved(db, today());
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    wasSent,
    where(status, actor, fees),
    q ? or(sql`${application.reference} ilike ${text}`, sql`${sentName} ilike ${text}`) : undefined,
  );
  const sentAt = sql`(select max(${applicationVersion.sentAt}) from ${applicationVersion} where ${ofThis(applicationVersion.applicationId)})`;
  const owner = alias(user, 'owner');
  const from = <T extends Parameters<Database['select']>[0]>(fields: T) =>
    db.select(fields!).from(application).innerJoin(user, eq(user.id, application.applicantUserId));
  const [rows, [total]] = await Promise.all([
    db
      .select({
        reference: application.reference,
        name: sentName,
        status: application.status,
        sentAt: sentAt.mapWith(applicationVersion.sentAt),
        owner: owner.name,
        match: sql<boolean>`${open} and ${hasMatch}`,
        doubtful: sql<boolean>`${open} and ${doubtful}`,
      })
      .from(application)
      .innerJoin(user, eq(user.id, application.applicantUserId))
      .leftJoin(owner, eq(owner.id, ownerId))
      .where(wanted)
      .orderBy(desc(sql`${open}`), sentAt, asc(application.id))
      .limit(queuePageSize)
      .offset((page - 1) * queuePageSize),
    from({ n: count() }).where(wanted),
  ]);
  const needs = await Promise.all(
    attention.map(async (filter) => {
      const [row] = await from({ n: count() }).where(and(wasSent, where(filter, actor, fees)));
      return { filter, count: Number(row!.n) };
    }),
  );
  return {
    rows: rows.map((row) => ({ ...row, held: row.status === 'approved' && !fees })),
    total: Number(total!.n),
    needs,
    /** A number only. Nobody sees a draft before its owner sends it. */
    drafts: await db.$count(application, eq(application.status, 'draft')),
  };
}

/** One sent application, with everything a reviewer may see. Null looks the same for a draft or a wrong reference. */
export async function getApplicationForReview(db: Database, actor: Actor, reference: string) {
  authorise(actor, 'application_queue:view');
  return readApplication(db, actor, reference);
}
/** Checks no permission. The caller has. */
export async function readApplication(db: Database, actor: Actor, reference: string) {
  const [row] = await db
    .select({ application, name: user.name, email: user.email })
    .from(application)
    .innerJoin(user, eq(user.id, application.applicantUserId))
    .where(and(eq(application.reference, reference), wasSent));
  // Nobody reviews themselves, so they see their own through the applicant pages only.
  if (!row || row.application.applicantUserId === actor.userId) return null;
  const { id, status, answers } = row.application;
  const other = alias(application, 'other');
  const applicant = alias(user, 'applicant');
  const [{ sent, documents }, versions, history, matches, assignments, team, fees] =
    await Promise.all([
      lastSent(db, id),
      db
        .select()
        .from(applicationVersion)
        .where(eq(applicationVersion.applicationId, id))
        .orderBy(desc(applicationVersion.version)),
      db
        .select({
          status: applicationChange.toStatus,
          reason: applicationChange.reason,
          at: applicationChange.changedAt,
          by: user.name,
        })
        .from(applicationChange)
        .innerJoin(user, eq(user.id, applicationChange.actorId))
        .where(eq(applicationChange.applicationId, id))
        .orderBy(asc(applicationChange.changedAt)),
      db
        .select({
          id: applicationMatch.id,
          reasons: applicationMatch.reasons,
          member: member.fullName,
          chapterId: member.chapterId,
          chapterStatus: member.chapterStatus,
          otherReference: other.reference,
          otherStatus: other.status,
          otherName: applicant.name,
        })
        .from(applicationMatch)
        .leftJoin(member, eq(member.id, applicationMatch.memberId))
        .leftJoin(other, eq(other.id, applicationMatch.otherApplicationId))
        .leftJoin(applicant, eq(applicant.id, other.applicantUserId))
        .where(eq(applicationMatch.applicationId, id))
        .orderBy(asc(applicationMatch.foundAt)),
      db
        .select({ id: applicationAssignment.assignedTo })
        .from(applicationAssignment)
        .where(eq(applicationAssignment.applicationId, id))
        .orderBy(desc(applicationAssignment.assignedAt))
        .limit(1),
      membershipTeam(db),
      joiningFeesApproved(db, today()),
    ]);
  const current = sent?.answers ?? answers;
  const people = [...new Set([...team, ...assignments.flatMap((entry) => entry.id ?? [])])];
  const names = people.length
    ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, people))
    : [];
  return {
    reference,
    status,
    /** The record that approval made. Tier, invoice and activation are shown there. */
    memberId: row.application.memberId,
    version: versionOf(row.application),
    email: row.email,
    name: current.fullName ?? row.name,
    answers: current,
    documents,
    versions,
    history,
    matches,
    owner: names.find((person) => person.id === assignments[0]?.id) ?? null,
    team: names.filter(
      (person) => team.includes(person.id) && person.id !== row.application.applicantUserId,
    ),
    globalEvidence: globalEvidence(current, documents),
    evidenceComplete: evidenceComplete(current, documents),
    held: status === 'approved' && !fees,
    canPrepare: decide(actor, 'application:prepare') === 'allowed',
    canDecide: decide(actor, 'application:decide') === 'allowed',
  };
}

/** Where the check of ICF Global membership stands. Even "accepted" is a finding on a document, not a verification. */
function globalEvidence(
  answers: Record<string, string>,
  documents: SentDocuments,
): 'not_claimed' | 'no_document' | 'not_checked' | 'accepted' | 'unclear' | 'rejected' {
  if (answers.globalMember !== 'yes') return 'not_claimed';
  const reviews = documents.flatMap((file) => (file.kind === 'global' ? [file.review] : []));
  if (!reviews.length) return 'no_document';
  if (reviews.some((review) => review?.outcome === 'accepted')) return 'accepted';
  if (reviews.some((review) => !review)) return 'not_checked';
  return reviews.some((review) => review?.outcome === 'unclear') ? 'unclear' : 'rejected';
}
export type GlobalEvidence = ReturnType<typeof globalEvidence>;

/** Numbers for the Board. No name, reference or reason. */
export async function getApplicationTotals(db: Database, actor: Actor) {
  authorise(actor, 'board_overview:view');
  const rows = await db
    .select({ status: application.status, n: count() })
    .from(application)
    .where(wasSent)
    .groupBy(application.status);
  return Object.entries(statusNames).map(([label, status]) => ({
    label,
    count: Number(rows.find((row) => row.status === status)?.n ?? 0),
  }));
}
