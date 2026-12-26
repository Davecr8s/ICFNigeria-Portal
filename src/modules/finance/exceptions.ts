import { and, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Transaction } from '@/platform/database/client';
import {
  exceptionClosure,
  invoice,
  paymentAttempt,
  providerEvent,
  type closureFindings,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import {
  approvalState,
  checkFile,
  decideRequest,
  openRequest,
  refuseOwn,
  withdrawRequest,
} from './approvals';
import { decisionInput, outsideReference, resolveNotices } from './corrections';
import { FinanceError } from './errors';
import { postPayment } from './posting';
import { audit, authorise, correctionsOpen, parse, reason } from './shared';
import { mostShown } from '@/platform/limits';

export type ClosureFinding = (typeof closureFindings)[number];
export type ExceptionReason =
  | 'mismatched'
  | 'over_balance'
  | 'not_issued'
  | 'unknown_reference'
  | 'not_confirmed'
  | 'correction'
  | 'credit';

export type ExceptionRow = {
  /** The payment attempt, the notice or the payment. */
  about: 'attempt' | 'notice' | 'payment';
  id: string;
  why: ExceptionReason;
  reference: string | null;
  beneficiary: string | null;
  invoice: string | null;
  /** What was asked for, or what the payment was. */
  expectedMinor: bigint | null;
  expectedCurrency: string | null;
  /** What the provider reported, or the credit that is left. */
  actualMinor: bigint | null;
  actualCurrency: string | null;
  since: Date;
  /** Somebody already asked for something, and it waits for a decision. */
  waiting: boolean;
  /** For a notice: a correction of the same payment was recorded, so the notice needs no second person. */
  answered: boolean;
  /** Who may not touch it. */
  ownerId: string | null;
};

const closureWaits = (column: 'attempt_id' | 'notice_id', id: string) => `exists (
  select 1 from exception_closure c where c.${column} = ${id} and c.closed_at is null
    and request_alive(c.approval_request_id))`;
const postedCorrection = `exists (select 1 from payment p join adjustment j on j.payment_id = p.id
  where p.attempt_id = n.attempt_id and j.kind in ('refund', 'chargeback') and j.posted_at is not null)`;

/** Everything that could not be recorded without a person, and money that settles nothing. One row for each question. */
const all = sql.raw(`(
  select 'attempt' as about, a.id, case when a.status = 'mismatched' then 'mismatched' else a.hold_reason end as why,
    a.provider_reference as reference, a.beneficiary_name as beneficiary, i.reference as invoice,
    a.amount_minor as expected_minor, a.currency as expected_currency,
    a.reported_minor as actual_minor, a.reported_currency as actual_currency,
    a.settled_at as since, ${closureWaits('attempt_id', 'a.id')} as waiting, false as answered, m.user_id as owner_id
  from payment_attempt a join invoice i on i.id = a.invoice_id join member m on m.id = i.member_id
  where (a.status = 'mismatched' and not exists (select 1 from exception_closure c where c.attempt_id = a.id and c.closed_at is not null))
    or (a.hold_reason is not null and not exists (select 1 from payment p where p.attempt_id = a.id))
  union all
  select 'notice', n.id, n.hold_reason, n.provider_reference, a.beneficiary_name, i.reference,
    null, null, null, null, n.received_at, ${closureWaits('notice_id', 'n.id')}, ${postedCorrection}, m.user_id
  from provider_event n left join payment_attempt a on a.id = n.attempt_id
    left join invoice i on i.id = a.invoice_id left join member m on m.id = i.member_id
  where n.outcome = 'held' and n.hold_reason in ('unknown_reference', 'not_confirmed', 'correction')
  union all
  select 'payment', p.id, 'credit', p.reference, m.full_name,
    (select i.reference from payment_attempt a join invoice i on i.id = a.invoice_id where a.id = p.attempt_id),
    b.amount_minor, b.currency, b.credit_minor, b.currency, p.created_at,
    exists (select 1 from adjustment j where j.payment_id = p.id and j.posted_at is null and j.cancelled_at is null
      and request_alive(j.approval_request_id)), false, m.user_id
  from payment p join payment_balance b on b.payment_id = p.id left join member m on m.id = b.member_id
  where b.credit_minor > 0
) x`);

export const exceptionFilters = [
  'Does not agree',
  'Extra money',
  'Credit not applied',
  'Refund or dispute notices',
  'Other notices',
] as const;
const filters: Record<string, SQL> = {
  'Does not agree': sql`x.why = 'mismatched'`,
  'Extra money': sql`x.why in ('over_balance', 'not_issued')`,
  'Credit not applied': sql`x.why = 'credit'`,
  'Refund or dispute notices': sql`x.why = 'correction'`,
  'Other notices': sql`x.why in ('unknown_reference', 'not_confirmed')`,
};
export const exceptionPageSize = 25;

async function read(db: Database, wanted: SQL, rest = sql``): Promise<ExceptionRow[]> {
  const minor = (value: unknown) => (value === null ? null : BigInt(value as string));
  const { rows } = await db.execute<Record<string, unknown>>(
    sql`select x.* from ${all} where ${wanted} ${rest}`,
  );
  return rows.map((row) => ({
    about: row.about as ExceptionRow['about'],
    id: row.id as string,
    why: row.why as ExceptionReason,
    reference: row.reference as string | null,
    beneficiary: row.beneficiary as string | null,
    invoice: row.invoice as string | null,
    expectedMinor: minor(row.expected_minor),
    expectedCurrency: row.expected_currency as string | null,
    actualMinor: minor(row.actual_minor),
    actualCurrency: row.actual_currency as string | null,
    since: new Date(row.since as string),
    waiting: row.waiting as boolean,
    answered: row.answered as boolean,
    ownerId: row.owner_id as string | null,
  }));
}

/** The one list of money and notices that need a person, the oldest first. */
export async function listExceptions(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'ledger:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    filters[status] ?? sql`true`,
    q
      ? sql`(x.reference ilike ${like} or x.invoice ilike ${like} or x.beneficiary ilike ${like})`
      : undefined,
  )!;
  const { rows } = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from ${all} where ${wanted}`,
  );
  return {
    rows: await read(
      db,
      wanted,
      sql`order by x.since, x.id limit ${exceptionPageSize} offset ${(page - 1) * exceptionPageSize}`,
    ),
    total: rows[0]!.n,
  };
}
export async function exceptionCount(db: Database): Promise<number> {
  const { rows } = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${all}`);
  return rows[0]!.n;
}
export async function countExceptions(db: Database, actor: Actor): Promise<number> {
  return (await listExceptions(db, actor, { q: '', status: '', page: 1 })).total;
}

