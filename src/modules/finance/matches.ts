import { and, asc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  bankEntry,
  instalmentPlan,
  invoice,
  invoiceBalance,
  member,
  payment,
  paymentMatch,
  paymentMatchEvidence,
  paymentMatchLine,
  storedFile,
  transferEvidence,
} from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import {
  approvalState,
  decideRequest,
  openRequest,
  refuseOwn,
  requestFacts,
  withdrawRequest,
} from './approvals';
import { assigneeOf, lockEntry } from './bank-lines';
import { closeSettledReview, decisionInput } from './corrections';
import { FinanceError } from './errors';
import { payerFor } from './invoices';
import { formatMoney, parseAmount } from './money';
import { applyShare } from './posting';
import {
  audit,
  authorise,
  correctionsOpen,
  hasPaymentOnItsWay,
  parse,
  reason,
  transfersOpen,
} from './shared';

/** DRAFT until D08. The database knows the same two, and that they are two people. */
const approvers = ['finance_director', 'president'] as const satisfies readonly Role[];
/** One payer, and at most this many invoices. */
export const mostShares = 20;

const mustBeOpen = () => {
  if (!transfersOpen()) throw new FinanceError('transfers_closed');
};
const purposeOf = sql<string>`coalesce((select string_agg(l.description, ', ' order by l.position)
  from invoice_line l where l.invoice_id = "invoice"."id"), '') || coalesce(' (' || "invoice"."period_label" || ')', '')`;

const openInvoice = {
  reference: invoice.reference,
  beneficiary: member.fullName,
  chapterId: member.chapterId,
  payer: invoice.payerName,
  purpose: purposeOf,
  balanceMinor: invoiceBalance.balanceMinor,
  currency: invoice.currency,
  /** A part can be paid. */
  inParts: sql<boolean>`exists (select 1 from instalment_plan p where p.invoice_id = "invoice"."id"
    and p.approved_at is not null and p.ended_at is null)`,
};
const openInvoices = (db: Executor, actor: Actor, wanted: SQL | undefined) =>
  db
    .select(openInvoice)
    .from(invoice)
    .innerJoin(member, eq(member.id, invoice.memberId))
    .innerJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(
      and(
        eq(invoice.status, 'issued'),
        sql`${invoiceBalance.balanceMinor} > 0`,
        sql`${member.userId} is distinct from ${actor.userId}`,
        wanted,
      ),
    )
    .orderBy(asc(member.fullName), asc(invoice.reference))
    .limit(mostShares);

/** Invoices that still owe something, for the person who prepares a match. A person chooses. Nothing is suggested by name. */
export async function findOpenInvoices(db: Database, actor: Actor, q: string) {
  authorise(actor, 'transfer:propose');
  const text = q.trim().slice(0, 100);
  if (text.length < 2) return [];
  const like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  return openInvoices(
    db,
    actor,
    or(
      sql`${invoice.reference} ilike ${like}`,
      sql`${member.fullName} ilike ${like}`,
      sql`${member.chapterId} ilike ${like}`,
      sql`${invoice.payerName} ilike ${like}`,
    ),
  );
}
export async function openInvoicesFor(db: Database, actor: Actor, references: readonly string[]) {
  authorise(actor, 'transfer:propose');
  const wanted = references.slice(0, mostShares);
  return wanted.length ? openInvoices(db, actor, inArray(invoice.reference, [...wanted])) : [];
}
export type OpenInvoice = Awaited<ReturnType<typeof findOpenInvoices>>[number];

type Share = { invoiceId: string; reference: string; amountMinor: bigint };
/** Ends a proposal for good. A payment on its way only makes it wait. */
type ShareProblem = 'invoice_not_open' | 'share_too_much' | 'part_not_agreed' | 'payment_waiting';

