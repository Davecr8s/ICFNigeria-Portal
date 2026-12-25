import { and, eq, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Executor, Transaction } from '@/platform/database/client';
import {
  adjustment,
  approvalDecision,
  approvalRequest,
  differenceExplanation,
  exceptionClosure,
  member,
  storedFile,
  transferEvidence,
  type approvalKinds,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import type { MessageKindName } from '@/platform/messages/kinds';
import type { Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { FinanceError } from './errors';

/** DRAFT until D07 names the approver. The database makes sure that it is another person. */
const approver = 'president' as const;

export type ApprovalState = 'waiting' | 'approved' | 'refused' | 'withdrawn';

/** Where a request stands. Give the column with its table name in raw SQL. */
export const approvalState = (requestId: AnyPgColumn | SQL) => sql<ApprovalState>`(
  select case when r.withdrawn_at is not null then 'withdrawn'
    when exists (select 1 from approval_decision d where d.request_id = r.id and d.decision = 'returned') then 'refused'
    when (select count(*) from approval_decision d where d.request_id = r.id) >= r.required_approvals then 'approved'
    else 'waiting' end
  from approval_request r where r.id = ${requestId})`;

export async function openRequest(
  tx: Transaction,
  actor: Actor,
  kind: (typeof approvalKinds)[number],
  reason: string,
  about: readonly [type: string, id: string],
  /** One approval of each. */
  approvers: readonly Role[] = [approver],
  message: MessageKindName = 'finance.approval_waiting',
): Promise<string> {
  const [request] = await tx
    .insert(approvalRequest)
    .values({ kind, requiredApprovals: approvers.length, requestedBy: actor.userId, reason })
    .returning({ id: approvalRequest.id });
  const people = new Set<string>();
  for (const role of approvers) for (const person of await holdersOf(tx, role)) people.add(person);
  people.delete(actor.userId);
  for (const person of people)
    await queueMessage(tx, { kind: message, to: person, about, key: request!.id });
  return request!.id;
}

/** Locks the request, so that a decision and a withdrawal cannot cross. Only an open one can go on. */
async function lockOpen(tx: Transaction, id: string) {
  const [request] = await tx
    .select()
    .from(approvalRequest)
    .where(eq(approvalRequest.id, id))
    .for('update');
  const { rows } = await tx.execute<{ state: ApprovalState }>(
    sql`select ${approvalState(sql`${id}::uuid`)} as state`,
  );
  if (rows[0]!.state !== 'waiting') throw new FinanceError('not_open');
  return request!;
}

export async function withdrawRequest(tx: Transaction, actor: Actor, id: string) {
  const request = await lockOpen(tx, id);
  if (request.requestedBy !== actor.userId) throw new FinanceError('not_allowed');
  await tx
    .update(approvalRequest)
    .set({ withdrawnAt: new Date() })
    .where(eq(approvalRequest.id, id));
}

export async function decideRequest(
  tx: Transaction,
  actor: Actor,
  id: string,
  { decision, reason }: { decision: 'approved' | 'returned'; reason: string },
  about: readonly [type: string, id: string],
  as: Role = approver,
  message: MessageKindName = 'finance.approval_decided',
) {
  const request = await lockOpen(tx, id);
  if (!(await getActiveRoles(tx, actor.userId)).includes(as)) throw new FinanceError('not_allowed');
  if (request.requestedBy === actor.userId) throw new FinanceError('own_request');
  await tx.insert(approvalDecision).values({
    requestId: id,
    decidedBy: actor.userId,
    actingRole: as,
    decision,
    reason,
  });
  await queueMessage(tx, {
    kind: message,
    to: request.requestedBy,
    about,
    // Two people may decide on one request, and each decision is news.
    key: `${id}:${as}`,
  });
}

/** Nobody prepares or decides what concerns their own membership. The database refuses it too. */
export async function refuseOwn(tx: Transaction, actor: Actor, memberIds: readonly string[]) {
  for (const id of memberIds) {
    const [row] = await tx.select({ user: member.userId }).from(member).where(eq(member.id, id));
    if (row?.user === actor.userId) throw new FinanceError('own_record');
  }
}

/** A finance file this person added and has not used for anything else. */
export async function checkFile(tx: Transaction, actor: Actor, id: string | undefined) {
  if (!id) return null;
  const [file] = await tx
    .select({ id: storedFile.id })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, id),
        eq(storedFile.kind, 'finance_evidence'),
        eq(storedFile.uploadedBy, actor.userId),
        ne(storedFile.scanStatus, 'rejected'),
        isNull(storedFile.removedAt),
      ),
    )
    .for('update');
  const used =
    (await tx.$count(
      adjustment,
      sql`${adjustment.evidenceFileId} = ${id} or ${adjustment.executedFileId} = ${id}`,
    )) +
    (await tx.$count(exceptionClosure, eq(exceptionClosure.evidenceFileId, id))) +
    (await tx.$count(differenceExplanation, eq(differenceExplanation.evidenceFileId, id))) +
    (await tx.$count(transferEvidence, eq(transferEvidence.fileId, id)));
  if (!file || used) throw new FinanceError('invalid_file');
  return file.id;
}

export const requestFacts = (db: Executor, requestId: AnyPgColumn) => ({
  askedBy: sql<string>`(select u.name from approval_request r join "user" u on u.id = r.requested_by
    where r.id = ${requestId})`,
  askedById: sql<string>`(select r.requested_by from approval_request r where r.id = ${requestId})`,
  decidedBy: sql<
    string | null
  >`(select u.name from approval_decision d join "user" u on u.id = d.decided_by
    where d.request_id = ${requestId} order by d.decided_at desc limit 1)`,
  decisionReason: sql<string | null>`(select d.reason from approval_decision d
    where d.request_id = ${requestId} order by d.decided_at desc limit 1)`,
});
