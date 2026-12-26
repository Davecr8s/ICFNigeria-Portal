import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { exportRows } from '@/platform/audit/export';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  application,
  applicationChange,
  approvalDecision,
  approvalRequest,
  decision,
  decisionLink,
  decisionStatuses,
  minutes,
  minutesVersion,
  user,
} from '@/platform/database/schema';
import { writeCsv } from '@/platform/files/csv';
import { holdRoles } from '@/platform/permissions/active-roles';
import {
  decide,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '@/platform/permissions/policy';
import { RecordError } from './errors';
import { requireOwner } from './minutes';
import {
  audit,
  authorise,
  between,
  contains,
  filterFacts,
  lockRecord,
  minutesOpen,
  optional,
  pageSize,
  parse,
  pastDay,
  readFilter,
  reason,
  type RecordFilter,
} from './shared';

export { decisionStatuses };
export type DecisionStatus = (typeof decisionStatuses)[number];

const words = z
  .object({
    /** The version that was on the screen. Left out for a new decision. */
    decision: optional(z.uuid()),
    minutes: z.uuid(),
    summary: z.string().trim().min(10).max(500),
    decidedOn: pastDay,
    owner: optional(z.string().min(1).max(100)),
    dueOn: optional(z.iso.date()),
    status: z.enum(decisionStatuses),
    note: optional(reason),
  })
  .refine((data) => data.decision === null || data.note !== null);

/** Records a decision from approved minutes, or its next version. An earlier version stays as it was. */
export async function recordDecision(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'decision:record');
  const data = parse(words, input);
  return db.transaction(async (tx) => {
    await holdRoles(tx);
    const [before] = data.decision
      ? await tx.select().from(decision).where(eq(decision.id, data.decision))
      : [];
    if (data.decision) {
      if (!before) throw new RecordError('not_found');
      await lockRecord(tx, before.reference);
      const [later] = await tx
        .select({ id: decision.id })
        .from(decision)
        .where(eq(decision.supersedesId, before.id));
      if (later) throw new RecordError('changed');
    }
    await requireOwnerIfAny(tx, actor, data.owner, before?.ownerId);
    const [source] = await tx
      .select({ approvedAt: minutesVersion.approvedAt })
      .from(minutesVersion)
      .where(eq(minutesVersion.id, data.minutes));
    if (!source?.approvedAt) throw new RecordError('needs_approved_minutes');
    let reference = before?.reference;
    if (!reference) {
      const number = await tx.execute<{ n: string }>(
        sql`select nextval('decision_number')::text as n`,
      );
      reference = `DEC-${number.rows[0]!.n.padStart(5, '0')}`;
    }
    const version = (before?.version ?? 0) + 1;
    await tx.insert(decision).values({
      reference,
      version,
      supersedesId: before?.id,
      summary: data.summary,
      decidedOn: data.decidedOn,
      ownerId: data.owner,
      dueOn: data.dueOn,
      status: data.status,
      minutesVersionId: data.minutes,
      changeNote: data.note,
      recordedBy: actor.userId,
    });
    await audit(
      tx,
      actor,
      before ? 'decision.changed' : 'decision.recorded',
      ['decision', reference],
      {
        ...(data.note && { reason: data.note }),
        metadata: { version, status: data.status },
      },
    );
    return reference;
  });
}
const unfinished: DecisionStatus[] = ['open', 'in_progress'];
/** Unfinished decisions that somebody has to carry out. */
export async function openDecisionsOf(db: Executor, from: string) {
  const rows = await db
    .select({ id: decision.id, reference: decision.reference })
    .from(decision)
    .where(and(eq(decision.ownerId, from), inArray(decision.status, unfinished), isNewest))
    .orderBy(decision.reference);
  return rows.map((row) => ({ ...row, stays: false }));
}