/** Whether every invoice still needs its share today. The invoices are locked, so the answer holds. */
async function findShareProblem(
  tx: Transaction,
  shares: readonly Share[],
): Promise<{ code: ShareProblem; about: string } | null> {
  for (const share of shares) {
    const about = share.reference;
    const [balance] = await tx
      .select({ owed: invoiceBalance.balanceMinor })
      .from(invoiceBalance)
      .where(eq(invoiceBalance.invoiceId, share.invoiceId));
    if (!balance) return { code: 'invoice_not_open', about };
    if (await hasPaymentOnItsWay(tx, share.invoiceId)) return { code: 'payment_waiting', about };
    if (share.amountMinor > balance.owed) return { code: 'share_too_much', about };
    const inParts = await tx.$count(
      instalmentPlan,
      and(
        eq(instalmentPlan.invoiceId, share.invoiceId),
        sql`${instalmentPlan.approvedAt} is not null and ${instalmentPlan.endedAt} is null`,
      ),
    );
    if (share.amountMinor < balance.owed && !inParts) return { code: 'part_not_agreed', about };
  }
  return null;
}

/** Members, then invoices, in the order used everywhere. The bank line is locked before. */
async function lockInvoices(tx: Transaction, ids: readonly string[]) {
  if (!ids.length) return [];
  const bills = await tx
    .select({ id: invoice.id, memberId: invoice.memberId })
    .from(invoice)
    .where(inArray(invoice.id, [...ids]));
  const memberIds = [...new Set(bills.map((bill) => bill.memberId))].sort();
  await tx
    .select({ id: member.id })
    .from(member)
    .where(inArray(member.id, memberIds))
    .orderBy(member.id)
    .for('update');
  await tx
    .select({ id: invoice.id })
    .from(invoice)
    .where(inArray(invoice.id, [...ids]))
    .orderBy(invoice.id)
    .for('update');
  return memberIds;
}

const proposal = z.object({
  transfer: z.uuid(),
  /** How many versions the person has seen. */
  version: z.coerce.number().int().min(0).max(10_000),
  payerKind: z.enum(['person', 'organisation']),
  payerName: z.string().trim().min(2).max(120),
  shares: z
    .array(
      z.object({ invoice: z.string().trim().min(3).max(40), amount: z.string().trim().max(30) }),
    )
    .max(mostShares),
  credit: z.string().trim().max(30).default(''),
  evidence: z.array(z.uuid()).max(20),
  explanation: reason,
  reason,
  duplicateNote: z.union([z.literal(''), reason]).default(''),
});

/**
 * Finance proposes whose money a transfer is, with evidence. Shares and credit must equal the transfer to the kobo.
 * Nothing is recorded: two other people must approve this exact version.
 */
