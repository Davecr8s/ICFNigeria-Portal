import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  auditEvent,
  feeRule,
  feeSchedule,
  renewalCycle,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { FinanceError } from './errors';
import { audit, authorise, parse, reason, today } from './shared';
import { mostShown } from '@/platform/limits';

export type Cycle = typeof renewalCycle.$inferSelect;
const approver = 'president' as const;
const about = (id: string) => ['renewal_cycle', id] as const;
/** One change to approved dates at a time. */
const lockCycles = (tx: Transaction) => tx.execute(sql`select pg_advisory_xact_lock(72419008)`);

const target = z.object({ cycle: z.uuid() });
/** Dates typed in one box, one on each line or with commas between them. */
const dayList = z.string().transform((text, ctx) => {
  const days = [...new Set(text.split(/[\s,;]+/).filter(Boolean))].sort();
  if (days.length > 12 || days.some((day) => !z.iso.date().safeParse(day).success)) {
    ctx.addIssue({ code: 'custom', message: 'Not a list of days' });
    return z.NEVER;
  }
  return days;
});
const details = z
  .object({
    schedule: z.uuid(),
    opensOn: z.iso.date(),
    graceEndsOn: z.iso.date(),
    remindOn: dayList,
  })
  .refine(({ opensOn, graceEndsOn }) => graceEndsOn >= opensOn)
  .refine(({ opensOn, graceEndsOn, remindOn }) =>
    remindOn.every((day) => day >= opensOn && day <= graceEndsOn),
  );

/** Approved fee versions that hold renewal dues. A cycle names exactly one. */
async function renewalFees(db: Executor, id?: string) {
  return db
    .selectDistinct({
      id: feeSchedule.id,
      name: feeSchedule.name,
      version: feeSchedule.version,
      year: feeSchedule.renewalYear,
      dueOn: feeSchedule.dueOn,
    })
    .from(feeSchedule)
    .innerJoin(feeRule, and(eq(feeRule.scheduleId, feeSchedule.id), eq(feeRule.purpose, 'renewal')))
    .where(
      and(
        eq(feeSchedule.status, 'approved'),
        isNotNull(feeSchedule.renewalYear),
        id ? eq(feeSchedule.id, id) : undefined,
      ),
    )
    .orderBy(asc(feeSchedule.renewalYear), asc(feeSchedule.name));
}
export async function listRenewalFees(db: Database, actor: Actor) {
  authorise(actor, 'renewal_cycle:draft');
  return renewalFees(db);
}

async function lockCycle(tx: Transaction, id: string): Promise<Cycle> {
  const [row] = await tx.select().from(renewalCycle).where(eq(renewalCycle.id, id)).for('update');
  if (!row) throw new FinanceError('not_found');
  return row;
}

/** Starts a draft, or changes one that was not sent. Every date comes from the person. */
export async function saveCycle(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'renewal_cycle:draft');
  const { cycle } = parse(
    z.object({ cycle: z.union([z.literal(''), z.uuid()]).default('') }),
    input,
  );
  const { schedule, ...dates } = parse(details, input);
  return db.transaction(async (tx) => {
    await lockCycles(tx);
    const [fees] = await renewalFees(tx, schedule);
    if (!fees) throw new FinanceError('not_open');
    if (fees.dueOn && fees.dueOn > dates.graceEndsOn) throw new FinanceError('invalid_input');
    if (cycle) {
      const row = await lockCycle(tx, cycle);
      if (row.status !== 'draft' || row.approvalRequestId) throw new FinanceError('not_open');
      if (fees.year !== row.renewalYear) throw new FinanceError('invalid_input');
      await tx
        .update(renewalCycle)
        .set({ ...dates, feeScheduleId: schedule })
        .where(eq(renewalCycle.id, cycle));
      await audit(tx, actor.userId, about(cycle), 'renewal_cycle.changed');
      return cycle;
    }
    const [last] = await tx
      .select({ version: sql<number>`coalesce(max(${renewalCycle.version}), 0)::int` })
      .from(renewalCycle)
      .where(eq(renewalCycle.renewalYear, fees.year!));
    const [row] = await tx
      .insert(renewalCycle)
      .values({
        ...dates,
        renewalYear: fees.year!,
        version: last!.version + 1,
        feeScheduleId: schedule,
        draftedBy: actor.userId,
      })
      .returning({ id: renewalCycle.id });
    await audit(tx, actor.userId, about(row!.id), 'renewal_cycle.drafted');
    return row!.id;
  });
}

