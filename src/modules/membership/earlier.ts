import { createHash } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Executor, Transaction } from '@/platform/database/client';
import {
  bankEntry,
  earlierPayment,
  importBatch,
  importCheck,
  importControl,
  importExplanation,
  importRow,
  importRowDecision,
  importTotal,
  interimPayment,
  interimRenewal,
  interimUnmatched,
  memberMerge,
  openingBalance,
  payment,
  user,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import {
  moneyOf,
  planRow,
  readMoney,
  referenceKey,
  type Context,
  type RowMoney,
  type Said,
} from './earlier-rows';
import { ImportError } from './import-errors';
import { isMoney, type Reading } from './import-rows';

type Batch = typeof importBatch.$inferSelect;
type Check = typeof importCheck.$inferSelect;
type Row = typeof importRow.$inferSelect;

export const fingerprint = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(value, (_, one) => (typeof one === 'bigint' ? String(one) : one)))
    .digest('hex');

export const asReading = (row: Row): Reading => ({
  number: row.rowNumber,
  data: row.data,
  result: row.result,
  reasons: row.reasons,
  notes: row.notes,
  memberId: row.memberId,
  candidates: row.candidates,
});

export const latestCheck = async (db: Executor, importId: string) =>
  (
    await db
      .select()
      .from(importCheck)
      .where(eq(importCheck.importId, importId))
      .orderBy(desc(importCheck.number))
      .limit(1)
  )[0];

const rowsOf = (db: Executor, checkId: string) =>
  db.select().from(importRow).where(eq(importRow.checkId, checkId)).orderBy(importRow.rowNumber);

/** The newest checked copy of one sheet of the January register. */
export async function newestSheet(
  db: Executor,
  source: 'interim_renewals' | 'interim_payments' | 'interim_unmatched',
) {
  const [batch] = await db
    .select()
    .from(importBatch)
    .where(and(eq(importBatch.source, source), eq(importBatch.status, 'review')))
    .orderBy(desc(importBatch.createdAt))
    .limit(1);
  const check = batch && (await latestCheck(db, batch.id));
  return check ? { batch, check, rows: await rowsOf(db, check.id) } : null;
}

/** Records of a joined member count for the record that was kept. */
async function underKeptMember<T extends { memberId: string }>(db: Executor, rows: T[]) {
  const merges = await db
    .select({ from: memberMerge.duplicateMemberId, to: memberMerge.memberId })
    .from(memberMerge);
  const kept = new Map(merges.map(({ from, to }) => [from, to]));
  const follow = (id: string): string => (kept.has(id) ? follow(kept.get(id)!) : id);
  return rows.map((row) => ({ ...row, memberId: follow(row.memberId) }));
}

/** Everything a row is compared with, besides the members. */
export async function contextFor(db: Executor, batch: Batch, check: Check): Promise<Context> {
  const base: Context = {
    fileDate: batch.fileDate,
    format: check.dateFormat,
    currency: check.currency,
    positiveMeans: check.positiveMeans,
  };
  if (!isMoney(batch.source)) return base;
  if (batch.source === 'opening_balance')
    return { ...base, balances: await underKeptMember(db, await db.select().from(openingBalance)) };
  const recorded = await db
    .select({ one: payment.externalReference, other: bankEntry.bankReference })
    .from(payment)
    .leftJoin(bankEntry, eq(bankEntry.id, payment.bankEntryId));
  const register = await db
    .select({ one: interimPayment.sourceReference, other: interimPayment.bankReference })
    .from(interimPayment);
  const sheet = async (source: 'interim_renewals' | 'interim_payments') =>
    (await newestSheet(db, source))?.rows.map(asReading) ?? null;
  return {
    ...base,
    recorded: new Set(
      [...recorded, ...register].flatMap(({ one, other }) =>
        [one, other].flatMap((x) => (x ? referenceKey(x) : [])),
      ),
    ),
    earlier:
      batch.source === 'payment_history'
        ? await underKeptMember(db, await db.select().from(earlierPayment))
        : [],
    renewals: batch.source === 'interim_payments' ? await sheet('interim_renewals') : null,
    payments: batch.source === 'interim_unmatched' ? await sheet('interim_payments') : null,
  };
}