export async function proposeMatch(db: Database, actor: Actor, raw: unknown): Promise<number> {
  authorise(actor, 'transfer:propose');
  mustBeOpen();
  const data = parse(proposal, raw);
  if (!data.shares.length) throw new FinanceError('no_lines');
  if (!data.evidence.length) throw new FinanceError('evidence_needed');
  const credit = data.credit ? parseAmount(data.credit) : 0n;
  const amounts = data.shares.map((share) => parseAmount(share.amount));
  if (credit === null || amounts.includes(null)) throw new FinanceError('invalid_amount');
  if (new Set(data.shares.map((share) => share.invoice)).size !== data.shares.length)
    throw new FinanceError('invalid_input');
  // Extra money kept as credit is a rule of its own (D07).
  if (credit > 0n && !correctionsOpen()) throw new FinanceError('corrections_closed');
  return db.transaction(async (tx) => {
    const entry = await lockEntry(tx, data.transfer);
    if (entry.state === 'register') throw new FinanceError('in_register');
    if (entry.state !== 'unallocated' && entry.state !== 'returned')
      throw new FinanceError('not_open');
    const { rows } = await tx.execute<{ online: string | null; alike: boolean; versions: number }>(
      sql`select bank_entry_online(${entry.id}) as online, bank_entry_lookalike(${entry.id}) as alike,
        (select count(*)::int from payment_match m where m.bank_entry_id = ${entry.id}) as versions`,
    );
    const { online, alike, versions } = rows[0]!;
    if (versions !== data.version) throw new FinanceError('changed');
    const assignee = await assigneeOf(tx, entry.id);
    if (assignee && assignee !== actor.userId) throw new FinanceError('assigned_elsewhere');
    if (online) throw new FinanceError('online_payment', online);
    if (alike && !data.duplicateNote) throw new FinanceError('lookalike');

    const bills = await tx
      .select({ id: invoice.id, reference: invoice.reference, currency: invoice.currency })
      .from(invoice)
      .where(
        inArray(
          invoice.reference,
          data.shares.map((share) => share.invoice),
        ),
      );
    const shares = data.shares.map((share, index): Share => {
      const bill = bills.find((one) => one.reference === share.invoice);
      if (!bill || bill.currency !== entry.currency)
        throw new FinanceError('invoice_not_open', share.invoice);
      return { invoiceId: bill.id, reference: bill.reference, amountMinor: amounts[index]! };
    });
    const memberIds = await lockInvoices(
      tx,
      shares.map((share) => share.invoiceId),
    );
    await refuseOwn(tx, actor, memberIds);
    const gap = entry.amountMinor - shares.reduce((sum, one) => sum + one.amountMinor, credit);
    if (gap !== 0n)
      throw new FinanceError(
        'unbalanced',
        gap > 0n
          ? `${formatMoney(gap, entry.currency)} is still without a place`
          : `${formatMoney(-gap, entry.currency)} too much`,
      );
    const problem = await findShareProblem(tx, shares);
    if (problem) throw new FinanceError(problem.code, problem.about);

    const wanted = [...new Set(data.evidence)];
    const found = await tx.$count(
      transferEvidence,
      and(
        inArray(transferEvidence.id, wanted),
        sql`not exists (select 1 from transfer_evidence n where n.replaces_id = "transfer_evidence"."id")`,
      ),
    );
    if (found !== wanted.length) throw new FinanceError('evidence_changed');
    const about = ['bank_transfer', entry.id] as const;
    const requestId = await openRequest(
      tx,
      actor,
      'payment_match',
      data.reason,
      about,
      approvers,
      'transfer.approval_waiting',
    );
    const [match] = await tx
      .insert(paymentMatch)
      .values({
        bankEntryId: entry.id,
        currency: entry.currency,
        approvalRequestId: requestId,
        version: versions + 1,
        payerKind: data.payerKind,
        payerName: data.payerName,
        creditMinor: credit,
        duplicateNote: alike ? data.duplicateNote : null,
        evidence: data.explanation,
      })
      .returning({ id: paymentMatch.id });
    await tx.insert(paymentMatchLine).values(
      shares.map((share) => ({
        matchId: match!.id,
        invoiceId: share.invoiceId,
        amountMinor: share.amountMinor,
        currency: entry.currency,
      })),
    );
    await tx
      .insert(paymentMatchEvidence)
      .values(wanted.map((evidenceId) => ({ matchId: match!.id, evidenceId })));
    await audit(tx, actor.userId, about, 'transfer.match_proposed', {
      reason: data.reason,
      metadata: { version: versions + 1, invoices: shares.length, credit: credit > 0n },
    });
    return versions + 1;
  });
}

async function lockMatch(tx: Transaction, id: string) {
  const [match] = await tx.select().from(paymentMatch).where(eq(paymentMatch.id, id));
  if (!match) throw new FinanceError('not_found');
  const entry = await lockEntry(tx, match.bankEntryId);
  const shares = await tx
    .select({
      invoiceId: paymentMatchLine.invoiceId,
      reference: invoice.reference,
      amountMinor: paymentMatchLine.amountMinor,
    })
    .from(paymentMatchLine)
    .innerJoin(invoice, eq(invoice.id, paymentMatchLine.invoiceId))
    .where(eq(paymentMatchLine.matchId, id))
    .orderBy(asc(paymentMatchLine.invoiceId));
  const memberIds = await lockInvoices(
    tx,
    shares.map((share) => share.invoiceId),
  );
  return { match, entry, shares, memberIds };
}

export async function withdrawMatch(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'transfer:propose');
  const data = parse(z.object({ match: z.uuid() }), raw);
  await db.transaction(async (tx) => {
    const { match, entry } = await lockMatch(tx, data.match);
    await withdrawRequest(tx, actor, match.approvalRequestId);
    await audit(tx, actor.userId, ['bank_transfer', entry.id], 'transfer.match_withdrawn', {
      metadata: { version: match.version },
    });
  });
}

