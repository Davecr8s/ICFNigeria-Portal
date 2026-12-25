import { and, asc, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database, Transaction } from '@/platform/database/client';
import {
  bankEntry,
  payment,
  paymentAttempt,
  payoutLineCheck,
  payoutLineKinds,
  settlement,
  settlementLine,
  storedFile,
} from '@/platform/database/schema';
import { readCsv } from '@/platform/files/csv';
import { removeFile } from '@/platform/files/retention';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { entryState, lockEntry } from './bank-lines';
import { explained } from './differences';
import { FinanceError } from './errors';
import { formatMoney } from './money';
import { audit, authorise, parse, reconciliationOpen, today } from './shared';
import { readDay, readOwnFile, readSigned } from './statements';

/**
 * The one layout the portal reads. The provider has not given a sample yet (D09), so its own format is not claimed to
 * work. Money that the provider took back has a minus sign.
 */
export const payoutHeadings = [
  'Reference',
  'Paid on',
  'Kind',
  'Currency',
  'Gross',
  'Fees',
  'Net',
] as const;
export type PayoutLineKind = (typeof payoutLineKinds)[number];
export type PayoutLine = {
  /** The row a spreadsheet shows. */
  row: number;
  reference: string;
  paidOn: string;
  kind: PayoutLineKind;
  currency: string;
  grossMinor: bigint;
  feeMinor: bigint;
  netMinor: bigint;
};

const mustBeOpen = () => {
  if (!reconciliationOpen()) throw new FinanceError('reconciliation_closed');
};

/** Reads every line or none. Gross without fees must be net on each line, and one payout has one currency. */
export function readPayout(text: string): PayoutLine[] {
  const file = readCsv(text);
  if (!file.ok) throw new FinanceError('unreadable_statement');
  const headings = file.headings.map((heading) => heading.toLowerCase());
  const at = payoutHeadings.map((heading) => headings.indexOf(heading.toLowerCase()));
  if (at.includes(-1) || headings.length !== payoutHeadings.length)
    throw new FinanceError('payout_headings');
  const seen = new Set<string>();
  return file.rows.map(({ number, cells }, index, rows) => {
    const [reference, day, sort, currency, gross, fees, net] = at.map(
      (place) => cells[place] ?? '',
    );
    const paidOn = readDay(day!);
    const kind = payoutLineKinds.find((one) => one === sort!.toLowerCase());
    const [grossMinor, feeMinor, netMinor] = [gross, fees, net].map((cell) =>
      cell ? readSigned(cell) : null,
    );
    const first = rows[0]!.cells[at[3]!];
    const key = `${kind} ${reference}`;
    if (
      !/^[\w./:-]{3,100}$/.test(reference!) ||
      !paidOn ||
      !kind ||
      !/^[A-Z]{3}$/.test(currency!) ||
      currency !== first ||
      typeof grossMinor !== 'bigint' ||
      typeof feeMinor !== 'bigint' ||
      typeof netMinor !== 'bigint' ||
      grossMinor - feeMinor !== netMinor ||
      (kind === 'payment' && grossMinor <= 0n) ||
      ((kind === 'refund' || kind === 'dispute') && grossMinor >= 0n) ||
      cells.slice(headings.length).some(Boolean) ||
      seen.has(key)
    )
      throw new FinanceError('payout_row', `row ${number}`);
    seen.add(key);
    return {
      row: number,
      reference: reference!,
      paidOn,
      kind,
      currency: currency!,
      grossMinor,
      feeMinor,
      netMinor,
    };
  });
}

/** Providers that ever took an online payment here. A payout of any other could not be compared with anything. */
export async function listProviders(db: Database, actor: Actor): Promise<string[]> {
  authorise(actor, 'settlement:view');
  const rows = await db
    .selectDistinct({ name: paymentAttempt.provider })
    .from(paymentAttempt)
    .orderBy(paymentAttempt.provider);
  return rows.map((row) => row.name);
}

