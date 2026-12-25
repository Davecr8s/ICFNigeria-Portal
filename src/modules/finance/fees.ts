import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  auditEvent,
  feePurposes,
  feeRule,
  feeSchedule,
  tierGlobalStatuses,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { FinanceError } from './errors';
import {
  inForce,
  isAnnual,
  isDues,
  overlap,
  samePrice,
  scheduleProblems,
  type FeeRule,
  type Schedule,
} from './fee-rules';
import { parseAmount } from './money';
import { addDays, audit, authorise, parse, reason, today, violated } from './shared';

/** DRAFT until ICF Nigeria says who approves fees for the Board (D02). */
const approver: Role = 'president';
/** One change to approved fees at a time. The database takes the same lock. */
const lockFees = (tx: Transaction) => tx.execute(sql`select pg_advisory_xact_lock(72419007)`);
const about = (id: string) => ['fee_schedule', id] as const;

/**
 * Whether approved dues for new members exist on a date (YYYY-MM-DD). Until they do, an approved application
 * is held and nothing may be invoiced (D02).
 */
export async function joiningFeesApproved(db: Executor, on: string): Promise<boolean> {
  const rows = await db
    .select({ id: feeRule.id })
    .from(feeRule)
    .innerJoin(feeSchedule, eq(feeSchedule.id, feeRule.scheduleId))
    .where(
      and(
        eq(feeSchedule.status, 'approved'),
        isNotNull(feeSchedule.renewalYear),
        eq(feeRule.purpose, 'membership'),
        lte(feeSchedule.effectiveFrom, on),
        or(isNull(feeSchedule.effectiveTo), gte(feeSchedule.effectiveTo, on)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

const blank = z.literal('').transform(() => null);
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => value ?? '', z.union([blank, schema]));
const wholeNumber = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}$/)
    .transform(Number)
    .pipe(z.number().min(min).max(max));

const details = z
  .object({
    name: z.string().trim().min(3).max(80),
    effectiveFrom: z.iso.date(),
    effectiveTo: optional(z.iso.date()),
    renewalYear: optional(wholeNumber(2000, 2200)),
    termStartsOn: optional(z.iso.date()),
    termEndsOn: optional(z.iso.date()),
    dueOn: optional(z.iso.date()),
    dueDays: optional(wholeNumber(0, 366)),
  })
  .refine(({ effectiveFrom, effectiveTo }) => !effectiveTo || effectiveTo >= effectiveFrom)
  .refine(
    ({ termStartsOn, termEndsOn }) => !termStartsOn || !termEndsOn || termEndsOn >= termStartsOn,
  )
  .refine(({ dueOn, dueDays }) => dueOn === null || dueDays === null);
const target = z.object({ schedule: z.uuid() });

async function lockSchedule(tx: Transaction, id: string): Promise<Schedule> {
  const [row] = await tx.select().from(feeSchedule).where(eq(feeSchedule.id, id)).for('update');
  if (!row) throw new FinanceError('not_found');
  return row;
}
async function lockDraft(tx: Transaction, id: string) {
  const row = await lockSchedule(tx, id);
  if (row.status !== 'draft' || row.approvalRequestId) throw new FinanceError('not_open');
  return row;
}
export const rulesOf = (db: Executor, ids: readonly string[]): Promise<FeeRule[]> =>
  ids.length
    ? db
        .select()
        .from(feeRule)
        .where(inArray(feeRule.scheduleId, [...ids]))
        .orderBy(asc(feeRule.purpose), asc(feeRule.code))
    : Promise.resolve([]);

const nextVersion = async (tx: Transaction, name: string) => {
  await lockFees(tx);
  const [row] = await tx
    .select({ last: sql<number>`coalesce(max(${feeSchedule.version}), 0)::int` })
    .from(feeSchedule)
    .where(eq(feeSchedule.name, name));
  return row!.last + 1;
};

/** Starts an empty draft. Nothing is filled in: every fee and date comes from the person, as ICF Nigeria decided it. */
export async function createSchedule(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'fee_schedule:draft');
  const data = parse(details, input);
  return db.transaction(async (tx) => {
    const version = await nextVersion(tx, data.name);
    const [row] = await tx
      .insert(feeSchedule)
      .values({ ...data, version, currency: 'NGN', draftedBy: actor.userId })
      .returning({ id: feeSchedule.id });
    await audit(tx, actor.userId, about(row!.id), 'fee_schedule.drafted', {
      metadata: { version },
    });
    return row!.id;
  });
}