export type Sum = { currency: string; rows: number; amountMinor: bigint };
export type PeriodSum = Sum & { period: string };

export function sumUp(money: readonly RowMoney[]): PeriodSum[] {
  const sums = new Map<string, PeriodSum>();
  for (const { period, currency, amountMinor } of money) {
    const key = `${period} ${currency}`;
    const sum = sums.get(key) ?? { period, currency, rows: 0, amountMinor: 0n };
    sums.set(key, { ...sum, rows: sum.rows + 1, amountMinor: sum.amountMinor + amountMinor });
  }
  return [...sums.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, sum]) => sum);
}
const byCurrency = (sums: readonly (Sum | null)[]): Sum[] => {
  const all = new Map<string, Sum>();
  for (const one of sums)
    if (one) {
      const sum = all.get(one.currency) ?? { currency: one.currency, rows: 0, amountMinor: 0n };
      all.set(one.currency, {
        ...sum,
        rows: sum.rows + one.rows,
        amountMinor: sum.amountMinor + one.amountMinor,
      });
    }
  return [...all.values()].sort((a, b) => a.currency.localeCompare(b.currency));
};

export const latestDecisions = (db: Executor, checkId: string) =>
  db
    .selectDistinctOn([importRowDecision.rowId], {
      rowId: importRowDecision.rowId,
      decision: importRowDecision.decision,
      memberId: importRowDecision.memberId,
      reason: importRowDecision.reason,
      at: importRowDecision.decidedAt,
      by: user.name,
    })
    .from(importRowDecision)
    .innerJoin(importRow, eq(importRow.id, importRowDecision.rowId))
    .innerJoin(user, eq(user.id, importRowDecision.decidedBy))
    .where(eq(importRow.checkId, checkId))
    .orderBy(importRowDecision.rowId, desc(importRowDecision.decidedAt));

/**
 * Puts the stated totals beside what the file holds, what goes in and what waits. Every row of the file is in
 * exactly one of `adding`, `already` and `waiting`, or in `unreadable` when it has no plain amount.
 */
export async function reconcile(db: Executor, batch: Batch, check: Check) {
  const rows = await rowsOf(db, check.id);
  const decisions = new Map<string, Said>(
    (await latestDecisions(db, check.id)).map((entry) => [entry.rowId, entry]),
  );
  const context = {
    fileDate: batch.fileDate,
    format: check.dateFormat,
    currency: check.currency,
    positiveMeans: check.positiveMeans,
  };
  const parts = {
    adding: [] as RowMoney[],
    already: [] as RowMoney[],
    waiting: [] as RowMoney[],
  };
  const heldRows: number[] = [];
  let unreadable = 0;
  for (const row of rows) {
    const { outcome } = planRow(batch.source, row, decisions.get(row.id));
    if (outcome === 'left_out') heldRows.push(row.rowNumber);
    const money = moneyOf(batch.source, row.data, context);
    if (!money) unreadable += 1;
    else
      parts[
        outcome === 'left_out' ? 'waiting' : outcome === 'no_change' ? 'already' : 'adding'
      ].push(money);
  }
  const stated: Sum[] = (
    await db
      .select()
      .from(importControl)
      .where(eq(importControl.checkId, check.id))
      .orderBy(asc(importControl.currency))
  ).map(({ currency, rows: n, amountMinor }) => ({ currency, rows: n, amountMinor }));
  const inFile = sumUp([...parts.adding, ...parts.already, ...parts.waiting]);
  const read = byCurrency(inFile);
  // "No rows and nothing" agrees with an empty sheet.
  const something = stated.filter((one) => one.rows || one.amountMinor);
  const agrees = fingerprint(something) === fingerprint(read) && !heldRows.length && !unreadable;
  const difference = fingerprint({ stated, read, heldRows, unreadable });
  const [explanation] = await db
    .select({ reason: importExplanation.reason, at: importExplanation.explainedAt, by: user.name })
    .from(importExplanation)
    .innerJoin(user, eq(user.id, importExplanation.explainedBy))
    .where(
      and(eq(importExplanation.checkId, check.id), eq(importExplanation.difference, difference)),
    )
    .orderBy(desc(importExplanation.explainedAt))
    .limit(1);
  return {
    stated,
    read,
    inFile,
    adding: byCurrency(sumUp(parts.adding)),
    addingByPeriod: sumUp(parts.adding),
    already: byCurrency(sumUp(parts.already)),
    waiting: byCurrency(sumUp(parts.waiting)),
    waitingRows: heldRows.length,
    unreadable,
    agrees,
    difference,
    explanation: explanation ?? null,
  };
}