/** Reports this person added that are not a payout yet. */
export async function listPayoutFiles(db: Database, actor: Actor) {
  authorise(actor, 'settlement:manage');
  return db
    .select({
      id: storedFile.id,
      name: storedFile.originalName,
      ready: sql<boolean>`${storedFile.scanStatus} = 'clean'`,
    })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.kind, 'payout_report'),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
        sql`not exists (select 1 from settlement s where s.file_id = "stored_file"."id")`,
      ),
    )
    .orderBy(desc(storedFile.createdAt))
    .limit(20);
}
export async function discardPayoutFile(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'settlement:manage');
  const data = parse(z.object({ file: z.uuid() }), raw);
  const files = await listPayoutFiles(db, actor);
  if (!files.some((file) => file.id === data.file)) throw new FinanceError('invalid_file');
  await db.transaction((tx) =>
    removeFile(tx, actor.userId, data.file, 'Not used as a payout report'),
  );
}

const signed = z
  .string()
  .trim()
  .max(30)
  .transform((text, context) => {
    const minor = text ? readSigned(text) : null;
    if (minor !== null) return minor;
    context.addIssue({ code: 'custom' });
    return z.NEVER;
  });
const input = z.object({
  file: z.uuid(),
  provider: z.string().min(1).max(60),
  reference: z
    .string()
    .trim()
    .regex(/^[\w./:-]{3,100}$/),
  settledOn: z.iso.date(),
  gross: signed,
  fees: signed,
  net: signed,
});

/**
 * Adds one payout with all its lines, or nothing. The provider's own totals are typed in, so that a file with a line
 * missing is refused. It posts no payment: a line only says what the provider claims to have paid out.
 */
export async function importPayout(
  db: Database,
  actor: Actor,
  raw: unknown,
  storage: PrivateStorage = createStorage(getEnv()),
): Promise<{ id: string; lines: number; differences: number }> {
  authorise(actor, 'settlement:manage');
  mustBeOpen();
  const data = parse(input, raw);
  if (data.settledOn > today()) throw new FinanceError('payout_days');
  return db.transaction(async (tx) => {
    // One report at a time, so that two copies cannot both be added.
    await tx.execute(sql`select pg_advisory_xact_lock(72419013)`);
    if (await tx.$count(settlement, eq(settlement.fileId, data.file)))
      throw new FinanceError('invalid_file');
    const { file, text } = await readOwnFile(tx, actor, data.file, 'payout_report', storage);
    if (await tx.$count(settlement, eq(settlement.fileSha256, file.sha256)))
      throw new FinanceError('same_payout_file');
    if (!(await tx.$count(paymentAttempt, eq(paymentAttempt.provider, data.provider))))
      throw new FinanceError('invalid_input');
    const same = and(
      eq(settlement.provider, data.provider),
      sql`upper(${settlement.providerReference}) = ${data.reference.toUpperCase()}`,
    );
    if (await tx.$count(settlement, same)) throw new FinanceError('payout_known', data.reference);

    const lines = readPayout(text);
    const late = lines.find((line) => line.paidOn > data.settledOn);
    if (late) throw new FinanceError('payout_days', `row ${late.row}`);
    const { currency } = lines[0]!;
    const sum = (key: 'grossMinor' | 'feeMinor' | 'netMinor') =>
      lines.reduce((total, line) => total + line[key], 0n);
    const [gross, fees, net] = [sum('grossMinor'), sum('feeMinor'), sum('netMinor')];
    if (gross !== data.gross || fees !== data.fees || net !== data.net || net <= 0n)
      throw new FinanceError(
        'payout_totals',
        `the lines give gross ${formatMoney(gross, currency)}, fees ${formatMoney(fees, currency)} and net ${formatMoney(net, currency)}`,
      );
    const known = await tx
      .select({ reference: settlementLine.providerReference, kind: settlementLine.kind })
      .from(settlementLine)
      .innerJoin(settlement, eq(settlement.id, settlementLine.settlementId))
      .where(eq(settlement.provider, data.provider));
    const counted = new Set(known.map((line) => `${line.kind} ${line.reference}`));
    const twice = lines.find((line) => counted.has(`${line.kind} ${line.reference}`));
    if (twice) throw new FinanceError('payout_line_known', `row ${twice.row}`);

    const [payout] = await tx
      .insert(settlement)
      .values({
        provider: data.provider,
        providerReference: data.reference,
        currency,
        grossMinor: gross,
        deductionMinor: fees,
        netMinor: net,
        settledOn: data.settledOn,
        fileId: file.id,
        fileSha256: file.sha256,
        importedBy: actor.userId,
      })
      .returning({ id: settlement.id });
    const rows = lines.map((line) => ({
      settlementId: payout!.id,
      providerReference: line.reference,
      kind: line.kind,
      lineNumber: line.row,
      paidOn: line.paidOn,
      currency,
      grossMinor: line.grossMinor,
      deductionMinor: line.feeMinor,
      netMinor: line.netMinor,
    }));
    for (let from = 0; from < rows.length; from += 1000)
      await tx.insert(settlementLine).values(rows.slice(from, from + 1000));
    await linkPayments(tx, payout!.id);
    const differences = await tx.$count(
      payoutLineCheck,
      and(
        eq(payoutLineCheck.settlementId, payout!.id),
        sql`${payoutLineCheck.finding} is not null`,
      ),
    );
    await audit(tx, actor.userId, ['payout', payout!.id], 'payout.imported', {
      metadata: { lines: lines.length, differences },
    });
    return { id: payout!.id, lines: lines.length, differences };
  });
}

