import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import {
  adjustment,
  allocation,
  invoice,
  member,
  payment,
  paymentAttempt,
  paymentMatch,
  receipt,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { decideOwnInStanding, getStanding, memberOwner } from '@/platform/permissions/standing';
import type { CorrectionKind } from './corrections';
import { FinanceError } from './errors';
import { audit } from './shared';

/** Who paid, as it was written down at the time. Without a payer the person paid for themselves. */
export const payerName = sql<string>`coalesce(${paymentAttempt.payerName}, ${paymentMatch.payerName},
  (select y.name from payer y where y.id = ${payment.payerId}), ${invoice.payerName}, ${invoice.beneficiaryName}, ${member.fullName})`;
export const beneficiaryName = sql<string>`coalesce(${invoice.beneficiaryName}, ${member.fullName})`;
/** What the invoice was for, in the words of the invoice. */
export const purposeOf = sql<string>`(select string_agg(l.description, '; ' order by l.position)
  from invoice_line l where l.invoice_id = ${invoice.id}) || coalesce(', ' || ${invoice.periodLabel}, '')`;

/**
 * One receipt. It exists only because confirmed money was put on an invoice. Only the beneficiary and the Finance
 * Director can open it, and each opening is recorded. Null for a receipt that is missing or belongs to someone else.
 */
export async function getReceipt(db: Database, actor: Actor, reference: string) {
  const [row] = await db
    .select({
      id: receipt.id,
      reference: receipt.reference,
      issuedAt: receipt.issuedAt,
      balanceMinor: receipt.balanceMinor,
      allocationId: allocation.id,
      amountMinor: allocation.amountMinor,
      currency: allocation.currency,
      payment: payment.reference,
      channel: payment.channel,
      paidAt: payment.paidAt,
      payer: payerName,
      beneficiary: beneficiaryName,
      chapterId: invoice.beneficiaryChapterId,
      purpose: purposeOf,
      invoice: invoice.reference,
      invoiceId: invoice.id,
      invoiceMinor: invoice.totalMinor,
      paymentId: payment.id,
      ownerId: memberOwner,
    })
    .from(receipt)
    .innerJoin(allocation, eq(allocation.id, receipt.allocationId))
    .innerJoin(payment, eq(payment.id, allocation.paymentId))
    .innerJoin(invoice, eq(invoice.id, allocation.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(paymentAttempt, eq(paymentAttempt.id, payment.attemptId))
    .leftJoin(paymentMatch, eq(paymentMatch.id, payment.matchId))
    .where(eq(receipt.reference, reference));
  if (!row) return null;
  const isOwn =
    (await decideOwnInStanding(db, actor, 'own_receipt:view', row.ownerId)) === 'allowed';
  if (!isOwn && decide(actor, 'receipt_file:view') !== 'allowed') return null;

  // The receipt never changes. What happened to its money afterwards is shown beside it.
  const later = await db
    .select({
      reference: adjustment.reference,
      kind: sql<CorrectionKind>`${adjustment.kind}`,
      postedAt: sql<string>`${adjustment.postedAt}`,
    })
    .from(allocation)
    .innerJoin(adjustment, eq(adjustment.id, allocation.adjustmentId))
    .where(and(eq(allocation.paymentId, row.paymentId), eq(allocation.invoiceId, row.invoiceId)))
    .orderBy(asc(adjustment.postedAt));
  const [now] = await db
    .select({ minor: sql<string>`coalesce(sum(${allocation.amountMinor}), 0)` })
    .from(allocation)
    .where(and(eq(allocation.paymentId, row.paymentId), eq(allocation.invoiceId, row.invoiceId)));
  await audit(db, actor.userId, ['receipt', row.id], 'receipt.opened', {
    metadata: { as: isOwn ? 'beneficiary' : 'staff' },
  });
  const { ownerId, paymentId, invoiceId, allocationId, ...facts } = row;
  void [ownerId, paymentId, invoiceId, allocationId];
  return {
    ...facts,
    isOwn,
    corrections: later.map((one) => ({ ...one, postedAt: new Date(one.postedAt) })),
    /** What of this money still counts for the invoice. */
    remainsMinor: BigInt(now!.minor),
  };
}
export type ReceiptView = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;

/** The person's own receipts, also after their membership ended. */
export async function listOwnReceipts(db: Database, actor: Actor) {
  if (decide(actor, 'own_receipt:view') !== 'allowed') throw new FinanceError('not_allowed');
  if ((await getStanding(db, actor.userId)) === 'none') return [];
  const own = await db
    .select({ id: member.id })
    .from(member)
    .where(sql`${memberOwner} = ${actor.userId}`);
  if (!own.length) return [];
  return db
    .select({
      reference: receipt.reference,
      amountMinor: allocation.amountMinor,
      currency: allocation.currency,
      paidAt: payment.paidAt,
      invoice: invoice.reference,
      purpose: purposeOf,
      corrected: sql<boolean>`exists (select 1 from allocation back where back.reversal_of_id = ${allocation.id})`,
    })
    .from(receipt)
    .innerJoin(allocation, eq(allocation.id, receipt.allocationId))
    .innerJoin(payment, eq(payment.id, allocation.paymentId))
    .innerJoin(invoice, eq(invoice.id, allocation.invoiceId))
    .where(
      inArray(
        invoice.memberId,
        own.map((row) => row.id),
      ),
    )
    .orderBy(desc(payment.paidAt), desc(receipt.reference));
}