const closureRows = (db: Database, wanted: SQL) =>
  db
    .select({
      id: exceptionClosure.id,
      attemptId: exceptionClosure.attemptId,
      noticeId: exceptionClosure.noticeId,
      finding: exceptionClosure.finding,
      evidence: exceptionClosure.evidence,
      outsideReference: exceptionClosure.externalReference,
      createdAt: exceptionClosure.createdAt,
      state: approvalState(exceptionClosure.approvalRequestId),
      reason: sql<string>`(select r.reason from approval_request r where r.id = ${exceptionClosure.approvalRequestId})`,
      askedById: sql<string>`(select r.requested_by from approval_request r where r.id = ${exceptionClosure.approvalRequestId})`,
      askedBy: sql<string>`(select u.name from approval_request r join "user" u on u.id = r.requested_by where r.id = ${exceptionClosure.approvalRequestId})`,
      file: sql<{
        id: string;
        name: string;
        ready: boolean;
      } | null>`(select json_build_object('id', f.id,
        'name', f.original_name, 'ready', f.scan_status = 'clean' and f.removed_at is null)
        from stored_file f where f.id = ${exceptionClosure.evidenceFileId})`,
    })
    .from(exceptionClosure)
    .where(wanted)
    .orderBy(exceptionClosure.createdAt);