/**
 * One of the two approvals, or a proposal sent back with a reason. The second approval records the payment in the same
 * step. When an invoice changed in the meantime, for example because it was paid online, nothing is recorded and the
 * proposal ends, so that Finance looks again.
 */
export async function decideMatch(
  db: Database,
  actor: Actor,
  raw: unknown,
): Promise<'returned' | 'waiting' | 'recorded'> {
  authorise(actor, 'transfer:approve');
  mustBeOpen();
  const data = parse(z.object({ match: z.uuid(), ...decisionInput }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  const result = await db.transaction(async (tx) => {
    const { match, entry, shares, memberIds } = await lockMatch(tx, data.match);
    await refuseOwn(tx, actor, memberIds);
    const about = ['bank_transfer', entry.id] as const;
    const earlier = await tx
      .select({ by: approvalDecision.decidedBy, role: approvalDecision.actingRole })
      .from(approvalDecision)
      .where(eq(approvalDecision.requestId, match.approvalRequestId));
    const [request] = await tx
      .select({
        id: approvalRequest.id,
        requestedBy: approvalRequest.requestedBy,
        state: approvalState(sql`${match.approvalRequestId}`),
      })
      .from(approvalRequest)
      .where(eq(approvalRequest.id, match.approvalRequestId));
    // This version, not only the transfer: a newer version may wait while this one was sent back.
    if (request!.state !== 'waiting') throw new FinanceError('not_open');
    const held = await getActiveRoles(tx, actor.userId);
    const free = approvers.filter((role) => !earlier.some((one) => one.role === role));
    const as = free.find((role) => held.includes(role));
    if (earlier.some((one) => one.by === actor.userId) || !as)
      throw new FinanceError(
        approvers.some((role) => held.includes(role)) ? 'already_decided' : 'not_allowed',
      );

    if (data.decision === 'approved') {
      const evidence = await tx
        .select({
          clean: sql<boolean>`${storedFile.scanStatus} = 'clean' and ${storedFile.removedAt} is null`,
          replaced: sql<boolean>`exists (select 1 from transfer_evidence n where n.replaces_id = "transfer_evidence"."id")`,
        })
        .from(paymentMatchEvidence)
        .innerJoin(transferEvidence, eq(transferEvidence.id, paymentMatchEvidence.evidenceId))
        .innerJoin(storedFile, eq(storedFile.id, transferEvidence.fileId))
        .where(eq(paymentMatchEvidence.matchId, match.id));
      if (evidence.some((one) => one.replaced)) throw new FinanceError('evidence_changed');
      if (evidence.some((one) => !one.clean)) throw new FinanceError('file_not_ready');
      const { rows } = await tx.execute<{ online: string | null }>(
        sql`select bank_entry_online(${entry.id}) as online`,
      );
      const problem = rows[0]!.online
        ? { code: 'online_payment' as const, about: rows[0]!.online }
        : entry.state === 'register'
          ? { code: 'in_register' as const, about: 'January register' }
          : await findShareProblem(tx, shares);
      if (problem?.code === 'payment_waiting')
        throw new FinanceError('payment_waiting', problem.about);
      if (problem) {
        await tx
          .update(approvalRequest)
          .set({ withdrawnAt: new Date() })
          .where(eq(approvalRequest.id, request!.id));
        await queueMessage(tx, {
          kind: 'transfer.decided',
          to: request!.requestedBy,
          about,
          key: `${request!.id}:ended`,
        });
        await audit(tx, null, about, 'transfer.match_out_of_date', {
          metadata: { version: match.version, why: problem.code, about: problem.about },
        });
        return { ended: problem.about };
      }
    }

    await decideRequest(tx, actor, request!.id, data, about, as, 'transfer.decided');
    await audit(tx, actor.userId, about, `transfer.match_${data.decision}`, {
      reason: data.reason,
      metadata: { version: match.version, as },
    });
    if (data.decision === 'returned') return { done: 'returned' as const };
    if (earlier.length + 1 < approvers.length) return { done: 'waiting' as const };
    await post(tx, actor, match, entry, shares);
    return { done: 'recorded' as const };
  });
  if (result.ended) throw new FinanceError('out_of_date', result.ended);
  return result.done!;
}

/** Payment, every share, receipt numbers, messages and the look at each membership, together or not at all. */
async function post(
  tx: Transaction,
  actor: Actor,
  match: typeof paymentMatch.$inferSelect,
  entry: Awaited<ReturnType<typeof lockEntry>>,
  shares: readonly Share[],
) {
  const { rows } = await tx.execute<{ n: string }>(
    sql`select nextval('transfer_number')::text as n`,
  );
  const [paid] = await tx
    .insert(payment)
    .values({
      reference: `TRF-${rows[0]!.n.padStart(6, '0')}`,
      channel: 'bank_transfer',
      provider: 'bank',
      externalReference: entry.externalKey,
      bankEntryId: entry.id,
      matchId: match.id,
      payerId: await payerFor(tx, {
        payerKind: match.payerKind!,
        payerName: match.payerName!,
        payerEmail: '',
      }),
      amountMinor: entry.amountMinor,
      currency: entry.currency,
      // The bank gives a day and no hour. Noon in Lagos is that day everywhere it is shown.
      paidAt: new Date(`${entry.bookedOn}T12:00:00+01:00`),
      verifiedAt: new Date(),
      recordedBy: actor.userId,
    })
    .returning({ id: payment.id, reference: payment.reference });
  for (const share of shares) {
    const proof = await applyShare(
      tx,
      paid!.id,
      share.invoiceId,
      share.amountMinor,
      entry.currency,
    );
    const [person] = await tx
      .select({ id: member.id, userId: member.userId })
      .from(member)
      .innerJoin(invoice, eq(invoice.memberId, member.id))
      .where(eq(invoice.id, share.invoiceId));
    if (person!.userId)
      await queueMessage(tx, {
        kind: 'payment.received',
        to: person!.userId,
        about: ['receipt', proof.id],
        key: proof.id,
      });
    await closeSettledReview(tx, share.invoiceId);
    await enqueue(tx, 'membership.update', { memberId: person!.id });
  }
  await audit(tx, actor.userId, ['payment', paid!.id], 'payment.posted', {
    metadata: {
      transfer: entry.id,
      version: match.version,
      invoices: shares.length,
      extra: match.creditMinor > 0n,
    },
  });
}

type File = { id: string; name: string; ready: boolean };
/** Versions with their shares, evidence and decisions. The caller has authorised. */
export async function matchesOf(db: Executor, actor: Actor, wanted: SQL | undefined) {
  const rows = await db
    .select({
      id: paymentMatch.id,
      transferId: paymentMatch.bankEntryId,
      requestId: paymentMatch.approvalRequestId,
      version: paymentMatch.version,
      payerKind: paymentMatch.payerKind,
      payerName: paymentMatch.payerName,
      creditMinor: paymentMatch.creditMinor,
      currency: paymentMatch.currency,
      duplicateNote: paymentMatch.duplicateNote,
      explanation: paymentMatch.evidence,
      createdAt: paymentMatch.createdAt,
      bookedOn: bankEntry.bookedOn,
      amountMinor: bankEntry.amountMinor,
      narration: bankEntry.narration,
      bankReference: bankEntry.bankReference,
      state: approvalState(paymentMatch.approvalRequestId),
      reason: sql<string>`(select r.reason from approval_request r where r.id = ${paymentMatch.approvalRequestId})`,
      askedBy: requestFacts(db, paymentMatch.approvalRequestId).askedBy,
      askedById: requestFacts(db, paymentMatch.approvalRequestId).askedById,
    })
    .from(paymentMatch)
    .innerJoin(bankEntry, eq(bankEntry.id, paymentMatch.bankEntryId))
    .where(wanted)
    .orderBy(asc(paymentMatch.createdAt), asc(paymentMatch.version))
    .limit(100);
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const lines = await db
    .select({
      matchId: paymentMatchLine.matchId,
      invoice: invoice.reference,
      beneficiary: member.fullName,
      ownerId: member.userId,
      purpose: purposeOf,
      amountMinor: paymentMatchLine.amountMinor,
      /** Today. Null once the invoice is cancelled. */
      balanceMinor: invoiceBalance.balanceMinor,
    })
    .from(paymentMatchLine)
    .innerJoin(invoice, eq(invoice.id, paymentMatchLine.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(inArray(paymentMatchLine.matchId, ids))
    .orderBy(asc(member.fullName), asc(invoice.reference));
  const evidence = await db
    .select({
      matchId: paymentMatchEvidence.matchId,
      reference: transferEvidence.reference,
      kind: transferEvidence.kind,
      payerName: transferEvidence.payerName,
      amountMinor: transferEvidence.amountMinor,
      currency: transferEvidence.currency,
      paidOn: transferEvidence.paidOn,
      bankReference: transferEvidence.bankReference,
      note: transferEvidence.note,
      addedBy: sql<string>`(select u.name from "user" u where u.id = ${transferEvidence.addedBy})`,
      replacedBy: sql<
        string | null
      >`(select n.reference from transfer_evidence n where n.replaces_id = "transfer_evidence"."id")`,
      /** The same document behind another transfer is worth a question. */
      elsewhere: sql<number>`(select count(distinct m.bank_entry_id)::int from payment_match_evidence e
        join payment_match m on m.id = e.match_id where e.evidence_id = "transfer_evidence"."id"
          and request_alive(m.approval_request_id)
          and m.bank_entry_id <> (select o.bank_entry_id from payment_match o where o.id = "payment_match_evidence"."match_id"))`,
      file: sql<File>`(select json_build_object('id', f.id, 'name', f.original_name,
        'ready', f.scan_status = 'clean' and f.removed_at is null) from stored_file f where f.id = ${transferEvidence.fileId})`,
    })
    .from(paymentMatchEvidence)
    .innerJoin(transferEvidence, eq(transferEvidence.id, paymentMatchEvidence.evidenceId))
    .where(inArray(paymentMatchEvidence.matchId, ids))
    .orderBy(asc(transferEvidence.reference));
  const decisions = await db
    .select({
      requestId: approvalDecision.requestId,
      byId: approvalDecision.decidedBy,
      by: sql<string>`(select u.name from "user" u where u.id = ${approvalDecision.decidedBy})`,
      as: approvalDecision.actingRole,
      decision: approvalDecision.decision,
      reason: approvalDecision.reason,
      at: approvalDecision.decidedAt,
    })
    .from(approvalDecision)
    .where(
      inArray(
        approvalDecision.requestId,
        rows.map((row) => row.requestId),
      ),
    )
    .orderBy(asc(approvalDecision.decidedAt));
  return rows.map(({ askedById, requestId, ...row }) => {
    const own = lines.filter((line) => line.matchId === row.id);
    const made = decisions.filter((one) => one.requestId === requestId);
    const mayDecide =
      row.state === 'waiting' &&
      askedById !== actor.userId &&
      !own.some((line) => line.ownerId === actor.userId) &&
      !made.some((one) => one.byId === actor.userId) &&
      approvers.some((role) => actor.roles.includes(role) && !made.some((one) => one.as === role));
    return {
      ...row,
      isRequester: askedById === actor.userId,
      mayDecide,
      lines: own.map(({ ownerId, ...line }) => ({
        ...line,
        isYou: ownerId === actor.userId,
      })),
      evidence: evidence.filter((one) => one.matchId === row.id),
      decisions: made.map(({ byId, ...one }) => ({
        ...one,
        isYou: byId === actor.userId,
      })),
    };
  });
}
export type MatchView = Awaited<ReturnType<typeof matchesOf>>[number];

const waiting = sql`${approvalState(paymentMatch.approvalRequestId)} = 'waiting'`;
/** What waits for either approver, the oldest first. The approver sees the proposal, not the statement. */
export async function listWaitingMatches(db: Database, actor: Actor) {
  authorise(actor, 'transfer:approve');
  return matchesOf(db, actor, waiting);
}
export async function countWaitingMatches(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'transfer:view');
  return db.$count(paymentMatch, waiting);
}
