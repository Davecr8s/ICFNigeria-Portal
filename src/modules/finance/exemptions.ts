import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  adjustment,
  approvalDecision,
  approvalRequest,
  invoice,
  invoiceBalance,
  invoiceLine,
  member,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { closeSettledReview } from './corrections';
import { FinanceError } from './errors';
import { audit, authorise, hasPaymentOnItsWay, parse, reason, renewalsOpen } from './shared';
import { mostShown } from '@/platform/limits';

const approver = 'president' as const;

const lockInvoice = async (tx: Transaction, id: string) => {
  const [row] = await tx.select().from(invoice).where(eq(invoice.id, id)).for('update');
  if (!row || row.status === 'draft') throw new FinanceError('not_found');
  if (row.status !== 'issued') throw new FinanceError('not_open');
  return row;
};
const balanceOf = async (db: Executor, id: string) => {
  const [row] = await db
    .select({ minor: invoiceBalance.balanceMinor })
    .from(invoiceBalance)
    .where(eq(invoiceBalance.invoiceId, id));
  return row?.minor ?? 0n;
};
const beneficiaryOf = async (db: Executor, memberId: string) => {
  const [row] = await db.select().from(member).where(eq(member.id, memberId));
  return row!;
};
const undecided = and(
  eq(adjustment.kind, 'exemption'),
  isNull(adjustment.postedAt),
  isNull(approvalRequest.withdrawnAt),
  sql`not exists (select 1 from approval_decision d where d.request_id = ${approvalRequest.id})`,
);
const waitingFor = async (db: Executor, invoiceId: string) =>
  (
    await db
      .select({ id: adjustment.id, requestedBy: approvalRequest.requestedBy })
      .from(adjustment)
      .innerJoin(approvalRequest, eq(approvalRequest.id, adjustment.approvalRequestId))
      .where(and(eq(adjustment.invoiceId, invoiceId), undecided))
  )[0] ?? null;

/**
 * Asks to excuse the whole balance of one renewal invoice. DRAFT until D07 says who may be excused, for how much
 * and who approves. A part of the balance cannot be excused.
 */
export async function requestExemption(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'exemption:request');
  if (!renewalsOpen()) throw new FinanceError('renewals_closed');
  const data = parse(z.object({ invoice: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const bill = await lockInvoice(tx, data.invoice);
    if ((await beneficiaryOf(tx, bill.memberId)).userId === actor.userId)
      throw new FinanceError('own_record');
    const renewal = await tx.$count(
      invoiceLine,
      and(eq(invoiceLine.invoiceId, bill.id), eq(invoiceLine.purpose, 'renewal')),
    );
    const amountMinor = await balanceOf(tx, bill.id);
    if (!renewal || amountMinor <= 0n || (await waitingFor(tx, bill.id)))
      throw new FinanceError('not_open');
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'adjustment',
        requiredApprovals: 1,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning({ id: approvalRequest.id });
    const { rows } = await tx.execute<{ n: string }>(
      sql`select nextval('exemption_number')::text as n`,
    );
    await tx.insert(adjustment).values({
      reference: `EXM-${rows[0]!.n.padStart(6, '0')}`,
      kind: 'exemption',
      invoiceId: bill.id,
      amountMinor,
      currency: bill.currency,
      reason: data.reason,
      approvalRequestId: request!.id,
    });
    await audit(tx, actor.userId, ['invoice', bill.id], 'exemption.requested', {
      reason: data.reason,
    });
    for (const person of await holdersOf(tx, approver))
      if (person !== actor.userId)
        await queueMessage(tx, {
          kind: 'renewal.approval_waiting',
          to: person,
          about: ['invoice', bill.id],
          key: request!.id,
        });
  });
}

const lockExemption = async (tx: Transaction, id: string) => {
  const [found] = await tx
    .select({ row: adjustment, requestedBy: approvalRequest.requestedBy })
    .from(adjustment)
    .innerJoin(approvalRequest, eq(approvalRequest.id, adjustment.approvalRequestId))
    .where(eq(adjustment.id, id));
  if (!found?.row.invoiceId) throw new FinanceError('not_found');
  // The invoice first, as everywhere else, so that a payment and a decision cannot cross.
  const bill = await lockInvoice(tx, found.row.invoiceId);
  if ((await waitingFor(tx, bill.id))?.id !== id) throw new FinanceError('not_open');
  return { ...found, bill };
};

