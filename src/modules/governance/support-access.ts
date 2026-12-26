import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { findMemberForSupport, readMemberForSupport } from '@/modules/identity';
import { recordAudit } from '@/platform/audit/record';
import { withinLimit } from '@/platform/auth/limits';
import type { Database, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  authoriserRoles,
  member,
  supportAccess,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { holdersOf } from '@/platform/permissions/active-roles';
import { decide, type Actor } from '@/platform/permissions/policy';
import { authorise, lockAccess, parse, reason } from './access-commands';
import { AccessError } from './errors';
import { handoversOpen, mustBeOpen } from './handovers';
import { mostShown } from '@/platform/limits';

export const supportMinutes = [30, 60, 120] as const;
export type SupportStatus = 'waiting' | 'returned' | 'withdrawn' | 'open' | 'ended';

/** The super admin asks to read one record. The answer never says whose record it is. */
export async function requestSupportAccess(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'support_access:request');
  mustBeOpen();
  const data = parse(
    z.object({
      record: z.string().trim().min(3).max(254),
      minutes: z.coerce
        .number()
        .refine((value) => supportMinutes.some((allowed) => allowed === value)),
      reason,
    }),
    input,
  );
  // Counted before the search, so that this cannot be used to try many addresses.
  if (!(await withinLimit(db, 'saveRequest', `support:${actor.userId}`)))
    throw new AccessError('too_many');
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const found = await findMemberForSupport(tx, data.record);
    if (!found) throw new AccessError('not_found');
    if (found.userId === actor.userId) throw new AccessError('own_access');
    const already = await tx
      .select({ id: supportAccess.id })
      .from(supportAccess)
      .innerJoin(approvalRequest, eq(approvalRequest.id, supportAccess.approvalRequestId))
      .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
      .where(
        and(
          eq(supportAccess.memberId, found.id),
          eq(supportAccess.requestedBy, actor.userId),
          isNull(approvalRequest.withdrawnAt),
          isNull(approvalDecision.id),
        ),
      );
    if (already.length) throw new AccessError('already_requested');
    const [approval] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'support_access',
        requiredApprovals: 1,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning({ id: approvalRequest.id });
    const [row] = await tx
      .insert(supportAccess)
      .values({
        approvalRequestId: approval!.id,
        requestedBy: actor.userId,
        memberId: found.id,
        minutes: data.minutes,
      })
      .returning({ id: supportAccess.id });
    await note(tx, actor, row!.id, 'requested', { reason: data.reason, member: found.id });
    const people = new Set(
      (await Promise.all(authoriserRoles.map((role) => holdersOf(tx, role)))).flat(),
    );
    for (const to of people)
      if (to !== actor.userId && to !== found.userId)
        await queueMessage(tx, {
          kind: 'support.request_waiting',
          to,
          about: ['support_access', row!.id],
          key: row!.id,
        });
  });
}

const note = (
  tx: Transaction,
  actor: Actor,
  id: string,
  what: string,
  { reason: why, member: about }: { reason?: string; member: string },
) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action: `support_access.${what}`,
    targetType: 'support_access',
    targetId: id,
    ...(why && { reason: why }),
    metadata: { member: about },
  });

