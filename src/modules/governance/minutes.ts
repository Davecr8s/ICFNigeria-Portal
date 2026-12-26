import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  notInArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  auditEvent,
  minutes,
  minutesAttachment,
  minutesAudiences,
  minutesClosure,
  minutesVersion,
  roleAssignment,
  storedFile,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { decide, recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { RecordError } from './errors';
import {
  audit,
  authorise,
  between,
  contains,
  filterFacts,
  lockRecord,
  optional,
  pageSize,
  parse,
  pastDay,
  reason,
  type RecordFilter,
} from './shared';

/** A default until ICF Nigeria names the approver (D14). */
const approver = 'president' as const satisfies Role;
/** They decide while the President is away or had a hand in the minutes. Set by the product lead (decision 34). */
const standIns = ['membership_director', 'secretary'] as const satisfies readonly Role[];

export const minutesStates = ['draft', 'waiting', 'approved', 'returned', 'withdrawn'] as const;
export type MinutesState = (typeof minutesStates)[number];
export type MinutesAudience = (typeof minutesAudiences)[number];

const versionState = sql<MinutesState>`(case
  when ${minutesVersion.approvedAt} is not null then 'approved'
  when ${minutesVersion.approvalRequestId} is null then 'draft'
  else (select case when r.withdrawn_at is not null then 'withdrawn'
    else coalesce((select d.decision from approval_decision d where d.request_id = r.id), 'waiting') end
    from approval_request r where r.id = ${minutesVersion.approvalRequestId}) end)`;
/** A draft is the Secretary's own work. The President reads a version once it was sent. */
const seesDrafts = (actor: Actor) => decide(actor, 'minutes:prepare') === 'allowed';
const newestFor = (
  actor: Actor,
) => sql`${minutesVersion.version} = (select max(o.version) from minutes_version o
  where o.minutes_id = ${minutesVersion.minutesId} and (${seesDrafts(actor)} or o.approval_request_id is not null))`;
/** The version the Board may see now, if any. The download address asks the same function. */
const sharedVersion = sql<string | null>`minutes_shared_version(${minutes.id})`;

const latestOf = async (db: Executor, minutesId: string) => {
  const [row] = await db
    .select({ version: minutesVersion, state: versionState })
    .from(minutesVersion)
    .where(eq(minutesVersion.minutesId, minutesId))
    .orderBy(desc(minutesVersion.version))
    .limit(1);
  return row;
};

const title = z.string().trim().min(3).max(150);
const label = z.string().trim().min(2).max(100);
const kept = z.object({ file: z.uuid(), use: z.enum(['private', 'shared', 'remove']) });
const draft = z
  .object({
    minutes: optional(z.uuid()),
    /** The version that was on the screen, so that an old screen cannot undo newer work. */
    base: optional(z.uuid()),
    title,
    heldOn: pastDay,
    owner: z.string().min(1).max(100),
    audience: z.enum(minutesAudiences),
    /** Empty keeps the document of the version before. */
    file: optional(z.uuid()),
    attachments: z.array(kept).max(20).default([]),
    attach: optional(z.uuid()),
    attachLabel: optional(label),
    attachUse: z.enum(['private', 'shared']).default('private'),
    note: optional(reason),
  })
  .refine((data) => (data.minutes === null) === (data.base === null))
  .refine((data) => (data.minutes === null ? data.file !== null : data.note !== null))
  .refine((data) => (data.attach === null) === (data.attachLabel === null));

/** A checked file that this person added, and that no other meeting uses. */
async function requireOwnPaper(db: Executor, actor: Actor, id: string, minutesId: string | null) {
  const [file] = await db
    .select({ status: storedFile.scanStatus })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, id),
        eq(storedFile.kind, 'minutes'),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
      ),
    );
  if (!file) throw new RecordError('invalid_input');
  if (file.status !== 'clean') throw new RecordError('file_not_ready');
  const used = await db.execute(sql`
    select 1 from minutes_version v left join minutes_attachment a on a.minutes_version_id = v.id
    where (v.file_id = ${id} or a.file_id = ${id}) and v.minutes_id is distinct from ${minutesId}::uuid limit 1`);
  if (used.rowCount) throw new RecordError('file_used');
}