/** What the portal holds of one kind of record from before it opened, by calendar year. */
export async function earlierTotals(db: Executor, source: Batch['source']): Promise<PeriodSum[]> {
  const held = {
    payment_history: [earlierPayment, earlierPayment.paidOn],
    opening_balance: [openingBalance, openingBalance.asAt],
    interim_renewals: [interimRenewal, interimRenewal.confirmedOn],
    interim_payments: [interimPayment, interimPayment.paidOn],
    interim_unmatched: [interimUnmatched, interimUnmatched.paidOn],
  } as const;
  if (!(source in held)) return [];
  const [table, day] = held[source as keyof typeof held];
  const period = sql<string>`to_char(${day}, 'YYYY')`;
  const rows = await db
    .select({
      period,
      currency: table.currency,
      rows: count(),
      amount: sql<string>`sum(${table.amountMinor})`,
    })
    .from(table)
    .groupBy(period, table.currency)
    .orderBy(period, table.currency);
  return rows.map(({ amount, ...row }) => ({
    ...row,
    rows: Number(row.rows),
    amountMinor: BigInt(amount),
  }));
}

export const saveTotals = async (
  tx: Transaction,
  checkId: string,
  stage: (typeof importTotal.$inferInsert)['stage'],
  sums: readonly PeriodSum[],
) => {
  if (sums.length)
    await tx.insert(importTotal).values(sums.map((sum) => ({ ...sum, checkId, stage })));
};

/** Before plus added must be exactly what is there afterwards. Otherwise the whole approval is undone. */
export function assertExact(
  before: readonly PeriodSum[],
  added: readonly PeriodSum[],
  after: readonly PeriodSum[],
) {
  const all = new Map<string, PeriodSum>();
  for (const one of [...before, ...added]) {
    const key = `${one.period} ${one.currency}`;
    const sum = all.get(key) ?? { ...one, rows: 0, amountMinor: 0n };
    all.set(key, {
      ...sum,
      rows: sum.rows + one.rows,
      amountMinor: sum.amountMinor + one.amountMinor,
    });
  }
  const plain = (sums: readonly PeriodSum[]) =>
    sums.map((one) => [one.period, one.currency, one.rows, String(one.amountMinor)].join()).sort();
  if (plain([...all.values()]).join('|') !== plain(after).join('|'))
    throw new Error('The totals after an import do not equal the totals before it plus its rows');
}

/** A member's record and those that were joined to it. */
const recordsOf = async (db: Executor, memberId: string) => [
  memberId,
  ...(
    await db
      .select({ id: memberMerge.duplicateMemberId })
      .from(memberMerge)
      .where(eq(memberMerge.memberId, memberId))
  ).map((row) => row.id),
];

/** One member's dues in the January register, with what was counted for them. The caller has authorised. */
export async function registersOf(db: Executor, memberId: string) {
  const renewals = await db
    .select()
    .from(interimRenewal)
    .where(inArray(interimRenewal.memberId, await recordsOf(db, memberId)))
    .orderBy(desc(interimRenewal.renewalYear), asc(interimRenewal.renewalReference));
  const payments = renewals.length
    ? await db
        .select()
        .from(interimPayment)
        .where(
          inArray(
            interimPayment.renewalId,
            renewals.map((one) => one.id),
          ),
        )
        .orderBy(asc(interimPayment.paidOn), asc(interimPayment.sourceReference))
    : [];
  return renewals.map((one) => {
    const own = payments.filter((payment) => payment.renewalId === one.id);
    return {
      reference: one.renewalReference,
      year: one.renewalYear,
      tier: one.tier,
      currency: one.currency,
      dueMinor: one.amountMinor,
      paidMinor: own.reduce((sum, payment) => sum + payment.amountMinor, 0n),
      payments: own.map(({ sourceReference, paidOn, amountMinor, receiptNumber }) => ({
        sourceReference,
        paidOn,
        amountMinor,
        receiptNumber,
      })),
    };
  });
}