export async function getException(db: Database, actor: Actor, id: string) {
  authorise(actor, 'ledger:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [found] = await read(db, sql`x.id = ${id}::uuid`);
  if (!found) return null;
  const { ownerId, ...row } = found;
  const closures = await closureRows(
    db,
    sql`${id}::uuid in (${exceptionClosure.attemptId}, ${exceptionClosure.noticeId})`,
  );
  return {
    ...row,
    isOwn: ownerId === actor.userId,
    closures: closures.map(({ askedById, ...one }) => ({
      ...one,
      isRequester: askedById === actor.userId,
    })),
  };
}
export type ExceptionView = NonNullable<Awaited<ReturnType<typeof getException>>>;

const assertOpen = () => {
  if (!correctionsOpen()) throw new FinanceError('corrections_closed');
};

/**
 * Records confirmed money that its invoice does not need, or needs only in part. What the invoice owes is settled,
 * and the rest is shown as credit. It cannot move to another invoice. DRAFT until D07.
 */
export async function recordHeld(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(z.object({ attempt: z.uuid(), reason }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  const [found] = await db
    .select({ memberId: invoice.memberId, hold: paymentAttempt.holdReason })
    .from(paymentAttempt)
    .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .where(eq(paymentAttempt.id, data.attempt));
  if (!found) throw new FinanceError('not_found');
  if (!found.hold) throw new FinanceError('not_open');
  await db.transaction((tx) => refuseOwn(tx, actor, [found.memberId]));
  await postPayment(db, data.attempt, { by: actor.userId, reason: data.reason });
}

const closureInput = z.object({
  id: z.uuid(),
  finding: z.enum(['returned', 'not_received', 'not_ours']),
  reason,
  evidence: reason,
  reference: z.string().trim().default(''),
  file: z.preprocess((value) => value || undefined, z.uuid().optional()),
});

/** The member behind a question, if there is one. Locks the row it is about. */
async function lockTarget(tx: Transaction, id: string) {
  const [notice] = await tx
    .select()
    .from(providerEvent)
    .where(eq(providerEvent.id, id))
    .for('update');
  const attemptId = notice ? notice.attemptId : id;
  const [attempt] = attemptId
    ? await tx
        .select({
          id: paymentAttempt.id,
          status: paymentAttempt.status,
          memberId: invoice.memberId,
        })
        .from(paymentAttempt)
        .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
        .where(eq(paymentAttempt.id, attemptId))
        .for('update', { of: paymentAttempt })
    : [];
  if (!notice && !attempt) throw new FinanceError('not_found');
  return { notice, attempt, memberIds: attempt ? [attempt.memberId] : [] };
}
const targetOf = (row: { attemptId: string | null; noticeId: string | null }) =>
  row.attemptId
    ? (['payment_attempt', row.attemptId] as const)
    : (['payment_notice', row.noticeId!] as const);

/**
 * Finance says what became of money or a notice that can never be recorded, with evidence. A second person must
 * agree. It never turns into a payment.
 */
export async function requestClosure(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(closureInput, raw);
  await db.transaction(async (tx) => {
    const { notice, memberIds } = await lockTarget(tx, data.id);
    await refuseOwn(tx, actor, memberIds);
    const [row] = await tx
      .execute<{ why: string; waiting: boolean }>(
        sql`select x.why, x.waiting from ${all} where x.id = ${data.id}::uuid`,
      )
      .then((result) => result.rows);
    if (!row || row.waiting || ['credit', 'over_balance', 'not_issued'].includes(row.why))
      throw new FinanceError('not_open');
    const target = {
      attemptId: notice ? null : data.id,
      noticeId: notice ? data.id : null,
    };
    const requestId = await openRequest(
      tx,
      actor,
      'finance_exception',
      data.reason,
      targetOf(target),
    );
    await tx.insert(exceptionClosure).values({
      ...target,
      finding: data.finding,
      evidence: data.evidence,
      evidenceFileId: await checkFile(tx, actor, data.file),
      externalReference:
        data.reference || data.finding === 'returned'
          ? parse(outsideReference, data.reference)
          : null,
      approvalRequestId: requestId,
    });
    await audit(tx, actor.userId, targetOf(target), 'exception.closure_requested', {
      reason: data.reason,
      metadata: { finding: data.finding },
    });
  });
}

async function lockClosure(tx: Transaction, id: string) {
  const [found] = await tx.select().from(exceptionClosure).where(eq(exceptionClosure.id, id));
  if (!found) throw new FinanceError('not_found');
  const { memberIds } = await lockTarget(tx, (found.attemptId ?? found.noticeId)!);
  return { row: found, memberIds };
}

export async function withdrawClosure(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  const data = parse(z.object({ closure: z.uuid() }), raw);
  await db.transaction(async (tx) => {
    const { row } = await lockClosure(tx, data.closure);
    await withdrawRequest(tx, actor, row.approvalRequestId);
    await audit(tx, actor.userId, targetOf(row), 'exception.closure_withdrawn');
  });
}

export async function decideClosure(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:approve');
  assertOpen();
  const data = parse(z.object({ closure: z.uuid(), ...decisionInput }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const { row, memberIds } = await lockClosure(tx, data.closure);
    await refuseOwn(tx, actor, memberIds);
    const about = targetOf(row);
    await decideRequest(tx, actor, row.approvalRequestId, data, about);
    if (data.decision === 'approved') {
      await tx
        .update(exceptionClosure)
        .set({ closedAt: new Date() })
        .where(eq(exceptionClosure.id, row.id));
      if (row.attemptId) await resolveNotices(tx, row.attemptId, 'mismatched', actor.userId);
      else
        await tx
          .update(providerEvent)
          .set({ outcome: 'resolved', processedAt: new Date() })
          .where(eq(providerEvent.id, row.noticeId!));
    }
    await audit(tx, actor.userId, about, `exception.closure_${data.decision}`, {
      reason: data.reason,
      metadata: { finding: row.finding },
    });
    if (data.decision === 'approved' && row.attemptId) {
      const { rows } = await tx.execute<{ user: string | null }>(
        sql`select m.user_id as "user" from payment_attempt a join invoice i on i.id = a.invoice_id
          join member m on m.id = i.member_id where a.id = ${row.attemptId}`,
      );
      if (rows[0]?.user)
        await queueMessage(tx, { kind: 'account.updated', to: rows[0].user, about, key: row.id });
    }
  });
}

/** A later notice about a refund or chargeback that was already approved and recorded. */
export async function resolveNotice(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'correction:request');
  assertOpen();
  const data = parse(z.object({ id: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const { notice, memberIds } = await lockTarget(tx, data.id);
    await refuseOwn(tx, actor, memberIds);
    const { rows } = await tx.execute<{ answered: boolean; waiting: boolean }>(
      sql`select x.answered, x.waiting from ${all} where x.id = ${data.id}::uuid and x.why = 'correction'`,
    );
    if (!notice || !rows[0]?.answered || rows[0].waiting) throw new FinanceError('not_open');
    await tx
      .update(providerEvent)
      .set({ outcome: 'resolved', processedAt: new Date() })
      .where(eq(providerEvent.id, notice.id));
    await audit(tx, actor.userId, ['payment_notice', notice.id], 'payment_notice.resolved', {
      reason: data.reason,
    });
  });
}

/** For the approver: what waits, with what was asked for and what arrived. */
export async function listWaitingClosures(db: Database, actor: Actor) {
  authorise(actor, 'correction:approve');
  const closures = await closureRows(
    db,
    sql`${exceptionClosure.closedAt} is null and ${approvalState(exceptionClosure.approvalRequestId)} = 'waiting'`,
  ).limit(mostShown);
  const found = [];
  for (const { askedById, ...closure } of closures) {
    const [about] = await read(db, sql`x.id = ${closure.attemptId ?? closure.noticeId}::uuid`);
    if (!about) continue;
    const { ownerId, ...row } = about;
    found.push({
      ...closure,
      about: row,
      mayDecide: askedById !== actor.userId && ownerId !== actor.userId,
    });
  }
  return found;
}
export type ClosureView = Awaited<ReturnType<typeof listWaitingClosures>>[number];