/** At a handover. A new version names the new owner, so the earlier one keeps the name it had. */
export async function moveDecisions(
  tx: Transaction,
  { from, to, by, handover }: { from: string; to: string; by: string; handover: string },
) {
  const moved = [];
  for (const one of await openDecisionsOf(tx, from)) {
    await lockRecord(tx, one.reference);
    const [before] = await tx
      .select()
      .from(decision)
      .where(and(eq(decision.reference, one.reference), isNewest));
    if (before!.ownerId !== from || !unfinished.includes(before!.status)) continue; // Changed a moment ago.
    const { id, version } = before!;
    await tx.insert(decision).values({
      reference: one.reference,
      summary: before!.summary,
      decidedOn: before!.decidedOn,
      dueOn: before!.dueOn,
      status: before!.status,
      minutesVersionId: before!.minutesVersionId,
      version: version + 1,
      supersedesId: id,
      ownerId: to,
      changeNote: 'Handover of the role',
      recordedBy: by,
    });
    await recordAudit(tx, {
      actorId: by,
      action: 'decision.changed',
      targetType: 'decision',
      targetId: one.reference,
      metadata: { version: version + 1, status: before!.status, handover },
    });
    moved.push(one);
  }
  return moved;
}

const requireOwnerIfAny = async (
  db: Executor,
  actor: Actor,
  id: string | null,
  before?: string | null,
) => {
  if (id) await requireOwner(db, actor, id, before);
};

const owner = alias(user, 'owner');
const isNewest = sql`not exists (select 1 from decision later where later.supersedes_id = ${decision.id})`;
/** The Board reads a decision only while it can read the very minutes that the decision names. */
const boardSees = sql<boolean>`coalesce(${decision.minutesVersionId} = minutes_shared_version(${minutesVersion.minutesId}), false)`;
const facts = {
  id: decision.id,
  reference: decision.reference,
  version: decision.version,
  summary: decision.summary,
  decidedOn: decision.decidedOn,
  dueOn: decision.dueOn,
  status: decision.status,
  owner: owner.name,
  minutesId: minutesVersion.minutesId,
  minutesReference: minutes.reference,
  minutesVersion: minutesVersion.version,
  boardSees,
};
const rowsWhere = (db: Executor, where: SQL | undefined) =>
  db
    .select(facts)
    .from(decision)
    .leftJoin(owner, eq(owner.id, decision.ownerId))
    .leftJoin(minutesVersion, eq(minutesVersion.id, decision.minutesVersionId))
    .leftJoin(minutes, eq(minutes.id, minutesVersion.minutesId))
    .where(where)
    .orderBy(desc(decision.decidedOn), desc(decision.reference));
export type DecisionRow = Awaited<ReturnType<typeof rowsWhere>>[number];

const chosen = (filter: RecordFilter, board: boolean) =>
  and(
    isNewest,
    board ? boardSees : undefined,
    filter.q
      ? or(
          ilike(decision.reference, contains(filter.q)),
          ilike(decision.summary, contains(filter.q)),
          ilike(minutes.reference, contains(filter.q)),
          ilike(minutesVersion.meetingTitle, contains(filter.q)),
        )
      : undefined,
    filter.status ? eq(decision.status, filter.status as DecisionStatus) : undefined,
    ...between(decision.decidedOn, filter),
  );
async function pageOfDecisions(db: Database, filter: RecordFilter, board: boolean) {
  const where = chosen(filter, board);
  const [total] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(decision)
    .leftJoin(minutesVersion, eq(minutesVersion.id, decision.minutesVersionId))
    .leftJoin(minutes, eq(minutes.id, minutesVersion.minutesId))
    .where(where);
  return {
    rows: await rowsWhere(db, where)
      .limit(pageSize)
      .offset((filter.page - 1) * pageSize),
    total: total!.n,
  };
}

/** The newest version of every decision, for the Secretary and the President. */
export async function listDecisions(db: Database, actor: Actor, filter: RecordFilter) {
  authorise(actor, 'decision:view');
  const found = await pageOfDecisions(db, filter, false);
  await audit(db, actor, 'decision.listed', ['page', 'decisions'], {
    metadata: filterFacts(filter),
  });
  return found;
}
/** The decisions whose minutes the Board can read now. */
export async function listSharedDecisions(db: Database, actor: Actor, filter: RecordFilter) {
  authorise(actor, 'minutes_shared:view');
  const found = await pageOfDecisions(db, filter, true);
  await audit(db, actor, 'decision.listed', ['page', 'board_minutes'], {
    metadata: filterFacts(filter),
  });
  return found;
}

/** The decisions taken at one meeting. */
export async function listDecisionsOf(db: Database, actor: Actor, minutesId: string) {
  authorise(actor, 'decision:view');
  return rowsWhere(db, and(isNewest, eq(minutesVersion.minutesId, minutesId)));
}