async function find(tx: Transaction, id: string) {
  const [row] = await tx
    .select({
      access: supportAccess,
      approval: approvalRequest,
      decision: approvalDecision.decision,
      about: member.userId,
    })
    .from(supportAccess)
    .innerJoin(approvalRequest, eq(approvalRequest.id, supportAccess.approvalRequestId))
    .innerJoin(member, eq(member.id, supportAccess.memberId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(eq(supportAccess.id, id));
  if (!row) throw new AccessError('not_open');
  return row;
}

/** One of the three offices agrees. The time starts at that moment. */
export async function decideSupportAccess(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'support_access:approve');
  mustBeOpen();
  const data = parse(
    z.object({ access: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    input,
  );
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const { access, approval, decision, about } = await find(tx, data.access);
    if (decision || approval.withdrawnAt) throw new AccessError('not_open');
    if (approval.requestedBy === actor.userId) throw new AccessError('needs_other_officer');
    if (about === actor.userId) throw new AccessError('own_access');
    await tx.insert(approvalDecision).values({
      requestId: approval.id,
      decidedBy: actor.userId,
      actingRole: actor.roles.find((role) => authoriserRoles.some((one) => one === role))!,
      decision: data.decision,
      reason: data.reason,
    });
    if (data.decision === 'approved')
      await tx
        .update(supportAccess)
        .set({
          startsAt: sql`now()`,
          endsAt: sql`now() + ${supportAccess.minutes} * interval '1 minute'`,
        })
        .where(eq(supportAccess.id, access.id));
    await note(tx, actor, access.id, data.decision, {
      reason: data.reason,
      member: access.memberId,
    });
    await queueMessage(tx, {
      kind: 'support.answered',
      to: approval.requestedBy,
      about: ['support_access', access.id],
      key: access.id,
    });
  });
}

/** Ends it early, or takes the request back. The person who asked can always do so, and so can the three offices. */
export async function endSupportAccess(db: Database, actor: Actor, input: unknown) {
  if (
    decide(actor, 'support_access:request') !== 'allowed' &&
    decide(actor, 'support_access:approve') !== 'allowed'
  )
    throw new AccessError('not_allowed');
  mustBeOpen();
  const data = parse(z.object({ access: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const { access, approval, decision } = await find(tx, data.access);
    const mine = access.requestedBy === actor.userId;
    if (!mine && decide(actor, 'support_access:approve') !== 'allowed')
      throw new AccessError('not_allowed');
    const waiting = !decision && !approval.withdrawnAt;
    if (waiting && mine)
      await tx
        .update(approvalRequest)
        .set({ withdrawnAt: new Date() })
        .where(eq(approvalRequest.id, approval.id));
    else if (access.endsAt && access.endsAt > new Date() && !access.endedAt)
      await tx
        .update(supportAccess)
        .set({ endedAt: new Date(), endedBy: actor.userId })
        .where(eq(supportAccess.id, access.id));
    else throw new AccessError('not_open');
    await note(tx, actor, access.id, waiting ? 'withdrawn' : 'ended', { member: access.memberId });
  });
}

const requester = alias(user, 'requester');
const decidedBy = alias(user, 'decided_by_person');
const inForce = sql`${supportAccess.endsAt} > now() and ${supportAccess.endedAt} is null`;

/** The newest 100. The super admin sees only their own requests, and the name only while the access is open. */
export async function listSupportAccess(db: Database, actor: Actor) {
  const approver = decide(actor, 'support_access:approve') === 'allowed';
  if (!approver && decide(actor, 'support_access:request') !== 'allowed')
    throw new AccessError('not_allowed');
  mustBeOpen();
  const rows = await db
    .select({
      id: supportAccess.id,
      name: member.fullName,
      about: member.userId,
      askedById: supportAccess.requestedBy,
      askedBy: requester.name,
      askedAt: supportAccess.createdAt,
      minutes: supportAccess.minutes,
      reason: approvalRequest.reason,
      decidedBy: decidedBy.name,
      answer: approvalDecision.reason,
      startsAt: supportAccess.startsAt,
      endsAt: sql<Date | null>`least(${supportAccess.endedAt}, ${supportAccess.endsAt})`.mapWith(
        supportAccess.endsAt,
      ),
      views: sql<number>`(select count(*)::int from audit_event e where e.target_type = 'support_access'
        and e.target_id = ${supportAccess.id}::text and e.action = 'support_access.read')`,
      status: sql<SupportStatus>`case when ${approvalRequest.withdrawnAt} is not null then 'withdrawn'
        when ${approvalDecision.decision} is null then 'waiting' when ${approvalDecision.decision} = 'returned' then 'returned'
        when ${inForce} then 'open' else 'ended' end`,
    })
    .from(supportAccess)
    .innerJoin(approvalRequest, eq(approvalRequest.id, supportAccess.approvalRequestId))
    .innerJoin(member, eq(member.id, supportAccess.memberId))
    .innerJoin(requester, eq(requester.id, supportAccess.requestedBy))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .leftJoin(decidedBy, eq(decidedBy.id, approvalDecision.decidedBy))
    .where(approver ? undefined : eq(supportAccess.requestedBy, actor.userId))
    .orderBy(desc(supportAccess.createdAt))
    .limit(mostShown);
  return rows.map(({ about, askedById, name, ...row }) => {
    const mine = askedById === actor.userId;
    return {
      ...row,
      name: approver || row.status === 'open' ? name : null,
      canDecide: approver && row.status === 'waiting' && !mine && about !== actor.userId,
      canEnd: row.status === 'open' || (row.status === 'waiting' && mine),
      canRead:
        row.status === 'open' && mine && decide(actor, 'support_access:request') === 'allowed',
    };
  });
}
export type SupportRow = Awaited<ReturnType<typeof listSupportAccess>>[number];

/** The facts of the record. Asks again for the approval and the time on every view, and records the view. */
export async function readSupportRecord(db: Database, actor: Actor, id: unknown) {
  if (decide(actor, 'support_access:request') !== 'allowed') throw new AccessError('not_allowed');
  mustBeOpen();
  const known = z.uuid().safeParse(id);
  if (!known.success) return null;
  const [access] = await db
    .select({ memberId: supportAccess.memberId, endsAt: supportAccess.endsAt })
    .from(supportAccess)
    .where(
      and(eq(supportAccess.id, known.data), eq(supportAccess.requestedBy, actor.userId), inForce),
    );
  if (!access) return null;
  const facts = await readMemberForSupport(db, access.memberId);
  if (!facts) return null;
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'support_access.read',
    targetType: 'support_access',
    targetId: known.data,
    metadata: { member: access.memberId },
  });
  return { ...facts, endsAt: access.endsAt! };
}

export async function countSupportToDecide(db: Database, actor: Actor): Promise<number> {
  if (!handoversOpen()) return 0;
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(supportAccess)
    .innerJoin(approvalRequest, eq(approvalRequest.id, supportAccess.approvalRequestId))
    .innerJoin(member, eq(member.id, supportAccess.memberId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(
      and(
        isNull(approvalRequest.withdrawnAt),
        isNull(approvalDecision.id),
        ne(supportAccess.requestedBy, actor.userId),
        sql`${member.userId} is distinct from ${actor.userId}`,
      ),
    );
  return row!.count;
}