/** Writes down which payment a line names, where the amount and currency agree too. */
const linkPayments = (tx: Transaction, payoutId: string) =>
  tx
    .update(settlementLine)
    .set({ paymentId: sql`c.payment_id` })
    .from(sql`payout_line_check c`)
    .where(
      sql`c.line_id = ${settlementLine.id} and ${settlementLine.settlementId} = ${payoutId}
        and ${settlementLine.paymentId} is null and ${settlementLine.kind} = 'payment' and c.payment_id is not null
        and coalesce(c.finding, '') <> 'payment_amount'`,
    );

export const payoutFilters = [
  'Not in the bank yet',
  'Agreed with the bank',
  'With open differences',
] as const;
const openLines = sql<number>`(select count(*)::int from payout_line_check c
  where c.settlement_id = "settlement"."id" and c.finding is not null and not ${explained('c.finding', 'c.line_id')})`;
const filters: Record<string, SQL> = {
  'Not in the bank yet': sql`${settlement.bankEntryId} is null`,
  'Agreed with the bank': sql`${settlement.bankEntryId} is not null`,
  'With open differences': sql`${openLines} > 0`,
};
export const payoutPageSize = 25;

const payoutFacts = {
  id: settlement.id,
  provider: settlement.provider,
  reference: settlement.providerReference,
  currency: settlement.currency,
  grossMinor: settlement.grossMinor,
  feeMinor: settlement.deductionMinor,
  netMinor: settlement.netMinor,
  settledOn: settlement.settledOn,
  inBank: sql<boolean>`${settlement.bankEntryId} is not null`,
  openLines,
};

export async function listPayouts(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'settlement:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    filters[status],
    q
      ? sql`(${settlement.providerReference} ilike ${like} or exists (select 1 from settlement_line l
          where l.settlement_id = "settlement"."id" and l.provider_reference ilike ${like}))`
      : undefined,
  );
  return {
    rows: await db
      .select(payoutFacts)
      .from(settlement)
      .where(wanted)
      .orderBy(desc(settlement.settledOn), desc(settlement.importedAt), settlement.id)
      .limit(payoutPageSize)
      .offset((page - 1) * payoutPageSize),
    total: await db.$count(settlement, wanted),
  };
}