/** Everyone who holds a staff or Board role now. An owner answers for a record; it gives them no access. */
export async function listPossibleOwners(db: Executor, actor: Actor) {
  authorise(actor, 'minutes:prepare');
  return db
    .selectDistinct({ id: user.id, name: user.name })
    .from(user)
    .innerJoin(roleAssignment, eq(roleAssignment.userId, user.id))
    .where(
      and(
        notInArray(roleAssignment.role, ['applicant', 'member']),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.startsAt} <= now()`,
        sql`(${roleAssignment.endsAt} is null or ${roleAssignment.endsAt} > now())`,
      ),
    )
    .orderBy(asc(user.name));
}
/** A former officer may stay the owner of what they already own. */
export async function requireOwner(db: Executor, actor: Actor, id: string, before?: string | null) {
  if (id === before) return;
  if (!(await listPossibleOwners(db, actor)).some((person) => person.id === id))
    throw new RecordError('invalid_input');
}

/** Files that this person added and no meeting uses yet. */
export async function listFreePapers(db: Executor, actor: Actor) {
  authorise(actor, 'minutes:prepare');
  return db
    .select({
      id: storedFile.id,
      name: storedFile.originalName,
      status: storedFile.scanStatus,
      at: storedFile.createdAt,
    })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.kind, 'minutes'),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
        sql`not exists (select 1 from minutes_version v where v.file_id = ${storedFile.id})`,
        sql`not exists (select 1 from minutes_attachment a where a.file_id = ${storedFile.id})`,
      ),
    )
    .orderBy(desc(storedFile.createdAt))
    .limit(20);
}

/** Starts a record, or adds the next version of one. Nothing that was saved before changes. */
export async function saveMinutes(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'minutes:prepare');
  const data = parse(draft, input);
  return db.transaction(async (tx) => {
    let id = data.minutes;
    let before: Awaited<ReturnType<typeof latestOf>>;
    if (id) {
      await lockRecord(tx, id);
      before = await latestOf(tx, id);
      if (!before) throw new RecordError('not_found');
      if (before.version.id !== data.base) throw new RecordError('changed');
      if (before.state === 'waiting') throw new RecordError('waiting');
    }
    for (const file of [data.file, data.attach])
      if (file) await requireOwnPaper(tx, actor, file, id);
    await requireOwner(tx, actor, data.owner, before?.version.ownerId);
    const old = before
      ? await tx
          .select()
          .from(minutesAttachment)
          .where(eq(minutesAttachment.minutesVersionId, before.version.id))
      : [];
    // Every attachment on the screen has an answer, so that none is dropped or opened by accident.
    if (
      old.length !== data.attachments.length ||
      old.some((one) => !data.attachments.some((answer) => answer.file === one.fileId))
    )
      throw new RecordError('changed');
    const file = data.file ?? before!.version.fileId;
    const papers = old.flatMap((one) => {
      const { use } = data.attachments.find((answer) => answer.file === one.fileId)!;
      return use === 'remove'
        ? []
        : [{ fileId: one.fileId, label: one.label, isPrivate: use === 'private' }];
    });
    if (data.attach)
      papers.push({
        fileId: data.attach,
        label: data.attachLabel!,
        isPrivate: data.attachUse === 'private',
      });
    if (new Set([file, ...papers.map((one) => one.fileId)]).size !== papers.length + 1)
      throw new RecordError('file_used');

    if (!id) {
      const number = await tx.execute<{ n: string }>(
        sql`select nextval('minutes_number')::text as n`,
      );
      const [row] = await tx
        .insert(minutes)
        .values({
          reference: `MIN-${number.rows[0]!.n.padStart(5, '0')}`,
          meetingTitle: data.title,
          meetingOn: data.heldOn,
          createdBy: actor.userId,
        })
        .returning({ id: minutes.id });
      id = row!.id;
    }
    const version = (before?.version.version ?? 0) + 1;
    const [saved] = await tx
      .insert(minutesVersion)
      .values({
        minutesId: id,
        version,
        meetingTitle: data.title,
        meetingOn: data.heldOn,
        ownerId: data.owner,
        audience: data.audience,
        fileId: file,
        changeNote: data.note,
        draftedBy: actor.userId,
      })
      .returning({ id: minutesVersion.id });
    if (papers.length)
      await tx
        .insert(minutesAttachment)
        .values(papers.map((one) => ({ ...one, minutesVersionId: saved!.id })));
    await audit(tx, actor, before ? 'minutes.changed' : 'minutes.drafted', ['minutes', id], {
      ...(data.note && { reason: data.note }),
      metadata: { version, audience: data.audience, attachments: papers.length },
    });
    return id;
  });
}

const exact = z.object({ minutes: z.uuid(), version: z.uuid(), reason });

/** The newest version, which must be the one on the screen. */
async function openLatest(tx: Transaction, data: { minutes: string; version: string }) {
  await lockRecord(tx, data.minutes);
  const latest = await latestOf(tx, data.minutes);
  if (!latest) throw new RecordError('not_found');
  if (latest.version.id !== data.version) throw new RecordError('changed');
  return latest;
}

export async function submitMinutes(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'minutes:prepare');
  const data = parse(exact, input);
  await db.transaction(async (tx) => {
    const { version, state } = await openLatest(tx, data);
    if (state !== 'draft') throw new RecordError('not_open');
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'minutes',
        requiredApprovals: 1,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning({ id: approvalRequest.id });
    await tx
      .update(minutesVersion)
      .set({ approvalRequestId: request!.id })
      .where(eq(minutesVersion.id, version.id));
    const { presidents, others } = await decidersOf(tx, data.minutes, actor.userId);
    for (const to of presidents.length ? presidents : others)
      await queueMessage(tx, {
        kind: 'minutes.approval_waiting',
        to,
        about: ['minutes', data.minutes],
        key: request!.id,
      });
    await audit(tx, actor, 'minutes.sent', ['minutes', data.minutes], {
      reason: data.reason,
      metadata: { version: version.version, audience: version.audience },
    });
  });
}

/** Locks first and reads afterwards, so that a withdrawal and a decision cannot cross. */
const lockRequest = (tx: Transaction, id: string) =>
  tx
    .select({ id: approvalRequest.id })
    .from(approvalRequest)
    .where(eq(approvalRequest.id, id))
    .for('update');

export async function withdrawMinutes(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'minutes:prepare');
  const data = parse(exact.omit({ reason: true }), input);
  await db.transaction(async (tx) => {
    const { version, state } = await openLatest(tx, data);
    if (state !== 'waiting') throw new RecordError('not_open');
    await lockRequest(tx, version.approvalRequestId!);
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, version.approvalRequestId!));
    await audit(tx, actor, 'minutes.withdrawn', ['minutes', data.minutes], {
      metadata: { version: version.version },
    });
  });
}

const draftersOf = async (db: Executor, minutesId: string) =>
  new Set(
    (
      await db
        .selectDistinct({ id: minutesVersion.draftedBy })
        .from(minutesVersion)
        .where(eq(minutesVersion.minutesId, minutesId))
    ).map((row) => row.id),
  );

/**
 * Who can decide about these minutes now. Nobody who drafted a version or sent it, whatever their office. The others
 * decide in the President's place.
 */
async function decidersOf(db: Executor, minutesId: string, sender: string | null) {
  const barred = await draftersOf(db, minutesId);
  if (sender) barred.add(sender);
  const free = async (role: Role) => (await holdersOf(db, role)).filter((id) => !barred.has(id));
  const presidents = await free(approver);
  const others = new Set((await Promise.all(standIns.map(free))).flat());
  return {
    presidents,
    others: [...others].filter((id) => !presidents.includes(id)),
    officeHeld: (await holdersOf(db, approver)).length > 0,
  };
}

const answer = exact.extend({
  decision: z.enum(['approved', 'returned']),
  /** Why the President does not decide. Asked only when they could. */
  away: optional(reason),
});

export async function decideMinutes(db: Database, actor: Actor, input: unknown) {
  authorise(
    actor,
    decide(actor, 'minutes:approve') === 'allowed' ? 'minutes:approve' : 'minutes:stand_in',
  );
  const data = parse(answer, input);
  if (!recentlyConfirmed(actor)) throw new RecordError('confirmation_needed');
  await db.transaction(async (tx) => {
    const { version, state } = await openLatest(tx, data);
    if (state !== 'waiting') throw new RecordError('not_open');
    const request = version.approvalRequestId!;
    await lockRequest(tx, request);
    const [asked] = await tx
      .select({ by: approvalRequest.requestedBy })
      .from(approvalRequest)
      .where(eq(approvalRequest.id, request));
    if (asked!.by === actor.userId || (await draftersOf(tx, data.minutes)).has(actor.userId))
      throw new RecordError('own_minutes');
    // Read again inside the transaction: an office may have ended a moment ago.
    const held = await getActiveRoles(tx, actor.userId);
    const role = [approver, ...standIns].find((one) => held.includes(one));
    if (!role) throw new RecordError('not_allowed');
    const standIn = role !== approver;
    const { presidents, officeHeld } = await decidersOf(tx, data.minutes, asked!.by);
    if (standIn && presidents.length && !data.away) throw new RecordError('reason_away');
    const why = presidents.length
      ? data.away
      : officeHeld
        ? 'the President had a part in these minutes'
        : 'nobody holds the office';
    const words = standIn ? `${data.reason} (Standing in for the President: ${why})` : data.reason;
    await tx.insert(approvalDecision).values({
      requestId: request,
      decidedBy: actor.userId,
      actingRole: role,
      decision: data.decision,
      reason: words,
    });
    if (data.decision === 'approved')
      await tx
        .update(minutesVersion)
        .set({ approvedAt: new Date() })
        .where(eq(minutesVersion.id, version.id));
    await queueMessage(tx, {
      kind: 'minutes.decided',
      to: asked!.by,
      about: ['minutes', data.minutes],
      key: request,
    });
    if (standIn)
      for (const to of await holdersOf(tx, approver))
        await queueMessage(tx, {
          kind: 'minutes.stand_in',
          to,
          about: ['minutes', data.minutes],
          key: request,
        });
    await audit(tx, actor, `minutes.${data.decision}`, ['minutes', data.minutes], {
      reason: words,
      metadata: { version: version.version, audience: version.audience, role, standIn },
    });
  });
}

/** Ends what the Board sees of a meeting, at once. */
export async function closeToBoard(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'minutes:close');
  const data = parse(z.object({ minutes: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    await lockRecord(tx, data.minutes);
    const [row] = await tx
      .select({ version: sharedVersion })
      .from(minutes)
      .where(eq(minutes.id, data.minutes));
    if (!row) throw new RecordError('not_found');
    if (!row.version) throw new RecordError('not_shared');
    await tx
      .insert(minutesClosure)
      .values({ minutesVersionId: row.version, reason: data.reason, closedBy: actor.userId });
    await audit(tx, actor, 'minutes.closed_to_board', ['minutes', data.minutes], {
      reason: data.reason,
    });
  });
}

const owner = alias(user, 'owner');
const rowOf = {
  id: minutes.id,
  reference: minutes.reference,
  version: minutesVersion.version,
  title: minutesVersion.meetingTitle,
  heldOn: minutesVersion.meetingOn,
  owner: owner.name,
};
/** Finds a meeting by its own words, or by a decision taken there that this person may see. */
const matching = (filter: RecordFilter, decisionSeen: SQL): SQL | undefined =>
  and(
    filter.q
      ? or(
          ilike(minutes.reference, contains(filter.q)),
          ilike(minutesVersion.meetingTitle, contains(filter.q)),
          sql`exists (select 1 from decision d join minutes_version dv on dv.id = d.minutes_version_id
            where dv.minutes_id = ${minutes.id} and ${decisionSeen}
              and not exists (select 1 from decision later where later.supersedes_id = d.id)
              and (d.reference ilike ${contains(filter.q)} or d.summary ilike ${contains(filter.q)}))`,
        )
      : undefined,
    ...between(minutesVersion.meetingOn, filter),
  );

async function pageOf<Row>(rows: PromiseLike<Row[]>, total: PromiseLike<{ n: number }[]>) {
  return { rows: await rows, total: (await total)[0]!.n };
}
const counted = { n: sql<number>`count(*)::int` };

/** The register for the Secretary and the President: the newest version of every meeting that they may read. */
export async function listMinutes(db: Database, actor: Actor, filter: RecordFilter) {
  authorise(actor, 'minutes:view');
  const where = and(
    newestFor(actor),
    matching(filter, sql`true`),
    filter.status ? eq(versionState, filter.status as MinutesState) : undefined,
  );
  const found = await pageOf(
    db
      .select({
        ...rowOf,
        state: versionState,
        shared: sql<boolean>`${sharedVersion} is not null`,
      })
      .from(minutes)
      .innerJoin(minutesVersion, eq(minutesVersion.minutesId, minutes.id))
      .innerJoin(owner, eq(owner.id, minutesVersion.ownerId))
      .where(where)
      .orderBy(desc(minutesVersion.meetingOn), desc(minutes.reference))
      .limit(pageSize)
      .offset((filter.page - 1) * pageSize),
    db
      .select(counted)
      .from(minutes)
      .innerJoin(minutesVersion, eq(minutesVersion.minutesId, minutes.id))
      .where(where),
  );
  await audit(db, actor, 'minutes.listed', ['page', 'minutes'], { metadata: filterFacts(filter) });
  return found;
}

export async function countWaitingMinutes(db: Executor, actor: Actor): Promise<number> {
  authorise(actor, 'minutes:view');
  const [row] = await db
    .select(counted)
    .from(minutesVersion)
    .where(and(newestFor(actor), eq(versionState, 'waiting')));
  return row!.n;
}

const papersOf = (db: Executor, versionIds: string[], sharedOnly: boolean) =>
  versionIds.length
    ? db
        .select({
          versionId: minutesAttachment.minutesVersionId,
          fileId: minutesAttachment.fileId,
          label: minutesAttachment.label,
          isPrivate: minutesAttachment.isPrivate,
        })
        .from(minutesAttachment)
        .where(
          and(
            inArray(minutesAttachment.minutesVersionId, versionIds),
            sharedOnly ? eq(minutesAttachment.isPrivate, false) : undefined,
          ),
        )
        .orderBy(asc(minutesAttachment.label))
    : Promise.resolve([]);

/** One meeting with every version, for the Secretary and the President. Opening it is recorded. */
export async function getMinutes(db: Database, actor: Actor, id: string) {
  authorise(actor, 'minutes:view');
  if (!z.uuid().safeParse(id).success) return null;
  const drafter = alias(user, 'drafter');
  const asker = alias(user, 'asker');
  const decider = alias(user, 'decider');
  const closer = alias(user, 'closer');
  const rows = await db
    .select({
      ...rowOf,
      versionId: minutesVersion.id,
      ownerId: minutesVersion.ownerId,
      audience: minutesVersion.audience,
      fileId: minutesVersion.fileId,
      note: minutesVersion.changeNote,
      state: versionState,
      draftedBy: drafter.name,
      draftedAt: minutesVersion.createdAt,
      askedBy: asker.name,
      askedById: approvalRequest.requestedBy,
      askedAt: approvalRequest.createdAt,
      askReason: approvalRequest.reason,
      withdrawnAt: approvalRequest.withdrawnAt,
      decision: approvalDecision.decision,
      decidedBy: decider.name,
      decidedAt: approvalDecision.decidedAt,
      decideReason: approvalDecision.reason,
      closedBy: closer.name,
      closedAt: minutesClosure.closedAt,
      closeReason: minutesClosure.reason,
      sharedNow: sql<boolean>`${minutesVersion.id} is not distinct from ${sharedVersion}`,
    })
    .from(minutes)
    .innerJoin(minutesVersion, eq(minutesVersion.minutesId, minutes.id))
    .innerJoin(owner, eq(owner.id, minutesVersion.ownerId))
    .innerJoin(drafter, eq(drafter.id, minutesVersion.draftedBy))
    .leftJoin(approvalRequest, eq(approvalRequest.id, minutesVersion.approvalRequestId))
    .leftJoin(asker, eq(asker.id, approvalRequest.requestedBy))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .leftJoin(decider, eq(decider.id, approvalDecision.decidedBy))
    .leftJoin(minutesClosure, eq(minutesClosure.minutesVersionId, minutesVersion.id))
    .leftJoin(closer, eq(closer.id, minutesClosure.closedBy))
    .where(
      and(
        eq(minutes.id, id),
        seesDrafts(actor) ? undefined : sql`${minutesVersion.approvalRequestId} is not null`,
      ),
    )
    .orderBy(desc(minutesVersion.version));
  if (!rows.length) return null;
  const papers = await papersOf(
    db,
    rows.map((row) => row.versionId),
    false,
  );
  const versions = rows.map((row) => ({
    ...row,
    papers: papers.filter((paper) => paper.versionId === row.versionId),
  }));
  await audit(db, actor, 'minutes.viewed', ['minutes', id], {
    metadata: { version: rows[0]!.version },
  });
  return {
    id,
    reference: rows[0]!.reference,
    latest: versions[0]!,
    versions,
    shared: versions.find((row) => row.sharedNow) ?? null,
    hadAHand: (await draftersOf(db, id)).has(actor.userId),
    deciders: await decidersOf(db, id, rows[0]!.askedById),
  };
}
export type MinutesView = NonNullable<Awaited<ReturnType<typeof getMinutes>>>;

/** Minutes that wait and that this person had no hand in, for whoever stands in for the President. */
const toStandInFor = (actor: Actor) =>
  and(
    eq(versionState, 'waiting'),
    sql`not exists (select 1 from minutes_version w where w.minutes_id = ${minutesVersion.minutesId}
      and w.drafted_by = ${actor.userId})`,
    sql`not exists (select 1 from approval_request r where r.id = ${minutesVersion.approvalRequestId}
      and r.requested_by = ${actor.userId})`,
  );
export async function countMinutesToStandIn(db: Executor, actor: Actor): Promise<number> {
  authorise(actor, 'minutes:stand_in');
  const [row] = await db.select(counted).from(minutesVersion).where(toStandInFor(actor));
  return row!.n;
}
/** What waits for a decision and nothing else: no register, earlier versions or decisions. */
export async function listMinutesToStandIn(db: Database, actor: Actor) {
  authorise(actor, 'minutes:stand_in');
  const rows = await db
    .select({
      ...rowOf,
      versionId: minutesVersion.id,
      audience: minutesVersion.audience,
      fileId: minutesVersion.fileId,
      note: minutesVersion.changeNote,
      askedBy: user.name,
      askedAt: approvalRequest.createdAt,
      askReason: approvalRequest.reason,
      sender: approvalRequest.requestedBy,
    })
    .from(minutesVersion)
    .innerJoin(minutes, eq(minutes.id, minutesVersion.minutesId))
    .innerJoin(owner, eq(owner.id, minutesVersion.ownerId))
    .innerJoin(approvalRequest, eq(approvalRequest.id, minutesVersion.approvalRequestId))
    .innerJoin(user, eq(user.id, approvalRequest.requestedBy))
    .where(toStandInFor(actor))
    .orderBy(asc(approvalRequest.createdAt))
    .limit(pageSize);
  const papers = await papersOf(
    db,
    rows.map((row) => row.versionId),
    false,
  );
  for (const row of rows)
    await audit(db, actor, 'minutes.viewed', ['minutes', row.id], {
      metadata: { version: row.version, standIn: true },
    });
  return Promise.all(
    rows.map(async ({ sender, ...row }) => ({
      ...row,
      papers: papers.filter((paper) => paper.versionId === row.versionId),
      /** A President who could decide exists, so the stand-in says why they do not. */
      presidentCan: (await decidersOf(db, row.id, sender)).presidents.length > 0,
    })),
  );
}

/** Who opened a paper of this meeting, for the person who may read the history of the whole portal. */
export async function listOpenings(db: Database, actor: Actor, id: string) {
  authorise(actor, 'minutes:view');
  if (decide(actor, 'audit:view') !== 'allowed') throw new RecordError('not_allowed');
  return db
    .select({
      id: auditEvent.id,
      at: auditEvent.occurredAt,
      by: user.name,
      file: storedFile.originalName,
      refused: sql<boolean>`${auditEvent.action} = 'access.refused'`,
    })
    .from(auditEvent)
    .innerJoin(user, eq(user.id, auditEvent.actorId))
    .innerJoin(storedFile, sql`${storedFile.id}::text = ${auditEvent.targetId}`)
    .where(
      and(
        eq(auditEvent.targetType, 'file'),
        inArray(auditEvent.action, ['file.opened', 'access.refused']),
        sql`${auditEvent.targetId} in (
          select v.file_id::text from minutes_version v where v.minutes_id = ${id}
          union select a.file_id::text from minutes_attachment a
            join minutes_version v on v.id = a.minutes_version_id where v.minutes_id = ${id})`,
      ),
    )
    .orderBy(desc(auditEvent.id))
    .limit(50);
}

/** What the Board may read: the newest approved version of the meetings that were opened to it. */
export async function listSharedMinutes(db: Database, actor: Actor, filter: RecordFilter) {
  authorise(actor, 'minutes_shared:view');
  const where = and(
    sql`${minutesVersion.id} = ${sharedVersion}`,
    matching(filter, sql`d.minutes_version_id = ${minutesVersion.id}`),
  );
  const found = await pageOf(
    db
      .select({
        ...rowOf,
        versionId: minutesVersion.id,
        fileId: minutesVersion.fileId,
        approvedAt: minutesVersion.approvedAt,
      })
      .from(minutes)
      .innerJoin(minutesVersion, eq(minutesVersion.minutesId, minutes.id))
      .innerJoin(owner, eq(owner.id, minutesVersion.ownerId))
      .where(where)
      .orderBy(desc(minutesVersion.meetingOn), desc(minutes.reference))
      .limit(pageSize)
      .offset((filter.page - 1) * pageSize),
    db
      .select(counted)
      .from(minutes)
      .innerJoin(minutesVersion, eq(minutesVersion.minutesId, minutes.id))
      .where(where),
  );
  const papers = await papersOf(
    db,
    found.rows.map((row) => row.versionId),
    true,
  );
  await audit(db, actor, 'minutes.listed', ['page', 'board_minutes'], {
    metadata: filterFacts(filter),
  });
  return {
    total: found.total,
    rows: found.rows.map((row) => ({
      ...row,
      papers: papers.filter((paper) => paper.versionId === row.versionId),
    })),
  };
}