export async function submitCycle(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'renewal_cycle:draft');
  const data = parse(target.extend({ reason }), input);
  await db.transaction(async (tx) => {
    const row = await lockCycle(tx, data.cycle);
    if (row.status !== 'draft' || row.approvalRequestId) throw new FinanceError('not_open');
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'renewal_cycle',
        requiredApprovals: 1,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning({ id: approvalRequest.id });
    await tx
      .update(renewalCycle)
      .set({ approvalRequestId: request!.id })
      .where(eq(renewalCycle.id, row.id));
    await audit(tx, actor.userId, about(row.id), 'renewal_cycle.sent', { reason: data.reason });
    for (const person of await holdersOf(tx, approver))
      if (person !== actor.userId)
        await queueMessage(tx, {
          kind: 'renewal.approval_waiting',
          to: person,
          about: about(row.id),
          key: request!.id,
        });
  });
}

async function lockWaiting(tx: Transaction, id: string) {
  const cycle = await lockCycle(tx, id);
  if (cycle.status !== 'draft' || !cycle.approvalRequestId) throw new FinanceError('not_open');
  const [request] = await tx
    .select()
    .from(approvalRequest)
    .where(eq(approvalRequest.id, cycle.approvalRequestId));
  return { cycle, request: request! };
}

export async function withdrawCycle(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'renewal_cycle:draft');
  const data = parse(target, input);
  await db.transaction(async (tx) => {
    const { cycle, request } = await lockWaiting(tx, data.cycle);
    if (request.requestedBy !== actor.userId) throw new FinanceError('not_allowed');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, request.id));
    await tx
      .update(renewalCycle)
      .set({ approvalRequestId: null })
      .where(eq(renewalCycle.id, cycle.id));
    await audit(tx, actor.userId, about(cycle.id), 'renewal_cycle.withdrawn');
  });
}

/** Everyone who had a hand in the draft. None of them may approve it. */
const editorsOf = async (db: Executor, cycle: Pick<Cycle, 'id' | 'draftedBy'>) =>
  new Set([
    cycle.draftedBy,
    ...(
      await db
        .selectDistinct({ id: auditEvent.actorId })
        .from(auditEvent)
        .where(
          and(
            eq(auditEvent.targetType, 'renewal_cycle'),
            eq(auditEvent.targetId, cycle.id),
            inArray(auditEvent.action, [
              'renewal_cycle.drafted',
              'renewal_cycle.changed',
              'renewal_cycle.sent',
            ]),
          ),
        )
    ).flatMap((row) => row.id ?? []),
  ]);

export async function decideCycle(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'renewal_cycle:approve');
  const data = parse(
    z.object({
      cycle: z.uuid(),
      // The request on screen, so that a decision covers what the person read.
      request: z.uuid(),
      decision: z.enum(['approved', 'returned']),
      reason,
    }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    await lockCycles(tx);
    const { cycle, request } = await lockWaiting(tx, data.cycle);
    if (request.id !== data.request) throw new FinanceError('changed');
    if (!(await getActiveRoles(tx, actor.userId)).includes(approver))
      throw new FinanceError('not_allowed');
    if (request.requestedBy === actor.userId || (await editorsOf(tx, cycle)).has(actor.userId))
      throw new FinanceError('own_request');
    if (data.decision === 'approved' && !(await renewalFees(tx, cycle.feeScheduleId)).length)
      throw new FinanceError('held');
    await tx.insert(approvalDecision).values({
      requestId: request.id,
      decidedBy: actor.userId,
      actingRole: approver,
      decision: data.decision,
      reason: data.reason,
    });
    if (data.decision === 'approved') {
      const [old] = await tx
        .update(renewalCycle)
        .set({ status: 'retired' })
        .where(
          and(eq(renewalCycle.renewalYear, cycle.renewalYear), eq(renewalCycle.status, 'approved')),
        )
        .returning({ id: renewalCycle.id });
      if (old)
        await audit(tx, actor.userId, about(old.id), 'renewal_cycle.replaced', {
          metadata: { by: cycle.id },
        });
      await tx
        .update(renewalCycle)
        .set({ status: 'approved', approvedAt: new Date() })
        .where(eq(renewalCycle.id, cycle.id));
    } else
      await tx
        .update(renewalCycle)
        .set({ approvalRequestId: null })
        .where(eq(renewalCycle.id, cycle.id));
    await audit(tx, actor.userId, about(cycle.id), `renewal_cycle.${data.decision}`, {
      reason: data.reason,
      metadata: { request: request.id },
    });
    await queueMessage(tx, {
      kind: 'renewal.approval_decided',
      to: request.requestedBy,
      about: about(cycle.id),
      key: request.id,
    });
  });
}

