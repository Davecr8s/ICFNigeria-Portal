import { and, asc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  instalment,
  instalmentPlan,
  invoice,
  invoiceBalance,
  member,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import {
  approvalState,
  decideRequest,
  openRequest,
  refuseOwn,
  requestFacts,
  withdrawRequest,
} from './approvals';
import { decisionInput } from './corrections';
import { FinanceError } from './errors';
import { parseAmount } from './money';
import {
  audit,
  authorise,
  correctionsOpen,
  hasPaymentOnItsWay,
  parse,
  reason,
  today,
} from './shared';

export const mostParts = 12;
type Part = { position: number; amountMinor: bigint; dueOn: string };
/** Empty while an arrangement is not in force, or no longer fits what is owed. */
type PartView = Part & { leftMinor: bigint | null };

/**
 * Which part comes next, from the balance alone. Whatever was paid since fills the parts in order, so a refund opens
 * a part again. Null: everything is paid, or more is owed than was arranged, and the arrangement no longer fits.
 */
export function partsLeft(
  parts: readonly Part[],
  totalMinor: bigint,
  balanceMinor: bigint,
): { parts: PartView[]; next: Part | null } {
  let paid = totalMinor - balanceMinor;
  if (paid < 0n) return { parts: parts.map((part) => ({ ...part, leftMinor: null })), next: null };
  const shown = parts.map((part) => {
    const used = paid < part.amountMinor ? paid : part.amountMinor;
    paid -= used;
    return { ...part, leftMinor: part.amountMinor - used };
  });
  const next = shown.find((part) => part.leftMinor > 0n);
  return { parts: shown, next: next ? { ...next, amountMinor: next.leftMinor } : null };
}

const planRows = (db: Executor, wanted: ReturnType<typeof and>) =>
  db
    .select({
      id: instalmentPlan.id,
      invoiceId: instalmentPlan.invoiceId,
      totalMinor: instalmentPlan.totalMinor,
      currency: instalmentPlan.currency,
      reason: instalmentPlan.reason,
      createdAt: instalmentPlan.createdAt,
      approvedAt: instalmentPlan.approvedAt,
      endedAt: instalmentPlan.endedAt,
      endReason: instalmentPlan.endReason,
      asked: approvalState(instalmentPlan.approvalRequestId),
      ...requestFacts(db, instalmentPlan.approvalRequestId),
      invoice: invoice.reference,
      dueOn: invoice.dueOn,
      balanceMinor: invoiceBalance.balanceMinor,
      beneficiary: sql<string>`coalesce(${invoice.beneficiaryName}, ${member.fullName})`,
      memberUserId: member.userId,
    })
    .from(instalmentPlan)
    .innerJoin(invoice, eq(invoice.id, instalmentPlan.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(wanted)
    .orderBy(asc(instalmentPlan.createdAt));

async function withParts(db: Executor, actor: Actor | null, wanted: ReturnType<typeof and>) {
  const plans = await planRows(db, wanted);
  const parts = plans.length
    ? await db
        .select()
        .from(instalment)
        .where(
          inArray(
            instalment.planId,
            plans.map((plan) => plan.id),
          ),
        )
        .orderBy(asc(instalment.position))
    : [];
  return plans.map(({ asked, askedById, memberUserId, ...plan }) => {
    const own = parts.filter((part) => part.planId === plan.id);
    const state = plan.endedAt ? ('ended' as const) : asked;
    const left =
      state === 'approved'
        ? partsLeft(own, plan.totalMinor, plan.balanceMinor ?? 0n)
        : { parts: own.map<PartView>((part) => ({ ...part, leftMinor: null })), next: null };
    return {
      ...plan,
      ...left,
      state,
      isRequester: askedById === actor?.userId,
      isOwn: memberUserId === actor?.userId,
    };
  });
}
export type PlanView = Awaited<ReturnType<typeof withParts>>[number];

/** The arrangement in force on each of these invoices. The caller has authorised. */
export async function plansInForce(db: Executor, invoiceIds: string[]): Promise<PlanView[]> {
  if (!invoiceIds.length || !correctionsOpen()) return [];
  return withParts(
    db,
    null,
    and(
      inArray(instalmentPlan.invoiceId, invoiceIds),
      isNotNull(instalmentPlan.approvedAt),
      isNull(instalmentPlan.endedAt),
    ),
  );
}

async function lockInvoice(tx: Transaction, id: string) {
  const [bill] = await tx.select().from(invoice).where(eq(invoice.id, id)).for('update');
  if (!bill || bill.status === 'draft') throw new FinanceError('not_found');
  const [balance] = await tx.select().from(invoiceBalance).where(eq(invoiceBalance.invoiceId, id));
  return { bill, balanceMinor: balance?.balanceMinor ?? 0n };
}
const assertOpen = () => {
  if (!correctionsOpen()) throw new FinanceError('corrections_closed');
};

const planInput = z.object({
  invoice: z.uuid(),
  reason,
  parts: z
    .array(z.object({ amount: z.string(), dueOn: z.iso.date() }))
    .min(2)
    .max(mostParts),
});

/** Finance proposes parts that add up to the whole balance. Nothing changes until someone else approves. */
export async function requestPlan(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(planInput, raw);
  await db.transaction(async (tx) => {
    const { bill, balanceMinor } = await lockInvoice(tx, data.invoice);
    await refuseOwn(tx, actor, [bill.memberId]);
    if (bill.status !== 'issued' || balanceMinor <= 0n) throw new FinanceError('not_open');
    if (await hasPaymentOnItsWay(tx, bill.id)) throw new FinanceError('payment_waiting');
    const others = await withParts(tx, actor, eq(instalmentPlan.invoiceId, bill.id));
    if (others.some((plan) => plan.state === 'waiting' || plan.state === 'approved'))
      throw new FinanceError('not_open');
    const parts = data.parts.map((part, index) => {
      const amountMinor = parseAmount(part.amount);
      if (amountMinor === null || amountMinor <= 0n) throw new FinanceError('invalid_amount');
      return { position: index + 1, amountMinor, dueOn: part.dueOn };
    });
    if (
      parts.reduce((sum, part) => sum + part.amountMinor, 0n) !== balanceMinor ||
      parts.some((part, index) => part.dueOn <= (parts[index - 1]?.dueOn ?? '')) ||
      parts[0]!.dueOn < today()
    )
      throw new FinanceError('invalid_parts');
    const requestId = await openRequest(tx, actor, 'instalment_plan', data.reason, [
      'invoice',
      bill.id,
    ]);
    const [plan] = await tx
      .insert(instalmentPlan)
      .values({
        invoiceId: bill.id,
        totalMinor: balanceMinor,
        currency: bill.currency,
        reason: data.reason,
        approvalRequestId: requestId,
      })
      .returning({ id: instalmentPlan.id });
    await tx.insert(instalment).values(parts.map((part) => ({ ...part, planId: plan!.id })));
    await audit(tx, actor.userId, ['invoice', bill.id], 'instalments.requested', {
      reason: data.reason,
      metadata: { parts: parts.length },
    });
  });
}

async function lockPlan(tx: Transaction, id: string) {
  const [found] = await tx.select().from(instalmentPlan).where(eq(instalmentPlan.id, id));
  if (!found) throw new FinanceError('not_found');
  const locked = await lockInvoice(tx, found.invoiceId);
  const [plan] = await tx.select().from(instalmentPlan).where(eq(instalmentPlan.id, id));
  return { ...locked, plan: plan! };
}

export async function withdrawPlan(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  const data = parse(z.object({ plan: z.uuid() }), raw);
  await db.transaction(async (tx) => {
    const { plan, bill } = await lockPlan(tx, data.plan);
    await withdrawRequest(tx, actor, plan.approvalRequestId);
    await audit(tx, actor.userId, ['invoice', bill.id], 'instalments.withdrawn');
  });
}

export async function decidePlan(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:approve');
  assertOpen();
  const data = parse(z.object({ plan: z.uuid(), ...decisionInput }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const { plan, bill, balanceMinor } = await lockPlan(tx, data.plan);
    await refuseOwn(tx, actor, [bill.memberId]);
    await decideRequest(tx, actor, plan.approvalRequestId, data, ['invoice', bill.id]);
    if (data.decision === 'approved') {
      if (balanceMinor !== plan.totalMinor) throw new FinanceError('changed');
      if (await hasPaymentOnItsWay(tx, bill.id)) throw new FinanceError('payment_waiting');
      await tx
        .update(instalmentPlan)
        .set({ approvedAt: new Date() })
        .where(eq(instalmentPlan.id, plan.id));
      const [person] = await tx
        .select({ userId: member.userId })
        .from(member)
        .where(eq(member.id, bill.memberId));
      if (person?.userId)
        await queueMessage(tx, {
          kind: 'account.updated',
          to: person.userId,
          about: ['invoice', bill.id],
          key: plan.id,
        });
    }
    await audit(tx, actor.userId, ['invoice', bill.id], `instalments.${data.decision}`, {
      reason: data.reason,
    });
  });
}

/** Finance ends an arrangement, for example because it was not kept. Then the whole balance is due as before. */
export async function endPlan(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  const data = parse(z.object({ plan: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const { plan, bill } = await lockPlan(tx, data.plan);
    await refuseOwn(tx, actor, [bill.memberId]);
    if (!plan.approvedAt || plan.endedAt) throw new FinanceError('not_open');
    await tx
      .update(instalmentPlan)
      .set({ endedAt: new Date(), endedBy: actor.userId, endReason: data.reason })
      .where(eq(instalmentPlan.id, plan.id));
    await audit(tx, actor.userId, ['invoice', bill.id], 'instalments.ended', {
      reason: data.reason,
    });
  });
}

/** For Finance: every arrangement asked for on one invoice. */
export async function listPlans(db: Database, actor: Actor, invoiceId: string) {
  authorise(actor, 'ledger:view');
  return withParts(db, actor, eq(instalmentPlan.invoiceId, invoiceId));
}
/** For the approver. */
export async function listWaitingPlans(db: Database, actor: Actor) {
  authorise(actor, 'correction:approve');
  return withParts(
    db,
    actor,
    and(sql`${approvalState(instalmentPlan.approvalRequestId)} = 'waiting'`),
  );
}