/** A new draft with the same content and name. The earlier version is not touched. */
export async function copySchedule(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'fee_schedule:draft');
  const { schedule } = parse(target, input);
  return db.transaction(async (tx) => {
    const [old] = await tx.select().from(feeSchedule).where(eq(feeSchedule.id, schedule));
    if (!old) throw new FinanceError('not_found');
    const version = await nextVersion(tx, old.name);
    const [row] = await tx
      .insert(feeSchedule)
      .values({
        name: old.name,
        version,
        currency: old.currency,
        effectiveFrom: old.effectiveFrom,
        renewalYear: old.renewalYear,
        termStartsOn: old.termStartsOn,
        termEndsOn: old.termEndsOn,
        dueOn: old.dueOn,
        dueDays: old.dueDays,
        draftedBy: actor.userId,
      })
      .returning({ id: feeSchedule.id });
    const rules = await rulesOf(tx, [old.id]);
    if (rules.length)
      await tx
        .insert(feeRule)
        .values(rules.map((rule) => ({ ...rule, id: undefined, scheduleId: row!.id })));
    await audit(tx, actor.userId, about(row!.id), 'fee_schedule.drafted', {
      metadata: { version, copiedFrom: old.id },
    });
    return row!.id;
  });
}

/** Changes the details of a draft. The name stays, because it links the versions. */
export async function updateSchedule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:draft');
  const { schedule } = parse(target, input);
  const data = parse(details, { ...(input as object), name: 'unchanged' });
  await db.transaction(async (tx) => {
    const row = await lockDraft(tx, schedule);
    await tx
      .update(feeSchedule)
      .set({ ...data, name: undefined })
      .where(eq(feeSchedule.id, row.id));
    await audit(tx, actor.userId, about(row.id), 'fee_schedule.changed');
  });
}

const feeInput = z.object({
  schedule: z.uuid(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{0,29}$/),
  purpose: z.enum(feePurposes),
  description: z.string().trim().min(3).max(120),
  amount: z.string(),
  tierCode: optional(
    z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{0,29}$/),
  ),
  tierName: optional(z.string().trim().min(2).max(80)),
  globalStatuses: z.array(z.enum(tierGlobalStatuses)).max(3).default([]),
});

export async function addFee(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:draft');
  const { schedule, amount, ...data } = parse(feeInput, input);
  const amountMinor = parseAmount(amount);
  if (amountMinor === null) throw new FinanceError('invalid_amount');
  const dues = isDues(data.purpose);
  // Only dues have a tier, and only annual dues have conditions. Anything else was filled in by mistake.
  if (dues ? !data.tierCode || !data.tierName : data.tierCode || data.tierName)
    throw new FinanceError('invalid_input');
  if (isAnnual(data.purpose) !== data.globalStatuses.length > 0)
    throw new FinanceError('invalid_input');
  const globalStatuses = data.globalStatuses.length ? [...new Set(data.globalStatuses)] : null;
  try {
    await db.transaction(async (tx) => {
      const row = await lockDraft(tx, schedule);
      await tx.insert(feeRule).values({ ...data, globalStatuses, scheduleId: row.id, amountMinor });
      await audit(tx, actor.userId, about(row.id), 'fee_schedule.fee_added', {
        metadata: { code: data.code },
      });
    });
  } catch (error) {
    if (violated(error) === 'fee_rule_code') throw new FinanceError('code_used');
    throw error;
  }
}

export async function removeFee(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:draft');
  const { schedule, fee } = parse(target.extend({ fee: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const row = await lockDraft(tx, schedule);
    const { rows } = await tx.execute<{ code: string | null }>(
      sql`select remove_draft_fee(${fee}, ${row.id}) as code`,
    );
    const code = rows[0]?.code;
    if (!code) throw new FinanceError('not_found');
    await audit(tx, actor.userId, about(row.id), 'fee_schedule.fee_removed', {
      metadata: { code },
    });
  });
}

/** Freezes the draft and asks for approval of exactly this content. */
export async function submitSchedule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:draft');
  const data = parse(target.extend({ reason }), input);
  await db.transaction(async (tx) => {
    const row = await lockDraft(tx, data.schedule);
    if (scheduleProblems(row, await rulesOf(tx, [row.id])).length)
      throw new FinanceError('incomplete');
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'fee_schedule',
        requiredApprovals: 1,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning({ id: approvalRequest.id });
    await tx
      .update(feeSchedule)
      .set({ approvalRequestId: request!.id })
      .where(eq(feeSchedule.id, row.id));
    await audit(tx, actor.userId, about(row.id), 'fee_schedule.sent', { reason: data.reason });
    for (const person of await holdersOf(tx, approver))
      if (person !== actor.userId)
        await queueMessage(tx, {
          kind: 'fees.waiting',
          to: person,
          about: about(row.id),
          key: request!.id,
        });
  });
}

