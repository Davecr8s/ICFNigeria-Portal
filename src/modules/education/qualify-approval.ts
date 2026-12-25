import { eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Executor, Transaction } from '@/platform/database/client';
import { approvalDecision, approvalRequest, user } from '@/platform/database/schema';
import type { MessageKindName } from '@/platform/messages/kinds';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { EventError } from './errors';
import { authorise, optional, parse, reason } from './shared';

/** Closed: nobody can make a rule, or judge who qualifies. */
export const eligibilityOpen = () => getEnv().ELIGIBILITY_MODE === 'open';
export function requireEligibility() {
  if (!eligibilityOpen()) throw new EventError('eligibility_closed');
}

/** A default until ICF Nigeria names the approver and the stand-in (D11). */
const approvers = ['membership_director', 'president'] as const satisfies readonly Role[];

export type RequestState = 'waiting' | 'approved' | 'returned' | 'withdrawn';
/** Where a request stands. Every request here needs one approval. */
export const requestState = (id: AnyPgColumn | SQL) => sql<RequestState>`(
  select case when r.withdrawn_at is not null then 'withdrawn'
    else coalesce((select d.decision from approval_decision d where d.request_id = r.id), 'waiting') end
  from approval_request r where r.id = ${id})`;

type About = readonly [
  'event' | 'attendance_rule' | 'certificate_template' | 'certificate',
  string,
];
/** Everything that the same approvers decide. */
export const requestKinds = [
  'attendance_rule',
  'certificate_release',
  'certificate_template',
  'certificate_change',
] as const;

export async function openRequest(
  tx: Transaction,
  actor: Actor,
  kind: (typeof requestKinds)[number],
  why: string,
): Promise<string> {
  const [request] = await tx
    .insert(approvalRequest)
    .values({ kind, requiredApprovals: 1, requestedBy: actor.userId, reason: why })
    .returning({ id: approvalRequest.id });
  return request!.id;
}
/** If nobody holds the main role, whoever stands in is told. */
export async function tellApprovers(tx: Transaction, actor: Actor, about: About, request: string) {
  let people = await holdersOf(tx, approvers[0]);
  if (!people.length) people = await holdersOf(tx, approvers[1]);
  await tell(tx, actor, 'eligibility.approval_waiting', people, about, request);
}
async function tell(
  tx: Transaction,
  actor: Actor,
  kind: MessageKindName,
  people: string[],
  about: About,
  key: string,
) {
  for (const to of new Set(people))
    if (to !== actor.userId) await queueMessage(tx, { kind, to, about, key });
}

const decision = z.object({
  request: z.uuid(),
  decision: z.enum(['approved', 'returned']),
  reason,
  away: optional(reason),
});
/** Checked before the transaction. */
export function readDecision(actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:approve');
  requireEligibility();
  const data = parse(decision, input);
  if (!recentlyConfirmed(actor)) throw new EventError('confirmation_needed');
  return data;
}

/** Locks first and reads afterwards: one statement for both would miss an answer that came while it waited. */
async function lockRequest(tx: Transaction, id: string) {
  await tx
    .select({ id: approvalRequest.id })
    .from(approvalRequest)
    .where(eq(approvalRequest.id, id))
    .for('update');
  const [request] = await tx
    .select({ by: approvalRequest.requestedBy, state: requestState(sql`${id}`) })
    .from(approvalRequest)
    .where(eq(approvalRequest.id, id));
  return request;
}

/** Records one decision. The caller has locked what it is about, and says who had a hand in it. */
export async function recordDecision(
  tx: Transaction,
  actor: Actor,
  data: ReturnType<typeof readDecision>,
  about: About,
  involved: ReadonlySet<string>,
) {
  const request = await lockRequest(tx, data.request);
  if (request?.state !== 'waiting') throw new EventError('not_open');
  if (request.by === actor.userId || involved.has(actor.userId))
    throw new EventError('own_request');
  const held = await getActiveRoles(tx, actor.userId);
  const role = approvers.find((one) => held.includes(one));
  if (!role) throw new EventError('not_allowed');
  const standIn = role !== approvers[0];
  if (standIn && !data.away) throw new EventError('reason_away');
  const words = standIn
    ? `${data.reason} (Standing in for the Membership Director: ${data.away})`
    : data.reason;
  await tx.insert(approvalDecision).values({
    requestId: data.request,
    decidedBy: actor.userId,
    actingRole: role,
    decision: data.decision,
    reason: words,
  });
  await tell(tx, actor, 'eligibility.approval_decided', [request.by], about, data.request);
  if (standIn)
    await tell(
      tx,
      actor,
      'eligibility.stand_in',
      await holdersOf(tx, approvers[0]),
      about,
      data.request,
    );
  return { words, metadata: { request: data.request, role, standIn } };
}

/** Takes back a request that nobody has decided. */
export async function withdrawRequest(tx: Transaction, requestId: string) {
  if ((await lockRequest(tx, requestId))?.state !== 'waiting') throw new EventError('not_open');
  await tx
    .update(approvalRequest)
    .set({ withdrawnAt: new Date() })
    .where(eq(approvalRequest.id, requestId));
}

export async function requestDetails(db: Executor, id: string) {
  const [row] = await db
    .select({
      id: approvalRequest.id,
      byId: approvalRequest.requestedBy,
      by: user.name,
      askedAt: approvalRequest.createdAt,
      reason: approvalRequest.reason,
      state: requestState(approvalRequest.id),
      answer: sql<
        string | null
      >`(select d.reason from approval_decision d where d.request_id = "approval_request"."id")`,
    })
    .from(approvalRequest)
    .innerJoin(user, eq(user.id, approvalRequest.requestedBy))
    .where(eq(approvalRequest.id, id));
  return row!;
}