/** One payout: the provider's lines beside the recorded payments, and the bank line it was agreed with. */
export async function getPayout(db: Database, actor: Actor, id: string) {
  authorise(actor, 'settlement:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      ...payoutFacts,
      importedAt: settlement.importedAt,
      importedBy: sql<
        string | null
      >`(select u.name from "user" u where u.id = ${settlement.importedBy})`,
      fileId: settlement.fileId,
      reconciledAt: settlement.reconciledAt,
      reconciledBy: sql<
        string | null
      >`(select u.name from "user" u where u.id = ${settlement.reconciledBy})`,
      bookedOn: bankEntry.bookedOn,
      bankMinor: bankEntry.amountMinor,
      narration: bankEntry.narration,
      bankReference: bankEntry.bankReference,
    })
    .from(settlement)
    .leftJoin(bankEntry, eq(bankEntry.id, settlement.bankEntryId))
    .where(eq(settlement.id, id));
  if (!row) return null;
  const lines = await db
    .select({
      id: settlementLine.id,
      reference: settlementLine.providerReference,
      kind: settlementLine.kind,
      paidOn: settlementLine.paidOn,
      grossMinor: settlementLine.grossMinor,
      feeMinor: settlementLine.deductionMinor,
      netMinor: settlementLine.netMinor,
      payment: payment.reference,
      recordedMinor: payment.amountMinor,
      recordedCurrency: payment.currency,
      finding: payoutLineCheck.finding,
      explained: sql<boolean>`${explained(sql`${payoutLineCheck.finding}`, sql`${settlementLine.id}`)}`,
    })
    .from(settlementLine)
    .innerJoin(payoutLineCheck, eq(payoutLineCheck.lineId, settlementLine.id))
    .leftJoin(payment, eq(payment.id, payoutLineCheck.paymentId))
    .where(eq(settlementLine.settlementId, id))
    .orderBy(asc(settlementLine.lineNumber), asc(settlementLine.providerReference));
  return { ...row, lines, suggestions: row.inBank ? [] : await suggestionsFor(db, row) };
}
export type PayoutView = NonNullable<Awaited<ReturnType<typeof getPayout>>>;

const names = (reference: string) =>
  sql<boolean>`strpos(upper(${bankEntry.narration} || ' ' || coalesce(${bankEntry.bankReference}, '')), ${reference.toUpperCase()}) > 0`;

/** Unused bank lines with exactly the net amount and currency, on the day of the payout or later. Never chosen by itself. */
const suggestionsFor = (
  db: Database,
  payout: { reference: string; netMinor: bigint; currency: string; settledOn: string },
) =>
  db
    .select({
      id: bankEntry.id,
      bookedOn: bankEntry.bookedOn,
      narration: bankEntry.narration,
      bankReference: bankEntry.bankReference,
      names: names(payout.reference),
    })
    .from(bankEntry)
    .where(
      and(
        eq(bankEntry.amountMinor, payout.netMinor),
        eq(bankEntry.currency, payout.currency),
        sql`${bankEntry.bookedOn} >= ${payout.settledOn}`,
        sql`${entryState} in ('unallocated', 'returned', 'payout')`,
        sql`not exists (select 1 from settlement s where s.bank_entry_id = "bank_entry"."id")`,
      ),
    )
    .orderBy(sql`${names(payout.reference)} desc`, asc(bankEntry.bookedOn), bankEntry.id)
    .limit(10);

/**
 * Finance says that this bank line is this payout. Net, currency and day must agree. It is final, like everything that
 * touches the bank, and it says nothing about lines that still differ.
 */
export async function agreePayout(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'settlement:manage');
  mustBeOpen();
  const data = parse(
    z.object({ payout: z.uuid(), entry: z.uuid(), note: z.string().trim().max(1000).default('') }),
    raw,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const entry = await lockEntry(tx, data.entry);
    const [payout] = await tx
      .select()
      .from(settlement)
      .where(eq(settlement.id, data.payout))
      .for('update');
    if (!payout) throw new FinanceError('not_found');
    if (payout.bankEntryId) throw new FinanceError('not_open');
    if (
      entry.state === 'recorded' ||
      entry.state === 'waiting' ||
      (await tx.$count(settlement, eq(settlement.bankEntryId, entry.id))) ||
      entry.amountMinor !== payout.netMinor ||
      entry.currency !== payout.currency ||
      entry.bookedOn < payout.settledOn
    )
      throw new FinanceError('payout_bank');
    const words = `${entry.narration} ${entry.bankReference ?? ''}`.toUpperCase();
    const named = words.includes(payout.providerReference.toUpperCase());
    if (!named && data.note.length < 5) throw new FinanceError('payout_note');
    await tx
      .update(settlement)
      .set({ bankEntryId: entry.id, reconciledAt: new Date(), reconciledBy: actor.userId })
      .where(eq(settlement.id, payout.id));
    await linkPayments(tx, payout.id);
    await audit(tx, actor.userId, ['payout', payout.id], 'payout.agreed', {
      reason: data.note || undefined,
      metadata: { bankLine: entry.id, named },
    });
  });
}