async function lockWaiting(tx: Transaction, id: string) {
  const schedule = await lockSchedule(tx, id);
  if (schedule.status !== 'draft' || !schedule.approvalRequestId)
    throw new FinanceError('not_open');
  const [request] = await tx
    .select()
    .from(approvalRequest)
    .where(eq(approvalRequest.id, schedule.approvalRequestId));
  return { schedule, request: request! };
}

/** Takes the request back, so that the draft can be changed. Only the person who sent it. */
export async function withdrawSchedule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:draft');
  const data = parse(target, input);
  await db.transaction(async (tx) => {
    const { schedule, request } = await lockWaiting(tx, data.schedule);
    if (request.requestedBy !== actor.userId) throw new FinanceError('not_allowed');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, request.id));
    await tx
      .update(feeSchedule)
      .set({ approvalRequestId: null })
      .where(eq(feeSchedule.id, schedule.id));
    await audit(tx, actor.userId, about(schedule.id), 'fee_schedule.withdrawn');
  });
}

/** Everyone who had a hand in the draft. None of them may approve it. */
const editorsOf = async (db: Executor, schedule: Schedule) =>
  new Set([
    schedule.draftedBy,
    ...(
      await db
        .selectDistinct({ id: auditEvent.actorId })
        .from(auditEvent)
        .where(
          and(
            eq(auditEvent.targetType, 'fee_schedule'),
            eq(auditEvent.targetId, schedule.id),
            inArray(auditEvent.action, [
              'fee_schedule.drafted',
              'fee_schedule.changed',
              'fee_schedule.fee_added',
              'fee_schedule.fee_removed',
              'fee_schedule.sent',
            ]),
          ),
        )
    ).flatMap((row) => row.id ?? []),
  ]);

/** Approved schedules that price the same fee on the same days. */
async function rivalsOf(db: Executor, schedule: Schedule, rules: readonly FeeRule[]) {
  const others = await db
    .select()
    .from(feeSchedule)
    .where(and(eq(feeSchedule.status, 'approved'), ne(feeSchedule.id, schedule.id)));
  const theirRules = await rulesOf(
    db,
    others.map((other) => other.id),
  );
  return others.filter(
    (other) =>
      overlap(other, schedule) &&
      samePrice(
        { schedule, rules },
        { schedule: other, rules: theirRules.filter((rule) => rule.scheduleId === other.id) },
      ),
  );
}
/** The earlier version ends the day before. A schedule with another name, or a later start, is a conflict. */
const replaceable = (old: Schedule, next: Schedule) =>
  old.name === next.name && old.effectiveFrom < next.effectiveFrom;

/** Approves or returns a schedule. Never by someone who drafted, changed or sent it. */
export async function decideSchedule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:approve');
  const data = parse(
    z.object({
      schedule: z.uuid(),
      // The request on screen, so that a decision covers what the person read.
      request: z.uuid(),
      decision: z.enum(['approved', 'returned']),
      reason,
    }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    await lockFees(tx);
    const { schedule, request } = await lockWaiting(tx, data.schedule);
    if (request.id !== data.request) throw new FinanceError('changed');
    // The role may have been taken away while this waited.
    if (!(await getActiveRoles(tx, actor.userId)).includes(approver))
      throw new FinanceError('not_allowed');
    if (request.requestedBy === actor.userId || (await editorsOf(tx, schedule)).has(actor.userId))
      throw new FinanceError('own_request');
    const rules = await rulesOf(tx, [schedule.id]);
    const rivals = data.decision === 'approved' ? await rivalsOf(tx, schedule, rules) : [];
    if (data.decision === 'approved') {
      if (scheduleProblems(schedule, rules).length) throw new FinanceError('incomplete');
      if (rivals.some((old) => !replaceable(old, schedule))) throw new FinanceError('overlaps');
      if (rivals.length && schedule.effectiveFrom < today())
        throw new FinanceError('starts_too_early');
    }
    await tx.insert(approvalDecision).values({
      requestId: request.id,
      decidedBy: actor.userId,
      actingRole: approver,
      decision: data.decision,
      reason: data.reason,
    });
    if (data.decision === 'approved') {
      const lastDay = addDays(schedule.effectiveFrom, -1);
      for (const old of rivals) {
        await tx
          .update(feeSchedule)
          .set({ effectiveTo: lastDay })
          .where(eq(feeSchedule.id, old.id));
        await audit(tx, actor.userId, about(old.id), 'fee_schedule.replaced', {
          metadata: { by: schedule.id, lastDay },
        });
      }
      await tx
        .update(feeSchedule)
        .set({ status: 'approved', approvedAt: new Date() })
        .where(eq(feeSchedule.id, schedule.id));
    } else
      await tx
        .update(feeSchedule)
        .set({ approvalRequestId: null })
        .where(eq(feeSchedule.id, schedule.id));
    await audit(tx, actor.userId, about(schedule.id), `fee_schedule.${data.decision}`, {
      reason: data.reason,
      metadata: { request: request.id },
    });
    await queueMessage(tx, {
      kind: 'fees.decided',
      to: request.requestedBy,
      about: about(schedule.id),
      key: request.id,
    });
  });
}