export async function withdrawExemption(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'exemption:request');
  const data = parse(z.object({ exemption: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const { row, requestedBy, bill } = await lockExemption(tx, data.exemption);
    if (requestedBy !== actor.userId) throw new FinanceError('not_allowed');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, row.approvalRequestId));
    await audit(tx, actor.userId, ['invoice', bill.id], 'exemption.withdrawn');
  });
}

/**
 * Approves or refuses an exemption. Approval settles the invoice and cancels its reminders. Returns the member,
 * so that the caller can renew the membership at once instead of waiting for the worker.
 */
export async function decideExemption(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'exemption:approve');
  if (!renewalsOpen()) throw new FinanceError('renewals_closed');
  const data = parse(
    z.object({ exemption: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  return db.transaction(async (tx) => {
    const { row, requestedBy, bill } = await lockExemption(tx, data.exemption);
    if (!(await getActiveRoles(tx, actor.userId)).includes(approver))
      throw new FinanceError('not_allowed');
    if (requestedBy === actor.userId) throw new FinanceError('own_request');
    if ((await beneficiaryOf(tx, bill.memberId)).userId === actor.userId)
      throw new FinanceError('own_record');
    // Money arrived since it was asked for, so the amount is no longer what was asked.
    if (data.decision === 'approved' && (await balanceOf(tx, bill.id)) !== row.amountMinor)
      throw new FinanceError('changed');
    if (data.decision === 'approved' && (await hasPaymentOnItsWay(tx, bill.id)))
      throw new FinanceError('payment_waiting');
    await tx.insert(approvalDecision).values({
      requestId: row.approvalRequestId,
      decidedBy: actor.userId,
      actingRole: approver,
      decision: data.decision,
      reason: data.reason,
    });
    if (data.decision === 'approved') {
      await tx
        .update(adjustment)
        .set({ postedAt: new Date(), postedBy: actor.userId })
        .where(eq(adjustment.id, row.id));
      await closeSettledReview(tx, bill.id);
    }
    await audit(tx, actor.userId, ['invoice', bill.id], `exemption.${data.decision}`, {
      reason: data.reason,
      metadata: { exemption: row.reference },
    });
    await queueMessage(tx, {
      kind: 'renewal.approval_decided',
      to: requestedBy,
      about: ['invoice', bill.id],
      key: row.approvalRequestId,
    });
    return bill.memberId;
  });
}

const shown = {
  id: adjustment.id,
  reference: adjustment.reference,
  amountMinor: adjustment.amountMinor,
  currency: adjustment.currency,
  reason: adjustment.reason,
  postedAt: adjustment.postedAt,
  createdAt: adjustment.createdAt,
  invoice: invoice.reference,
  year: invoice.renewalYear,
  beneficiary: sql<string>`coalesce(${invoice.beneficiaryName}, ${member.fullName})`,
  requester: user.name,
  requestedBy: approvalRequest.requestedBy,
  beneficiaryUserId: member.userId,
};
const query = (db: Database) =>
  db
    .select(shown)
    .from(adjustment)
    .innerJoin(approvalRequest, eq(approvalRequest.id, adjustment.approvalRequestId))
    .innerJoin(user, eq(user.id, approvalRequest.requestedBy))
    .innerJoin(invoice, eq(invoice.id, adjustment.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId));

/** For the President: exemptions that wait, the oldest first. */
export async function listWaitingExemptions(db: Database, actor: Actor) {
  authorise(actor, 'exemption:approve');
  const rows = await query(db).where(undecided).orderBy(adjustment.createdAt).limit(mostShown);
  return rows.map(({ requestedBy, beneficiaryUserId, ...row }) => ({
    ...row,
    mayDecide: requestedBy !== actor.userId && beneficiaryUserId !== actor.userId,
  }));
}

/** For Finance: every exemption asked for on one invoice, with its outcome. */
export async function listExemptions(db: Database, actor: Actor, invoiceId: string) {
  authorise(actor, 'exemption:request');
  const rows = await query(db)
    .where(and(eq(adjustment.kind, 'exemption'), eq(adjustment.invoiceId, invoiceId)))
    .orderBy(desc(adjustment.createdAt));
  const open = await waitingFor(db, invoiceId);
  return rows.map(({ requestedBy, ...row }) => ({
    id: row.id,
    reference: row.reference,
    amountMinor: row.amountMinor,
    currency: row.currency,
    reason: row.reason,
    requester: row.requester,
    createdAt: row.createdAt,
    state: row.postedAt
      ? ('approved' as const)
      : open?.id === row.id
        ? ('waiting' as const)
        : ('closed' as const),
    isRequester: requestedBy === actor.userId,
  }));
}
