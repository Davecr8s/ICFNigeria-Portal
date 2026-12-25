import { and, asc, desc, eq, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor } from '@/platform/database/client';
import {
  allocation,
  adjustment,
  invoice,
  invoiceBalance,
  member,
  payment,
  paymentAttempt,
  paymentBalance,
  paymentSettlement,
  receipt,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { getStanding, memberOwner, standingNeeded } from '@/platform/permissions/standing';
import { correctionsOn, type CorrectionKind } from './corrections';
import { FinanceError } from './errors';
import { authorise } from './shared';

export type EntryKind =
  'invoice_issued' | 'invoice_voided' | 'payment' | 'receipt' | 'exemption' | CorrectionKind;
/** One line of a history. It holds no reason, note or staff name, because members read it. */
export type LedgerEntry = {
  at: Date;
  kind: EntryKind;
  reference: string;
  invoice: string | null;
  amountMinor: bigint;
  currency: string;
};

/** Payments of these people: started for one of their invoices, or applied to one. */
const paymentsOf = (memberIds: string[]) =>
  or(
    sql`exists (select 1 from payment_attempt a join invoice i on i.id = a.invoice_id
      where a.id = "payment"."attempt_id" and i.member_id in ${memberIds})`,
    sql`exists (select 1 from allocation l join invoice i on i.id = l.invoice_id
      where l.payment_id = "payment"."id" and i.member_id in ${memberIds})`,
  );

const paymentFacts = {
  id: payment.id,
  reference: payment.reference,
  channel: payment.channel,
  amountMinor: payment.amountMinor,
  currency: payment.currency,
  paidAt: payment.paidAt,
  recordedAt: payment.createdAt,
  allocatedMinor: paymentBalance.allocatedMinor,
  returnedMinor: paymentBalance.returnedMinor,
  creditMinor: paymentBalance.creditMinor,
  /** One transfer for several people: only its shares belong to this person. */
  shared: sql<boolean>`${paymentBalance.memberId} is null`,
};

/** Everything that happened, oldest first, built from rows that never change. The caller has authorised. */
async function historyOf(db: Executor, memberIds: string[]): Promise<LedgerEntry[]> {
  if (!memberIds.length) return [];
  const bills = await db
    .select()
    .from(invoice)
    .where(and(inArray(invoice.memberId, memberIds), ne(invoice.status, 'draft')));
  const payments = await db
    .select(paymentFacts)
    .from(payment)
    .innerJoin(paymentBalance, eq(paymentBalance.paymentId, payment.id))
    .where(paymentsOf(memberIds));
  const own = new Map(bills.map((bill) => [bill.id, bill.reference]));
  const shares = own.size
    ? await db
        .select({ row: allocation, receipt: receipt.reference })
        .from(allocation)
        .leftJoin(receipt, eq(receipt.allocationId, allocation.id))
        .where(inArray(allocation.invoiceId, [...own.keys()]))
    : [];
  const entries: LedgerEntry[] = [];
  for (const bill of bills) {
    const line = {
      reference: bill.reference,
      invoice: bill.reference,
      amountMinor: bill.totalMinor,
      currency: bill.currency,
    };
    if (bill.issuedAt) entries.push({ ...line, at: bill.issuedAt, kind: 'invoice_issued' });
    if (bill.voidedAt) entries.push({ ...line, at: bill.voidedAt, kind: 'invoice_voided' });
  }
  for (const paid of payments) {
    const its = shares.filter(({ row }) => row.paymentId === paid.id);
    const bills = new Set(its.map(({ row }) => row.invoiceId));
    entries.push({
      at: paid.recordedAt,
      kind: 'payment',
      reference: paid.reference,
      invoice: bills.size === 1 ? own.get(its[0]!.row.invoiceId)! : null,
      amountMinor: paid.shared
        ? its.reduce((sum, { row }) => (row.amountMinor > 0n ? sum + row.amountMinor : sum), 0n)
        : paid.amountMinor,
      currency: paid.currency,
    });
  }
  for (const { row, receipt: number } of shares)
    if (number)
      entries.push({
        at: row.createdAt,
        kind: 'receipt',
        reference: number,
        invoice: own.get(row.invoiceId)!,
        amountMinor: row.amountMinor,
        currency: row.currency,
      });
  const wanted = [
    payments.length &&
      inArray(
        adjustment.paymentId,
        payments.filter((one) => !one.shared).map((one) => one.id),
      ),
    own.size && inArray(adjustment.invoiceId, [...own.keys()]),
  ].filter((one): one is SQL => Boolean(one));
  const changes = wanted.length
    ? await db
        .select()
        .from(adjustment)
        .where(and(sql`${adjustment.postedAt} is not null`, or(...wanted)))
    : [];
  for (const change of changes)
    entries.push({
      at: change.postedAt!,
      kind: change.kind,
      reference: change.reference,
      invoice:
        (change.invoiceId && own.get(change.invoiceId)) ??
        own.get(shares.find(({ row }) => row.adjustmentId === change.id)?.row.invoiceId ?? '') ??
        null,
      amountMinor: change.amountMinor,
      currency: change.currency,
    });
  const order: EntryKind[] = ['invoice_issued', 'payment', 'receipt'];
  const place = (kind: EntryKind) => (order.indexOf(kind) + 1 || 9) as number;
  return entries.sort(
    (a, b) =>
      a.at.getTime() - b.at.getTime() ||
      place(a.kind) - place(b.kind) ||
      a.reference.localeCompare(b.reference),
  );
}

/** Sums over exact minor units, one currency at a time. */
const total = (rows: readonly bigint[]) => rows.reduce((sum, one) => sum + one, 0n);

/** The person's own history. Null when their status does not open it. */
export async function getOwnHistory(db: Database, actor: Actor) {
  if (decide(actor, 'own_ledger:view') !== 'allowed') throw new FinanceError('not_allowed');
  const standing = await getStanding(db, actor.userId);
  if (standing !== 'none' && !standingNeeded['own_ledger:view']!.includes(standing)) return null;
  const rows = await db
    .select({ id: member.id })
    .from(member)
    .where(sql`${memberOwner} = ${actor.userId}`);
  const ids = rows.map((row) => row.id);
  const entries = await historyOf(db, ids);
  const credits = ids.length
    ? await db
        .select({ creditMinor: paymentBalance.creditMinor, currency: paymentBalance.currency })
        .from(paymentBalance)
        .where(and(inArray(paymentBalance.memberId, ids), sql`${paymentBalance.creditMinor} > 0`))
    : [];
  return {
    entries: entries.reverse(),
    creditMinor: total(credits.map((row) => row.creditMinor)),
    currency: credits[0]?.currency ?? 'NGN',
  };
}

export const accountFilters = ['Owes money', 'Credit not applied', 'Settled'] as const;
// Read once for everyone. Asking for each member's sum in turn takes seconds with thousands of members.
const owing = sql`(select b.member_id from invoice_balance b where b.balance_minor > 0 and b.member_id is not null)`;
const inCredit = sql`(select b.member_id from payment_balance b where b.credit_minor > 0 and b.member_id is not null)`;
const filters: Record<string, SQL> = {
  'Owes money': sql`"member"."id" in ${owing}`,
  'Credit not applied': sql`"member"."id" in ${inCredit}`,
  Settled: sql`"member"."id" not in ${owing} and "member"."id" not in ${inCredit}`,
};
export const accountPageSize = 25;

/** Everyone who was ever invoiced or has a record from before the portal, with what they owe and the credit they have. */
export async function listAccounts(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'ledger:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    sql`("member"."id" in (select i.member_id from invoice i where i.status <> 'draft' and i.member_id is not null)
      or "member"."id" in (select e.member_id from earlier_payment e)
      or "member"."id" in (select o.member_id from opening_balance o))`,
    filters[status],
    q
      ? or(sql`${member.fullName} ilike ${like}`, sql`${member.chapterId} ilike ${like}`)
      : undefined,
  );
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
    })
    .from(member)
    .where(wanted)
    .orderBy(asc(member.fullName), asc(member.id))
    .limit(accountPageSize)
    .offset((page - 1) * accountPageSize);
  // The sums of one page, read together: one member at a time takes a third of a second.
  const ids = rows.map((row) => row.id);
  const owed = await db
    .select({
      id: invoiceBalance.memberId,
      sum: sql<string>`sum(greatest(${invoiceBalance.balanceMinor}, 0))`,
    })
    .from(invoiceBalance)
    .where(inArray(invoiceBalance.memberId, ids))
    .groupBy(invoiceBalance.memberId);
  const credit = await db
    .select({ id: paymentBalance.memberId, sum: sql<string>`sum(${paymentBalance.creditMinor})` })
    .from(paymentBalance)
    .where(inArray(paymentBalance.memberId, ids))
    .groupBy(paymentBalance.memberId);
  const of = (sums: typeof owed | typeof credit, id: string) =>
    BigInt(sums.find((one) => one.id === id)?.sum ?? 0);
  return {
    rows: rows.map((row) => ({
      ...row,
      owedMinor: of(owed, row.id),
      creditMinor: of(credit, row.id),
    })),
    total: await db.$count(member, wanted),
  };
}

/** One person's account for Finance: invoices, payments, what became of each, and totals that add up. */
export async function getAccount(db: Database, actor: Actor, id: string) {
  authorise(actor, 'ledger:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [person] = await db
    .select({ id: member.id, name: member.fullName, chapterId: member.chapterId })
    .from(member)
    .where(eq(member.id, id));
  if (!person) return null;
  const invoices = await db
    .select({
      reference: invoice.reference,
      status: invoice.status,
      period: invoice.periodLabel,
      currency: invoice.currency,
      totalMinor: invoice.totalMinor,
      allocatedMinor: invoiceBalance.allocatedMinor,
      exemptedMinor: invoiceBalance.exemptedMinor,
      balanceMinor: invoiceBalance.balanceMinor,
      billing: invoiceBalance.billingStatus,
    })
    .from(invoice)
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(and(eq(invoice.memberId, id), ne(invoice.status, 'draft')))
    .orderBy(desc(invoice.issuedAt), desc(invoice.reference));
  const payments = await db
    .select(paymentFacts)
    .from(payment)
    .innerJoin(paymentBalance, eq(paymentBalance.paymentId, payment.id))
    .where(paymentsOf([id]))
    .orderBy(desc(payment.createdAt), desc(payment.reference));
  const sums = [...new Set([...invoices, ...payments].map((row) => row.currency))].map(
    (currency) => {
      const bills = invoices.filter((row) => row.currency === currency && row.status === 'issued');
      const own = payments.filter((row) => row.currency === currency && !row.shared);
      return {
        currency,
        invoicedMinor: total(bills.map((row) => row.totalMinor)),
        settledMinor: total(bills.map((row) => row.allocatedMinor ?? 0n)),
        exemptedMinor: total(bills.map((row) => row.exemptedMinor ?? 0n)),
        balanceMinor: total(bills.map((row) => row.balanceMinor ?? 0n)),
        receivedMinor: total(own.map((row) => row.amountMinor)),
        appliedMinor: total(own.map((row) => row.allocatedMinor)),
        creditMinor: total(own.map((row) => row.creditMinor)),
        returnedMinor: total(own.map((row) => row.returnedMinor)),
      };
    },
  );
  return { ...person, invoices, payments, sums, entries: (await historyOf(db, [id])).reverse() };
}
export type AccountView = NonNullable<Awaited<ReturnType<typeof getAccount>>>;

/** One recorded payment: the original, every share, and every correction linked to it. */
export async function getRecordedPayment(db: Database, actor: Actor, reference: string) {
  authorise(actor, 'ledger:view');
  const [row] = await db
    .select({
      ...paymentFacts,
      provider: payment.provider,
      payer: sql<
        string | null
      >`coalesce(${paymentAttempt.payerName}, (select y.name from payer y where y.id = ${payment.payerId}))`,
      purpose: paymentAttempt.purpose,
      memberId: paymentBalance.memberId,
      memberUserId: member.userId,
      beneficiary: member.fullName,
      isOnline: sql<boolean>`${payment.attemptId} is not null`,
      transferId: payment.bankEntryId,
      /** Whether the bank shows this money, which is not the same as a confirmed payment. */
      bank: paymentSettlement.state,
      payoutId: paymentSettlement.settlementId,
      recordedBy: sql<
        string | null
      >`(select u.name from "user" u where u.id = ${payment.recordedBy})`,
    })
    .from(payment)
    .innerJoin(paymentBalance, eq(paymentBalance.paymentId, payment.id))
    .innerJoin(paymentSettlement, eq(paymentSettlement.paymentId, payment.id))
    .leftJoin(paymentAttempt, eq(paymentAttempt.id, payment.attemptId))
    .leftJoin(member, eq(member.id, paymentBalance.memberId))
    .where(eq(payment.reference, reference));
  if (!row) return null;
  const { memberUserId, ...rest } = row;
  const shares = await db
    .select({
      id: allocation.id,
      invoice: invoice.reference,
      amountMinor: allocation.amountMinor,
      currency: allocation.currency,
      createdAt: allocation.createdAt,
      receipt: receipt.reference,
      correction: adjustment.reference,
    })
    .from(allocation)
    .innerJoin(invoice, eq(invoice.id, allocation.invoiceId))
    .leftJoin(receipt, eq(receipt.allocationId, allocation.id))
    .leftJoin(adjustment, eq(adjustment.id, allocation.adjustmentId))
    .where(eq(allocation.paymentId, row.id))
    .orderBy(asc(allocation.createdAt), asc(allocation.amountMinor));
  return {
    ...rest,
    isOwn: memberUserId === actor.userId,
    shares,
    corrections: await correctionsOn(db, actor, row.id),
  };
}
export type RecordedPayment = NonNullable<Awaited<ReturnType<typeof getRecordedPayment>>>;