/** Stops new invoices from an approved schedule. Invoices already issued keep their fees. */
export async function retireSchedule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'fee_schedule:approve');
  const data = parse(target.extend({ reason }), input);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    await lockFees(tx);
    const row = await lockSchedule(tx, data.schedule);
    if (row.status !== 'approved') throw new FinanceError('not_open');
    await tx.update(feeSchedule).set({ status: 'retired' }).where(eq(feeSchedule.id, row.id));
    await audit(tx, actor.userId, about(row.id), 'fee_schedule.retired', { reason: data.reason });
  });
}

export type ScheduleState = 'draft' | 'waiting' | 'in_force' | 'later' | 'ended' | 'retired';
export function stateOf(schedule: Schedule, on = today()): ScheduleState {
  if (schedule.status === 'draft') return schedule.approvalRequestId ? 'waiting' : 'draft';
  if (schedule.status === 'retired') return 'retired';
  if (inForce(schedule, on)) return 'in_force';
  return schedule.effectiveFrom > on ? 'later' : 'ended';
}

export async function listSchedules(db: Database, actor: Actor) {
  authorise(actor, 'fee_schedule:view');
  const rows = await db
    .select()
    .from(feeSchedule)
    .orderBy(asc(feeSchedule.name), desc(feeSchedule.version))
    .limit(200);
  return rows.map((row) => ({ ...row, state: stateOf(row) }));
}
export type ScheduleRow = Awaited<ReturnType<typeof listSchedules>>[number];

export async function countWaitingSchedules(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'fee_schedule:view');
  return db.$count(
    feeSchedule,
    and(eq(feeSchedule.status, 'draft'), isNotNull(feeSchedule.approvalRequestId)),
  );
}

/** One schedule with its fees, its approval record and everything that happened to it. */
export async function getSchedule(db: Database, actor: Actor, id: string) {
  authorise(actor, 'fee_schedule:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [schedule] = await db.select().from(feeSchedule).where(eq(feeSchedule.id, id));
  if (!schedule) return null;
  const rules = await rulesOf(db, [id]);
  const [request] = schedule.approvalRequestId
    ? await db
        .select()
        .from(approvalRequest)
        .where(eq(approvalRequest.id, schedule.approvalRequestId))
    : [];
  const history = await db
    .select({
      id: auditEvent.id,
      action: auditEvent.action,
      at: auditEvent.occurredAt,
      reason: auditEvent.reason,
      by: user.name,
    })
    .from(auditEvent)
    .leftJoin(user, eq(user.id, auditEvent.actorId))
    .where(and(eq(auditEvent.targetType, 'fee_schedule'), eq(auditEvent.targetId, id)))
    .orderBy(desc(auditEvent.id));
  const rivals = schedule.status === 'draft' ? await rivalsOf(db, schedule, rules) : [];
  return {
    ...schedule,
    state: stateOf(schedule),
    rules,
    problems: schedule.status === 'draft' ? scheduleProblems(schedule, rules) : [],
    requestId: request?.id ?? null,
    requestReason: request?.reason ?? null,
    isRequester: request?.requestedBy === actor.userId,
    mayDecide: !(await editorsOf(db, schedule)).has(actor.userId),
    replaces: rivals.filter((old) => replaceable(old, schedule)),
    conflicts: rivals.filter((old) => !replaceable(old, schedule)),
    history,
  };
}
export type ScheduleView = NonNullable<Awaited<ReturnType<typeof getSchedule>>>;