/** Stops a cycle: no new confirmations, reminders or lapsing. Invoices already issued do not change. */
export async function stopCycle(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'renewal_cycle:approve');
  const data = parse(target.extend({ reason }), input);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    await lockCycles(tx);
    const row = await lockCycle(tx, data.cycle);
    if (row.status !== 'approved') throw new FinanceError('not_open');
    await tx.update(renewalCycle).set({ status: 'retired' }).where(eq(renewalCycle.id, row.id));
    await audit(tx, actor.userId, about(row.id), 'renewal_cycle.stopped', { reason: data.reason });
  });
}

export type CycleState = 'draft' | 'waiting' | 'approved' | 'retired';
/** Every cycle with its fee version and its waiting request, for the people who draft, approve or work with it. */
export async function listCycles(db: Database, actor: Actor) {
  if (!actor.roles.includes(approver)) authorise(actor, 'renewal:view');
  else authorise(actor, 'renewal_cycle:approve');
  const rows = await db
    .select({
      cycle: renewalCycle,
      fees: sql<string>`${feeSchedule.name} || ', version ' || ${feeSchedule.version}`,
      termStartsOn: feeSchedule.termStartsOn,
      termEndsOn: feeSchedule.termEndsOn,
      requestReason: approvalRequest.reason,
      requestedBy: approvalRequest.requestedBy,
      requester: user.name,
    })
    .from(renewalCycle)
    .innerJoin(feeSchedule, eq(feeSchedule.id, renewalCycle.feeScheduleId))
    .leftJoin(approvalRequest, eq(approvalRequest.id, renewalCycle.approvalRequestId))
    .leftJoin(user, eq(user.id, approvalRequest.requestedBy))
    .orderBy(desc(renewalCycle.renewalYear), desc(renewalCycle.version))
    .limit(mostShown);
  return Promise.all(
    rows.map(async ({ cycle, requestedBy, ...more }) => ({
      ...cycle,
      ...more,
      state: (cycle.status === 'draft' && cycle.approvalRequestId
        ? 'waiting'
        : cycle.status) as CycleState,
      isRequester: requestedBy === actor.userId,
      mayDecide: cycle.status === 'draft' && !(await editorsOf(db, cycle)).has(actor.userId),
    })),
  );
}
export type CycleView = Awaited<ReturnType<typeof listCycles>>[number];

/** Cycles that members can use today, the earliest year first. A year that is over is left out. */
export async function openCycles(db: Executor, on = today()) {
  return db
    .select({
      id: renewalCycle.id,
      year: renewalCycle.renewalYear,
      scheduleId: renewalCycle.feeScheduleId,
      graceEndsOn: renewalCycle.graceEndsOn,
      remindOn: renewalCycle.remindOn,
      termStartsOn: feeSchedule.termStartsOn,
      termEndsOn: feeSchedule.termEndsOn,
    })
    .from(renewalCycle)
    .innerJoin(feeSchedule, eq(feeSchedule.id, renewalCycle.feeScheduleId))
    .where(
      and(
        eq(renewalCycle.status, 'approved'),
        sql`${renewalCycle.opensOn} <= ${on}`,
        sql`${feeSchedule.termEndsOn} >= ${on}`,
      ),
    )
    .orderBy(asc(renewalCycle.renewalYear));
}
export type OpenCycle = Awaited<ReturnType<typeof openCycles>>[number];
