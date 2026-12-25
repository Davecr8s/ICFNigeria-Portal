import { asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor } from '@/platform/database/client';
import { approvalRequest, attendanceRule, event, user } from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { EventError } from './errors';
import { requireNoList } from './matching';
import {
  openRequest,
  readDecision,
  recordDecision,
  requestState,
  requireEligibility,
  tellApprovers,
  withdrawRequest,
} from './qualify-approval';
import { audit, authorise, lockEvent, parse, reason } from './shared';

const auditRule = (
  db: Parameters<typeof recordAudit>[0],
  actor: Actor,
  id: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) =>
  recordAudit(db, {
    actorId: actor.userId,
    action,
    targetType: 'attendance_rule',
    targetId: id,
    ...more,
  });

const proposal = z.object({
  name: z.string().trim().min(3).max(100),
  minutes: z.coerce.number().int().min(1).max(1440),
  counts: z.enum(['scheduled', 'all']),
  reason,
});

/** Asks for a rule, or for the next version of one with the same name. It never changes afterwards. */
export async function proposeRule(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'eligibility:prepare');
  requireEligibility();
  const data = parse(proposal, input);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(72419022)`);
    const [last] = await tx
      .select({
        name: attendanceRule.name,
        version: attendanceRule.version,
        minutes: attendanceRule.minimumMinutes,
        scheduledOnly: attendanceRule.scheduledOnly,
        state: requestState(attendanceRule.approvalRequestId),
      })
      .from(attendanceRule)
      .where(sql`lower(${attendanceRule.name}) = lower(${data.name})`)
      .orderBy(desc(attendanceRule.version))
      .limit(1);
    if (last?.state === 'waiting') throw new EventError('change_open');
    const scheduledOnly = data.counts === 'scheduled';
    if (
      last?.state === 'approved' &&
      last.minutes === data.minutes &&
      last.scheduledOnly === scheduledOnly
    )
      throw new EventError('nothing_new');
    const request = await openRequest(tx, actor, 'attendance_rule', data.reason);
    const [row] = await tx
      .insert(attendanceRule)
      .values({
        name: last?.name ?? data.name,
        version: (last?.version ?? 0) + 1,
        minimumMinutes: data.minutes,
        scheduledOnly,
        approvalRequestId: request,
        createdBy: actor.userId,
      })
      .returning({ id: attendanceRule.id });
    await tellApprovers(tx, actor, ['attendance_rule', row!.id], request);
    await auditRule(tx, actor, row!.id, 'attendance_rule.proposed', { reason: data.reason });
    return row!.id;
  });
}

const one = z.object({ rule: z.uuid() });
export async function withdrawRule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  const data = parse(one, input);
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(attendanceRule).where(eq(attendanceRule.id, data.rule));
    if (!row?.approvalRequestId) throw new EventError('not_found');
    await withdrawRequest(tx, row.approvalRequestId);
    await auditRule(tx, actor, row.id, 'attendance_rule.withdrawn');
  });
}

export async function decideRule(db: Database, actor: Actor, input: unknown) {
  const data = readDecision(actor, input);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(attendanceRule)
      .where(eq(attendanceRule.approvalRequestId, data.request));
    if (!row) throw new EventError('not_found');
    const { words, metadata } = await recordDecision(
      tx,
      actor,
      data,
      ['attendance_rule', row.id],
      new Set([row.createdBy]),
    );
    await auditRule(tx, actor, row.id, `attendance_rule.${data.decision}`, {
      reason: words,
      metadata,
    });
    return data.decision;
  });
}

const ruleRows = (db: Executor) =>
  db
    .select({
      id: attendanceRule.id,
      name: attendanceRule.name,
      version: attendanceRule.version,
      minutes: attendanceRule.minimumMinutes,
      scheduledOnly: attendanceRule.scheduledOnly,
      createdBy: attendanceRule.createdBy,
      by: user.name,
      at: attendanceRule.createdAt,
      request: attendanceRule.approvalRequestId,
      reason: approvalRequest.reason,
      state: requestState(attendanceRule.approvalRequestId),
    })
    .from(attendanceRule)
    .innerJoin(user, eq(user.id, attendanceRule.createdBy))
    .leftJoin(approvalRequest, eq(approvalRequest.id, attendanceRule.approvalRequestId))
    .orderBy(asc(attendanceRule.name), desc(attendanceRule.version));
export type RuleRow = Awaited<ReturnType<typeof ruleRows>>[number];

/** Every version, for the people who propose them. */
export async function listAllRules(db: Database, actor: Actor) {
  authorise(actor, 'eligibility:prepare');
  return ruleRows(db);
}
export async function listWaitingRules(db: Database, actor: Actor) {
  authorise(actor, 'eligibility:approve');
  return (await ruleRows(db)).filter((row) => row.state === 'waiting');
}
/** One approved version, for an event that is being prepared. */
export const approvedRule = async (db: Executor, id: string) =>
  (await ruleRows(db)).find((row) => row.id === id && row.state === 'approved') ?? null;
/** What an event can take: the newest approved version of each rule, and the one that it has already. */
export async function listRules(db: Executor, actor: Actor, has: string | null = null) {
  authorise(actor, 'event:draft');
  const names = new Set<string>();
  return (await ruleRows(db)).filter((row) => {
    const isNewest = !names.has(row.name);
    if (row.state === 'approved') names.add(row.name);
    return row.state === 'approved' && (isNewest || row.id === has);
  });
}

/** Gives a published event its rule, once. A draft takes one in its own form. */
export async function setEventRule(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  requireEligibility();
  const data = parse(one.extend({ event: z.uuid(), reason }), input);
  const rule = (await listRules(db, actor)).find((row) => row.id === data.rule);
  if (!rule) throw new EventError('invalid_input');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    await requireNoList(tx, row.id);
    if (
      (row.status !== 'published' && row.status !== 'completed') ||
      row.attendanceMinimumMinutes !== null
    )
      throw new EventError('not_open');
    await tx
      .update(event)
      .set({
        attendanceRuleId: rule.id,
        attendanceMinimumMinutes: rule.minutes,
        updatedAt: new Date(),
      })
      .where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'event.rule_set', {
      reason: data.reason,
      metadata: { rule: rule.id, version: rule.version, minutes: rule.minutes },
    });
  });
}