/** Payments and balances from before the portal, for one member and the records joined to theirs. */
export async function getEarlierRecords(db: Executor, actor: Actor, memberId: string) {
  if (decide(actor, 'ledger:view') !== 'allowed') throw new ImportError('not_allowed');
  const ids = await recordsOf(db, memberId);
  const [payments, balances, register] = await Promise.all([
    db
      .select()
      .from(earlierPayment)
      .where(inArray(earlierPayment.memberId, ids))
      .orderBy(desc(earlierPayment.paidOn), asc(earlierPayment.sourceReference)),
    db
      .select()
      .from(openingBalance)
      .where(inArray(openingBalance.memberId, ids))
      .orderBy(desc(openingBalance.asAt), asc(openingBalance.currency)),
    registersOf(db, memberId),
  ]);
  return { payments, balances, register };
}

/** The January register as its sheets stand now, for Finance. */
export async function getRegister(db: Executor, actor: Actor) {
  if (decide(actor, 'history:prepare') !== 'allowed') throw new ImportError('not_allowed');
  return compareSheets(db);
}

/**
 * Compares the three sheets of the January register with each other. Holds references and amounts, no names. The caller
 * has authorised.
 */
export async function compareSheets(db: Executor) {
  const [renewals, payments, unmatched] = await Promise.all([
    newestSheet(db, 'interim_renewals'),
    newestSheet(db, 'interim_payments'),
    newestSheet(db, 'interim_unmatched'),
  ]);
  const amount = (row: Row) => readMoney(row.data.amount ?? '') ?? 0n;
  const received = new Map<string, bigint>();
  const total = { due: 0n, counted: 0n, outstanding: 0n, over: 0n, notCounted: 0n, open: 0n };
  let receipts = 0;
  let notCountedRows = 0;
  for (const row of payments?.rows ?? []) {
    if (row.result !== 'ready') {
      total.notCounted += amount(row);
      notCountedRows += 1;
      continue;
    }
    const key = referenceKey(row.data.renewalReference ?? '');
    received.set(key, (received.get(key) ?? 0n) + amount(row));
    total.counted += amount(row);
    if (row.data.receiptNumber) receipts += 1;
  }
  const differences: { reference: string; registerMinor: bigint | null; portalMinor: bigint }[] =
    [];
  const paid = { full: 0, part: 0, none: 0, over: 0 };
  for (const row of renewals?.rows ?? []) {
    const reference = row.data.renewalReference ?? '';
    const due = amount(row);
    const got = received.get(referenceKey(reference)) ?? 0n;
    total.due += due;
    if (got < due) total.outstanding += due - got;
    else total.over += got - due;
    paid[got === 0n ? 'none' : got < due ? 'part' : got === due ? 'full' : 'over'] += 1;
    // Only when the sheet gives its own figure and the payments were read too.
    if (payments && row.data.received !== undefined) {
      const said = row.data.received ? readMoney(row.data.received) : 0n;
      if (said !== got) differences.push({ reference, registerMinor: said, portalMinor: got });
    }
  }
  const waiting = (unmatched?.rows ?? []).filter((row) => row.result !== 'ready');
  for (const row of waiting) total.open += amount(row);
  const sheet = (one: Awaited<ReturnType<typeof newestSheet>>) =>
    one && {
      reference: one.batch!.reference,
      createdAt: one.batch!.createdAt,
      checkedAt: one.check.requestedAt,
      rows: one.rows.length,
    };
  return {
    renewals: sheet(renewals),
    payments: sheet(payments),
    unmatched: sheet(unmatched),
    /** The payments were compared with an older copy of the renewals, so they need another check. */
    stale: Boolean(
      (renewals && payments && payments.check.requestedAt < renewals.check.requestedAt) ||
      (payments && unmatched && unmatched.check.requestedAt < payments.check.requestedAt),
    ),
    total,
    paid,
    receipts,
    notCountedRows,
    openRows: waiting.length,
    differences,
  };
}
export type Register = Awaited<ReturnType<typeof getRegister>>;
