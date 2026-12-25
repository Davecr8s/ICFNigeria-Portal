import { and, desc, eq, inArray, isNotNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  adjustment,
  allocation,
  invoice,
  invoiceBalance,
  member,
  membershipActivation,
  membershipRenewal,
  membershipReview,
  payment,
  paymentBalance,
  providerEvent,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import {
  approvalState,
  checkFile,
  decideRequest,
  openRequest,
  refuseOwn,
  requestFacts,
  withdrawRequest,
} from './approvals';
import { FinanceError } from './errors';
import { parseAmount } from './money';
import { audit, authorise, correctionsOpen, parse, reason, today, violated } from './shared';

export const correctionKinds = ['refund', 'chargeback', 'reversal'] as const;
export type CorrectionKind = (typeof correctionKinds)[number];
type Row = typeof adjustment.$inferSelect;

const prefix: Record<CorrectionKind, string> = {
  refund: 'REF',
  chargeback: 'CHB',
  reversal: 'REV',
};
const day = z.iso.date();
/** The number that the provider or the bank gave to it. */
export const outsideReference = z
  .string()
  .trim()
  .regex(/^[\w./:-]{3,100}$/);
const optional = z.preprocess((value) => value || undefined, z.uuid().optional());

const input = z.object({
  payment: z.uuid(),
  kind: z.enum(correctionKinds),
  amount: z.string().trim().max(30).default(''),
  reason,
  evidence: reason,
  file: optional,
  reference: z.string().trim().default(''),
  happenedOn: z.string().trim().default(''),
});

const assertOpen = () => {
  if (!correctionsOpen()) throw new FinanceError('corrections_closed');
};

/**
 * Everything that this money touches, locked in the order used everywhere: member, invoice, payment. The member
 * comes first, because activation and renewal start there.
 */
async function lockMoney(tx: Transaction, paymentId: string) {
  const bills = await tx
    .select({ id: invoice.id, memberId: invoice.memberId })
    .from(invoice)
    .where(
      sql`${invoice.id} = (select a.invoice_id from payment p join payment_attempt a on a.id = p.attempt_id
        where p.id = ${paymentId}) or ${invoice.id} in (select l.invoice_id from allocation l where l.payment_id = ${paymentId})`,
    )
    .orderBy(invoice.id);
  const memberIds = [...new Set(bills.map((bill) => bill.memberId))].sort();
  if (memberIds.length)
    await tx
      .select({ id: member.id })
      .from(member)
      .where(inArray(member.id, memberIds))
      .orderBy(member.id)
      .for('update');
  if (bills.length)
    await tx
      .select({ id: invoice.id })
      .from(invoice)
      .where(
        inArray(
          invoice.id,
          bills.map((bill) => bill.id),
        ),
      )
      .orderBy(invoice.id)
      .for('update');
  // The app may never change a payment, so it cannot lock the row itself. This lock has the same effect.
  await tx.execute(sql`select pg_advisory_xact_lock(72419009, hashtext(${paymentId}))`);
  const [paid] = await tx.select().from(payment).where(eq(payment.id, paymentId));
  if (!paid) throw new FinanceError('not_found');
  return { paid, memberIds };
}

const balanceOf = async (db: Executor, paymentId: string) =>
  (await db.select().from(paymentBalance).where(eq(paymentBalance.paymentId, paymentId)))[0]!;

/** The shares of invoices that still count: positive, and not undone by a later row. */
const liveShares = (db: Executor, paymentId: string) =>
  db
    .select()
    .from(allocation)
    .where(
      and(
        eq(allocation.paymentId, paymentId),
        sql`${allocation.amountMinor} > 0`,
        sql`not exists (select 1 from allocation back where back.reversal_of_id = "allocation"."id")`,
      ),
    );

/** A correction that still waits for a decision, or for the money to go back. */
const isOpen = sql`${adjustment.postedAt} is null and ${adjustment.cancelledAt} is null
  and ${approvalState(adjustment.approvalRequestId)} in ('waiting', 'approved')`;

function pastDay(value: string, notBefore: Date) {
  const on = day.safeParse(value);
  const first = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(notBefore);
  if (!on.success || on.data > today() || on.data < first) throw new FinanceError('invalid_day');
  return on.data;
}

/**
 * Finance asks for a refund, or reports that the bank took money back, or that money was put on the wrong invoice.
 * Nothing changes until someone else approves. DRAFT until D07.
 */
export async function requestCorrection(db: Database, actor: Actor, raw: unknown): Promise<string> {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(input, raw);
  try {
    return await db.transaction(async (tx) => {
      const { paid, memberIds } = await lockMoney(tx, data.payment);
      await refuseOwn(tx, actor, memberIds);
      if (await tx.$count(adjustment, and(eq(adjustment.paymentId, paid.id), isOpen)))
        throw new FinanceError('correction_open');
      const balance = await balanceOf(tx, paid.id);
      const shares = await liveShares(tx, paid.id);
      const amountMinor =
        data.kind === 'reversal' ? balance.allocatedMinor : parseAmount(data.amount);
      if (amountMinor === null) throw new FinanceError('invalid_amount');
      if (amountMinor <= 0n) throw new FinanceError('not_open');
      if (amountMinor > balance.allocatedMinor + balance.creditMinor)
        throw new FinanceError('too_much');
      // A part of a transfer for several people cannot go back: which invoice it leaves was never agreed.
      if (data.kind !== 'reversal' && amountMinor > balance.creditMinor && shares.length > 1)
        throw new FinanceError('several_invoices');
      const happened =
        data.kind === 'chargeback'
          ? {
              externalReference: parse(outsideReference, data.reference),
              executedOn: pastDay(data.happenedOn, paid.paidAt),
              executedNote: data.evidence,
            }
          : {};
      const evidenceFileId = await checkFile(tx, actor, data.file);
      const requestId = await openRequest(tx, actor, 'adjustment', data.reason, [
        'payment',
        paid.id,
      ]);
      const { rows } = await tx.execute<{ n: string }>(
        sql`select nextval('correction_number')::text as n`,
      );
      const reference = `${prefix[data.kind]}-${rows[0]!.n.padStart(6, '0')}`;
      await tx.insert(adjustment).values({
        reference,
        kind: data.kind,
        paymentId: paid.id,
        amountMinor,
        currency: paid.currency,
        reason: data.reason,
        evidence: data.evidence,
        evidenceFileId,
        approvalRequestId: requestId,
        ...happened,
      });
      await audit(tx, actor.userId, ['payment', paid.id], 'correction.requested', {
        reason: data.reason,
        metadata: { correction: reference, kind: data.kind },
      });
      return reference;
    });
  } catch (error) {
    if (violated(error) === 'adjustment_external_reference_unique')
      throw new FinanceError('reference_used');
    throw error;
  }
}

/** Locks the money, then reads the correction again. */
async function lockCorrection(tx: Transaction, id: string) {
  const [found] = await tx
    .select({ paymentId: adjustment.paymentId })
    .from(adjustment)
    .where(and(eq(adjustment.id, id), ne(adjustment.kind, 'exemption')));
  if (!found?.paymentId) throw new FinanceError('not_found');
  const { paid, memberIds } = await lockMoney(tx, found.paymentId);
  const [row] = await tx.select().from(adjustment).where(eq(adjustment.id, id)).for('update');
  if (row!.postedAt || row!.cancelledAt) throw new FinanceError('not_open');
  return { row: row!, paid, memberIds };
}
const stateOf = async (tx: Transaction, row: Row) =>
  (
    await tx
      .select({ state: approvalState(adjustment.approvalRequestId) })
      .from(adjustment)
      .where(eq(adjustment.id, row.id))
  )[0]!.state;

export async function withdrawCorrection(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  const data = parse(z.object({ correction: z.uuid() }), raw);
  await db.transaction(async (tx) => {
    const { row, paid } = await lockCorrection(tx, data.correction);
    await withdrawRequest(tx, actor, row.approvalRequestId);
    await audit(tx, actor.userId, ['payment', paid.id], 'correction.withdrawn', {
      metadata: { correction: row.reference },
    });
  });
}

/**
 * Writes an approved correction. The original payment, its share of the invoice and its receipt stay as they are:
 * new rows undo the share and put back what is left of it. Money that was on no invoice goes first.
 */
async function post(
  tx: Transaction,
  actor: Actor,
  row: Row,
  paid: typeof payment.$inferSelect,
  happened: Partial<
    Pick<Row, 'externalReference' | 'executedOn' | 'executedNote' | 'executedFileId'>
  > = {},
) {
  const before = await balanceOf(tx, paid.id);
  const shares = await liveShares(tx, paid.id);
  await tx
    .update(adjustment)
    .set({ postedAt: new Date(), postedBy: actor.userId, ...happened })
    .where(eq(adjustment.id, row.id));
  const reversal = row.kind === 'reversal';
  const needed = reversal ? before.allocatedMinor : row.amountMinor - before.creditMinor;
  const undone = needed > 0n ? shares : [];
  if (!reversal && undone.length > 1) throw new FinanceError('several_invoices');
  for (const share of undone) {
    const same = {
      paymentId: paid.id,
      invoiceId: share.invoiceId,
      currency: share.currency,
      createdBy: actor.userId,
    };
    await tx.insert(allocation).values({
      ...same,
      amountMinor: -share.amountMinor,
      reversalOfId: share.id,
      adjustmentId: row.id,
    });
    const left = reversal ? 0n : share.amountMinor - needed;
    if (left > 0n) await tx.insert(allocation).values({ ...same, amountMinor: left });
    await openReview(tx, share.invoiceId, row.id);
  }
  await audit(tx, actor.userId, ['payment', paid.id], 'correction.posted', {
    metadata: { correction: row.reference, kind: row.kind },
  });
  // The provider may have told us before Finance did. Those notices are now dealt with.
  if (!reversal && paid.attemptId)
    await resolveNotices(tx, paid.attemptId, 'correction', actor.userId);
  const people = await tx
    .selectDistinct({ userId: member.userId })
    .from(member)
    .innerJoin(invoice, eq(invoice.memberId, member.id))
    .where(
      sql`${invoice.id} = (select a.invoice_id from payment_attempt a where a.id = ${paid.attemptId})
        or ${invoice.id} in (select l.invoice_id from allocation l where l.payment_id = ${paid.id})`,
    );
  for (const { userId } of people)
    if (userId)
      await queueMessage(tx, {
        kind: 'account.updated',
        to: userId,
        about: ['payment', paid.id],
        key: row.id,
      });
}

/** Held notices that the approved result answers. The database checks that there is one. */
export async function resolveNotices(
  tx: Transaction,
  attemptId: string,
  hold: 'correction' | 'mismatched',
  actorId: string | null,
) {
  const rows = await tx
    .update(providerEvent)
    .set({ outcome: 'resolved', processedAt: new Date() })
    .where(
      and(
        eq(providerEvent.attemptId, attemptId),
        eq(providerEvent.outcome, 'held'),
        eq(providerEvent.holdReason, hold),
      ),
    )
    .returning({ id: providerEvent.id });
  for (const { id } of rows)
    await audit(tx, actorId, ['payment_notice', id], 'payment_notice.resolved', {
      metadata: { attempt: attemptId },
    });
}

/** Dues that made or renewed a membership are open again. Access stays, and Membership must look (D07). */
async function openReview(tx: Transaction, invoiceId: string, adjustmentId: string) {
  const [open] = await tx
    .select({ memberId: invoiceBalance.memberId })
    .from(invoiceBalance)
    .where(and(eq(invoiceBalance.invoiceId, invoiceId), sql`${invoiceBalance.balanceMinor} > 0`));
  const used =
    open &&
    (await tx.$count(membershipActivation, eq(membershipActivation.invoiceId, invoiceId))) +
      (await tx.$count(membershipRenewal, eq(membershipRenewal.invoiceId, invoiceId)));
  if (!used) return;
  const [review] = await tx
    .insert(membershipReview)
    .values({ memberId: open.memberId, invoiceId, adjustmentId })
    .onConflictDoNothing()
    .returning({ id: membershipReview.id });
  if (!review) return;
  await audit(tx, null, ['member', open.memberId], 'membership_review.opened', {
    metadata: { review: review.id, invoice: invoiceId },
  });
  for (const to of await holdersOf(tx, 'membership_director'))
    await queueMessage(tx, {
      kind: 'membership.review_waiting',
      to,
      about: ['member', open.memberId],
      key: review.id,
    });
}

/** Called after anything that settles an invoice: a review of the same dues is then over. */
export async function closeSettledReview(tx: Transaction, invoiceId: string) {
  const [closed] = await tx
    .update(membershipReview)
    .set({ closedAt: new Date(), outcome: 'settled' })
    .where(
      and(
        eq(membershipReview.invoiceId, invoiceId),
        sql`${membershipReview.closedAt} is null`,
        sql`(select b.balance_minor from invoice_balance b where b.invoice_id = ${invoiceId}) <= 0`,
      ),
    )
    .returning({ id: membershipReview.id, memberId: membershipReview.memberId });
  if (closed)
    await audit(tx, null, ['member', closed.memberId], 'membership_review.closed', {
      metadata: { review: closed.id, outcome: 'settled' },
    });
}

export const decisionInput = { decision: z.enum(['approved', 'returned']), reason };

/**
 * Someone other than the person who asked decides. A chargeback or a reversal counts at once. A refund does not: the
 * money still has to leave, outside the portal.
 */
export async function decideCorrection(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:approve');
  assertOpen();
  const data = parse(z.object({ correction: z.uuid(), ...decisionInput }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const { row, paid, memberIds } = await lockCorrection(tx, data.correction);
    await refuseOwn(tx, actor, memberIds);
    await decideRequest(tx, actor, row.approvalRequestId, data, ['payment', paid.id]);
    await audit(tx, actor.userId, ['payment', paid.id], `correction.${data.decision}`, {
      reason: data.reason,
      metadata: { correction: row.reference },
    });
    if (data.decision === 'approved' && row.kind !== 'refund') await post(tx, actor, row, paid);
  });
}

/**
 * Finance records that an approved refund left, with the provider's reference. The portal never sends money: it has no
 * way to ask a provider for a refund.
 */
export async function recordRefund(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(
    z.object({
      correction: z.uuid(),
      reference: outsideReference,
      happenedOn: z.string(),
      evidence: reason,
      file: optional,
    }),
    raw,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  try {
    await db.transaction(async (tx) => {
      const { row, paid, memberIds } = await lockCorrection(tx, data.correction);
      await refuseOwn(tx, actor, memberIds);
      if (row.kind !== 'refund' || (await stateOf(tx, row)) !== 'approved')
        throw new FinanceError('not_open');
      await post(tx, actor, row, paid, {
        externalReference: data.reference,
        executedOn: pastDay(data.happenedOn, paid.paidAt),
        executedNote: data.evidence,
        executedFileId: await checkFile(tx, actor, data.file),
      });
    });
  } catch (error) {
    if (violated(error) === 'adjustment_external_reference_unique')
      throw new FinanceError('reference_used');
    throw error;
  }
}

/** An approved refund that was never sent, and will not be. It stays on record. */
export async function cancelRefund(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  const data = parse(z.object({ correction: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const { row, paid, memberIds } = await lockCorrection(tx, data.correction);
    await refuseOwn(tx, actor, memberIds);
    if ((await stateOf(tx, row)) !== 'approved') throw new FinanceError('not_open');
    await tx
      .update(adjustment)
      .set({ cancelledAt: new Date(), cancelledBy: actor.userId, cancelReason: data.reason })
      .where(eq(adjustment.id, row.id));
    await audit(tx, actor.userId, ['payment', paid.id], 'correction.cancelled', {
      reason: data.reason,
      metadata: { correction: row.reference },
    });
  });
}

export type CorrectionState =
  'waiting' | 'approved' | 'posted' | 'refused' | 'withdrawn' | 'cancelled';
const state = sql<CorrectionState>`case when ${adjustment.postedAt} is not null then 'posted'
  when ${adjustment.cancelledAt} is not null then 'cancelled'
  else ${approvalState(adjustment.approvalRequestId)} end`;

const fileFacts = (column: SQL) => sql<{
  id: string;
  name: string;
  ready: boolean;
} | null>`(select json_build_object('id', f.id, 'name', f.original_name,
    'ready', f.scan_status = 'clean' and f.removed_at is null) from stored_file f where f.id = ${column})`;

const correctionRows = (db: Executor, wanted?: SQL) =>
  db
    .select({
      id: adjustment.id,
      reference: adjustment.reference,
      kind: sql<CorrectionKind>`${adjustment.kind}`,
      state,
      amountMinor: adjustment.amountMinor,
      currency: adjustment.currency,
      reason: adjustment.reason,
      evidence: adjustment.evidence,
      file: fileFacts(sql`${adjustment.evidenceFileId}`),
      outsideReference: adjustment.externalReference,
      executedOn: adjustment.executedOn,
      executedNote: adjustment.executedNote,
      executedFile: fileFacts(sql`${adjustment.executedFileId}`),
      createdAt: adjustment.createdAt,
      postedAt: adjustment.postedAt,
      cancelReason: adjustment.cancelReason,
      ...requestFacts(db, adjustment.approvalRequestId),
      paymentId: payment.id,
      payment: payment.reference,
      paymentMinor: payment.amountMinor,
      allocatedMinor: paymentBalance.allocatedMinor,
      creditMinor: paymentBalance.creditMinor,
      memberId: paymentBalance.memberId,
      memberUserId: member.userId,
      beneficiary: member.fullName,
      invoice: sql<string | null>`(select i.reference from invoice i
        where i.id = (select a.invoice_id from payment_attempt a where a.id = ${payment.attemptId})
          or i.id in (select l.invoice_id from allocation l where l.payment_id = ${payment.id}) order by 1 limit 1)`,
    })
    .from(adjustment)
    .innerJoin(payment, eq(payment.id, adjustment.paymentId))
    .innerJoin(paymentBalance, eq(paymentBalance.paymentId, payment.id))
    .leftJoin(member, eq(member.id, paymentBalance.memberId))
    .where(and(isNotNull(adjustment.paymentId), wanted));

const view = <T extends { memberUserId: string | null; askedById: string }>(
  actor: Actor,
  { memberUserId, askedById, ...row }: T,
) => ({
  ...row,
  isRequester: askedById === actor.userId,
  isOwn: memberUserId === actor.userId,
});

export const correctionFilters = [
  'Waiting for approval',
  'Refund to make',
  'Recorded',
  'Refused or stopped',
] as const;
const filters: Record<string, SQL> = {
  'Waiting for approval': sql`${state} = 'waiting'`,
  'Refund to make': sql`${state} = 'approved'`,
  Recorded: sql`${state} = 'posted'`,
  'Refused or stopped': sql`${state} in ('refused', 'withdrawn', 'cancelled')`,
};
export const correctionPageSize = 25;

/** Every refund, chargeback and reversal, newest first. */
export async function listCorrections(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'ledger:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    filters[status],
    q
      ? or(
          ...[
            adjustment.reference,
            adjustment.externalReference,
            payment.reference,
            member.fullName,
          ].map((column) => sql`${column} ilike ${like}`),
        )
      : undefined,
  );
  const [counted] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(adjustment)
    .innerJoin(payment, eq(payment.id, adjustment.paymentId))
    .innerJoin(paymentBalance, eq(paymentBalance.paymentId, payment.id))
    .leftJoin(member, eq(member.id, paymentBalance.memberId))
    .where(wanted);
  const rows = await correctionRows(db, wanted)
    .orderBy(desc(adjustment.createdAt), desc(adjustment.id))
    .limit(correctionPageSize)
    .offset((page - 1) * correctionPageSize);
  return { rows: rows.map((row) => view(actor, row)), total: counted!.n };
}
export type CorrectionView = Awaited<ReturnType<typeof listCorrections>>['rows'][number];

export async function getCorrection(
  db: Database,
  actor: Actor,
  reference: string,
): Promise<CorrectionView | null> {
  authorise(actor, 'ledger:view');
  const [row] = await correctionRows(db, eq(adjustment.reference, reference));
  return row ? view(actor, row) : null;
}

/** For the approver: what waits, the oldest first. */
export async function listWaitingCorrections(
  db: Database,
  actor: Actor,
): Promise<CorrectionView[]> {
  authorise(actor, 'correction:approve');
  const rows = await correctionRows(db, filters['Waiting for approval'])
    .orderBy(adjustment.createdAt)
    .limit(100);
  return rows.map((row) => view(actor, row));
}

/** Corrections of one payment, for its page. The caller has authorised. */
export const correctionsOn = async (db: Database, actor: Actor, paymentId: string) =>
  (await correctionRows(db, eq(adjustment.paymentId, paymentId)).orderBy(adjustment.createdAt)).map(
    (row) => view(actor, row),
  );

export async function countRefundsToMake(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'ledger:view');
  return db.$count(adjustment, and(eq(adjustment.kind, 'refund'), filters['Refund to make']));
}