/** One decision with every version and the approvals it is joined to. Opening it is recorded. */
export async function getDecision(db: Database, actor: Actor, reference: string) {
  authorise(actor, 'decision:view');
  const recorder = alias(user, 'recorder');
  const versions = await db
    .select({
      ...facts,
      ownerId: decision.ownerId,
      minutesVersionId: decision.minutesVersionId,
      note: decision.changeNote,
      recordedBy: recorder.name,
      recordedAt: decision.recordedAt,
    })
    .from(decision)
    .innerJoin(recorder, eq(recorder.id, decision.recordedBy))
    .leftJoin(owner, eq(owner.id, decision.ownerId))
    .leftJoin(minutesVersion, eq(minutesVersion.id, decision.minutesVersionId))
    .leftJoin(minutes, eq(minutes.id, minutesVersion.minutesId))
    .where(eq(decision.reference, reference))
    .orderBy(desc(decision.version));
  if (!versions.length) return null;
  const linker = alias(user, 'linker');
  const links = await db
    .select({
      id: decisionLink.id,
      note: decisionLink.note,
      linkedBy: linker.name,
      linkedAt: decisionLink.linkedAt,
      endedAt: decisionLink.endedAt,
      endReason: decisionLink.endReason,
      number: sql<string>`coalesce(${application.reference}, ${requestNumber(approvalRequest.id)})`,
      kind: sql<string>`coalesce(${approvalRequest.kind}, 'application')`,
    })
    .from(decisionLink)
    .innerJoin(decision, eq(decision.id, decisionLink.decisionId))
    .innerJoin(linker, eq(linker.id, decisionLink.linkedBy))
    .leftJoin(applicationChange, eq(applicationChange.id, decisionLink.applicationChangeId))
    .leftJoin(application, eq(application.id, applicationChange.applicationId))
    .leftJoin(approvalRequest, eq(approvalRequest.id, decisionLink.approvalRequestId))
    .where(eq(decision.reference, reference))
    .orderBy(asc(decisionLink.linkedAt));
  await audit(db, actor, 'decision.viewed', ['decision', reference]);
  return { latest: versions[0]!, versions, links };
}

/** Approved minutes that a new version of a decision may name: the newest approved version of each meeting. */
export async function listMinutesToCite(db: Database, actor: Actor) {
  authorise(actor, 'decision:record');
  return db
    .select({
      id: minutesVersion.id,
      reference: minutes.reference,
      version: minutesVersion.version,
      title: minutesVersion.meetingTitle,
      heldOn: minutesVersion.meetingOn,
    })
    .from(minutesVersion)
    .innerJoin(minutes, eq(minutes.id, minutesVersion.minutesId))
    .where(
      sql`${minutesVersion.id} = (select v.id from minutes_version v where v.minutes_id = ${minutes.id}
        and v.approved_at is not null order by v.version desc limit 1)`,
    )
    .orderBy(desc(minutesVersion.meetingOn))
    .limit(200);
}

// Approvals made in the portal ----------------------------------------------------------------------

/** Short, and says nothing about the person or the record behind it. */
const requestNumber = (id: SQL | typeof approvalRequest.id) =>
  sql<string>`'REQ-' || upper(left(replace(${id}::text, '-', ''), 12))`;

export const approvalAreas = ['Membership', 'Finance', 'Education'] as const;
export type ApprovalArea = (typeof approvalAreas)[number];
const areaOf: Record<string, ApprovalArea> = {
  application: 'Membership',
  member_change: 'Membership',
  member_notice: 'Membership',
  member_resource: 'Membership',
  fee_schedule: 'Finance',
  payment_match: 'Finance',
  adjustment: 'Finance',
  renewal_cycle: 'Finance',
  instalment_plan: 'Finance',
  finance_exception: 'Finance',
  finance_difference: 'Finance',
  interim_register: 'Finance',
  event_publication: 'Education',
  event_change: 'Education',
  attendance_rule: 'Education',
  certificate_template: 'Education',
  certificate_release: 'Education',
  certificate_change: 'Education',
};
/** The kinds whose own page shows the decision that was joined to it. */
export const linkableKinds = [
  'application',
  'fee_schedule',
  'event_publication',
  'event_change',
  'certificate_release',
] as const;
export const isLinkable = (kind: string) => linkableKinds.some((one) => one === kind);

export type ApprovalRow = {
  id: string;
  number: string;
  area: ApprovalArea;
  kind: string;
  result: 'approved' | 'returned' | 'declined';
  /** The office that decided, never the person. */
  office: string;
  at: Date;
};
/**
 * Decisions that people made in the portal itself. No name, evidence or reason: those stay with the record, for the
 * staff who may open it. Minutes and access changes have their own history.
 */
export async function listApprovals(db: Database, actor: Actor, filter: RecordFilter) {
  authorise(actor, 'decision:view');
  const kinds = Object.keys(areaOf).filter(
    (kind) => !filter.status || areaOf[kind] === filter.status,
  );
  const { rows } = await db.execute<{
    id: string;
    number: string;
    kind: string;
    result: ApprovalRow['result'];
    office: string;
    at: string;
    total: number;
  }>(sql`
    with answers as (
      select c.id, a.reference as number, 'application' as kind, c.to_status as result,
        'membership_director' as office, c.changed_at as at
      from application_change c join application a on a.id = c.application_id
      where c.to_status in ('approved', 'declined')
      union all
      select d.id, ${requestNumber(sql`r.id`)}, r.kind, d.decision, d.acting_role, d.decided_at
      from approval_decision d join approval_request r on r.id = d.request_id
      where r.kind not in ('minutes', 'access_change')
    )
    select id, number, kind, result, office, at, count(*) over ()::int as total from answers
    where ${and(
      sql`kind in ${kinds}`,
      filter.q ? sql`number ilike ${contains(filter.q)}` : undefined,
      ...between(sql`(at at time zone 'Africa/Lagos')::date`, filter),
    )}
    order by at desc, id limit ${pageSize} offset ${(filter.page - 1) * pageSize}`);
  await audit(db, actor, 'approval.listed', ['page', 'approvals'], {
    metadata: filterFacts(filter),
  });
  return {
    total: rows[0]?.total ?? 0,
    rows: rows.map(({ id, number, kind, result, office, at }): ApprovalRow => ({
      id,
      number,
      kind,
      result,
      office,
      at: new Date(at),
      area: areaOf[kind]!,
    })),
  };
}

const number = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{4,60}$/);

/** Joins a decision to an approval that was already answered. It changes neither of them. */
export async function linkDecision(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'decision:record');
  const data = parse(z.object({ reference: z.string().max(60), number, note: reason }), input);
  await db.transaction(async (tx) => {
    await lockRecord(tx, data.reference);
    const [target] = await tx
      .select({ id: decision.id })
      .from(decision)
      .where(eq(decision.reference, data.reference))
      .orderBy(desc(decision.version))
      .limit(1);
    if (!target) throw new RecordError('not_found');
    const [change] = await tx
      .select({ id: applicationChange.id })
      .from(applicationChange)
      .innerJoin(application, eq(application.id, applicationChange.applicationId))
      .where(
        and(
          eq(application.reference, data.number),
          sql`${applicationChange.toStatus} in ('approved', 'declined')`,
        ),
      )
      .orderBy(desc(applicationChange.changedAt))
      .limit(1);
    const [request] = change
      ? []
      : await tx
          .select({ id: approvalRequest.id })
          .from(approvalRequest)
          .innerJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
          .where(
            and(
              sql`${requestNumber(approvalRequest.id)} = ${data.number}`,
              isNull(approvalRequest.withdrawnAt),
              sql`${approvalRequest.kind} in ${linkableKinds.slice(1)}`,
            ),
          )
          .limit(1);
    if (!change && !request) throw new RecordError('approval_not_found');
    const [same] = await tx
      .select({ id: decisionLink.id })
      .from(decisionLink)
      .innerJoin(decision, eq(decision.id, decisionLink.decisionId))
      .where(
        and(
          eq(decision.reference, data.reference),
          isNull(decisionLink.endedAt),
          change
            ? eq(decisionLink.applicationChangeId, change.id)
            : eq(decisionLink.approvalRequestId, request!.id),
        ),
      );
    if (same) throw new RecordError('already_linked');
    await tx.insert(decisionLink).values({
      decisionId: target.id,
      applicationChangeId: change?.id,
      approvalRequestId: request?.id,
      note: data.note,
      linkedBy: actor.userId,
    });
    await audit(tx, actor, 'decision.linked', ['decision', data.reference], {
      reason: data.note,
      metadata: { approval: data.number },
    });
  });
}

export async function endDecisionLink(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'decision:record');
  const data = parse(z.object({ link: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const [ended] = await tx
      .update(decisionLink)
      .set({ endedAt: new Date(), endedBy: actor.userId, endReason: data.reason })
      .where(and(eq(decisionLink.id, data.link), isNull(decisionLink.endedAt)))
      .returning({ decisionId: decisionLink.decisionId });
    if (!ended) throw new RecordError('not_open');
    const [row] = await tx
      .select({ reference: decision.reference })
      .from(decision)
      .where(eq(decision.id, ended.decisionId));
    await audit(tx, actor, 'decision.unlinked', ['decision', row!.reference], {
      reason: data.reason,
    });
  });
}

const about = {
  application: {
    needs: 'application_queue:view',
    where: (id: string) => sql`l.application_change_id in (select c.id from application_change c
      join application a on a.id = c.application_id where a.reference = ${id})`,
  },
  fee_schedule: {
    needs: 'fee_schedule:view',
    where: (id: string) =>
      sql`l.approval_request_id in (select approval_request_id from fee_schedule where id::text = ${id})`,
  },
  event: {
    needs: 'event:view',
    where: (id: string) => sql`l.approval_request_id in (
      select approval_request_id from event where id::text = ${id}
      union select approval_request_id from event_change where event_id::text = ${id}
      union select approval_request_id from certificate_batch where event_id::text = ${id})`,
  },
} as const satisfies Record<string, { needs: Permission; where: (id: string) => SQL }>;
export type AboutRecord = keyof typeof about;

/**
 * For the staff who may open the record itself: the number, day and status of a decision joined to it, and the note that
 * was written for them. Never the summary, the minutes or their attachments.
 */
export async function decisionsAbout(db: Database, actor: Actor, kind: AboutRecord, id: string) {
  const { needs, where } = about[kind];
  if (decide(actor, needs) !== 'allowed') throw new RecordError('not_allowed');
  if (!minutesOpen()) return [];
  const { rows } = await db.execute<{
    id: string;
    reference: string;
    decidedOn: string;
    status: DecisionStatus;
    note: string;
  }>(sql`
    select l.id, d.reference, d.decided_on::text as "decidedOn", d.status, l.note
    from decision_link l join decision first on first.id = l.decision_id
      join lateral (select * from decision x where x.reference = first.reference order by x.version desc limit 1) d on true
    where l.ended_at is null and ${where(id)}
    order by d.decided_on desc, d.reference`);
  return rows;
}

const headings = [
  'Decision',
  'Version',
  'Decided on',
  'Status',
  'Summary',
  'Owner',
  'Due',
  'Minutes',
  'The Board can read it',
];
/** The register as a file: the only download that is not one paper. For the Secretary, with a reason, and recorded. */
export async function exportDecisions(db: Database, actor: Actor, input: Record<string, unknown>) {
  authorise(actor, 'decision:export');
  const data = parse(z.object({ reason }), input);
  if (!recentlyConfirmed(actor)) throw new RecordError('confirmation_needed');
  const { status, from, to } = readFilter(input as Record<string, string>, decisionStatuses);
  const filter = { q: '', status, from, to, page: 1 };
  const rows = await db.transaction((tx) =>
    exportRows(
      tx,
      actor,
      {
        name: 'decision_register',
        permission: 'decision:export',
        reason: data.reason,
        filter: { status: status || 'all', from: from ?? 'any', to: to ?? 'any' },
      },
      () => rowsWhere(tx, chosen(filter, false)),
    ),
  );
  return writeCsv([
    headings,
    ...rows.map((row) => [
      row.reference,
      row.version,
      row.decidedOn,
      row.status.replace('_', ' '),
      row.summary,
      row.owner ?? '',
      row.dueOn ?? '',
      row.minutesReference ? `${row.minutesReference}, version ${row.minutesVersion}` : '',
      row.boardSees ? 'Yes' : 'No',
    ]),
  ]);
}
