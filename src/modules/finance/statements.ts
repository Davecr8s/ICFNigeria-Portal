import { createHash } from 'node:crypto';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { bankEntry, bankStatement, storedFile } from '@/platform/database/schema';
import { readCsv } from '@/platform/files/csv';
import { readText } from '@/platform/files/inspect';
import { removeFile } from '@/platform/files/retention';
import type { Actor } from '@/platform/permissions/policy';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { FinanceError } from './errors';
import { formatMoney, parseAmount } from './money';
import { audit, authorise, parse, today, transfersOpen } from './shared';

/** The one layout the portal reads. ICF Nigeria's bank has not given a sample yet (D09), so nothing is guessed. */
export const statementHeadings = [
  'Date',
  'Description',
  'Reference',
  'Money in',
  'Money out',
] as const;
const longest = 300;

export type StatementLine = {
  /** The row a spreadsheet shows. */
  row: number;
  bookedOn: string;
  /** Negative when money went out. */
  amountMinor: bigint;
  narration: string;
  bankReference: string | null;
};

/** 2026-01-31 or 31/01/2026. The month is never first. */
function readDay(text: string): string | null {
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  const day = z.iso.date().safeParse(local ? `${local[3]}-${local[2]}-${local[1]}` : text);
  return day.success ? day.data : null;
}
/** Null when it is not a plain amount. An empty cell and a zero are nothing. */
function readMoney(text: string): bigint | null {
  return /^(0+(\.0{1,2})?)?$/.test(text) ? 0n : parseAmount(text);
}

/** Reads every line or none. A row that is not clear is named, and nothing is saved. */
export function readStatement(text: string): StatementLine[] {
  const file = readCsv(text);
  if (!file.ok) throw new FinanceError('unreadable_statement');
  const headings = file.headings.map((heading) => heading.toLowerCase());
  const at = statementHeadings.map((heading) => headings.indexOf(heading.toLowerCase()));
  if (at.includes(-1) || headings.length !== statementHeadings.length)
    throw new FinanceError('statement_headings');
  return file.rows.map(({ number, cells }) => {
    const refuse = () => new FinanceError('statement_row', `row ${number}`);
    if (cells.length > headings.length && cells.slice(headings.length).some(Boolean))
      throw refuse();
    const [day, narration, reference, moneyIn, moneyOut] = at.map((index) => cells[index] ?? '');
    const bookedOn = readDay(day!);
    const received = readMoney(moneyIn!);
    const spent = readMoney(moneyOut!);
    if (
      !bookedOn ||
      !narration ||
      narration.length > longest ||
      reference!.length > longest ||
      received === null ||
      spent === null ||
      received > 0n === spent > 0n
    )
      throw refuse();
    return {
      row: number,
      bookedOn,
      amountMinor: received - spent,
      narration,
      bankReference: reference || null,
    };
  });
}

type Fact = Pick<StatementLine, 'bookedOn' | 'amountMinor' | 'narration' | 'bankReference'>;
const printOf = (line: Fact) =>
  JSON.stringify([
    line.bookedOn,
    line.amountMinor.toString(),
    line.narration.toLowerCase(),
    (line.bankReference ?? '').toUpperCase(),
  ]);
const sorted = (lines: readonly Fact[]) => lines.map(printOf).sort().join('\n');

/**
 * Lines of days that no earlier statement covers. A day that one covers must have exactly the same lines again:
 * a missing, changed or extra line means that one of the two files is wrong, and a person has to look.
 */
export function newLines(
  lines: readonly StatementLine[],
  known: readonly Fact[],
  isCovered: (day: string) => boolean,
): StatementLine[] {
  const days = new Set([...lines, ...known].map((line) => line.bookedOn));
  for (const day of [...days].sort()) {
    if (!isCovered(day)) continue;
    const of = (rows: readonly Fact[]) => sorted(rows.filter((row) => row.bookedOn === day));
    if (of(lines) !== of(known)) throw new FinanceError('statement_conflict', day);
  }
  return lines.filter((line) => !isCovered(line.bookedOn));
}

const balance = z
  .string()
  .trim()
  .max(30)
  .transform((text, context) => {
    const size = readMoney(text.replace(/^-/, ''));
    if (text && size !== null) return text.startsWith('-') ? -size : size;
    context.addIssue({ code: 'custom' });
    return z.NEVER;
  });
const input = z.object({
  file: z.uuid(),
  // The name is shown to staff, so it must never hold a whole account number.
  account: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .refine((text) => !/\d{5,}/.test(text.replace(/[\s-]/g, ''))),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  opening: balance,
  closing: balance,
});

/** Files this person added that are not a statement yet. */
export async function listStatementFiles(db: Database, actor: Actor) {
  authorise(actor, 'bank_file:upload');
  return db
    .select({
      id: storedFile.id,
      name: storedFile.originalName,
      ready: sql<boolean>`${storedFile.scanStatus} = 'clean'`,
      createdAt: storedFile.createdAt,
    })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.kind, 'bank_statement'),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
        sql`not exists (select 1 from bank_statement s where s.file_id = "stored_file"."id")`,
      ),
    )
    .orderBy(desc(storedFile.createdAt))
    .limit(20);
}

export async function listStatements(db: Database, actor: Actor) {
  authorise(actor, 'transfer:view');
  return db
    .select({
      id: bankStatement.id,
      account: bankStatement.accountLabel,
      startsOn: bankStatement.startsOn,
      endsOn: bankStatement.endsOn,
      lines: bankStatement.lines,
      alreadyKnown: bankStatement.alreadyKnown,
      importedAt: bankStatement.importedAt,
      importedBy: sql<string>`(select u.name from "user" u where u.id = ${bankStatement.importedBy})`,
    })
    .from(bankStatement)
    .orderBy(desc(bankStatement.endsOn), desc(bankStatement.importedAt))
    .limit(50);
}

/** Throws a file away that could not be read, or that was the wrong one. */
export async function discardStatementFile(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'bank_file:upload');
  const data = parse(z.object({ file: z.uuid() }), raw);
  const files = await listStatementFiles(db, actor);
  if (!files.some((file) => file.id === data.file)) throw new FinanceError('invalid_file');
  await db.transaction((tx) =>
    removeFile(tx, actor.userId, data.file, 'Not used as a bank statement'),
  );
}

/**
 * Adds the lines of one checked file, all together or not at all. The opening balance and the lines must give the
 * closing balance. Nothing is matched here: every incoming line starts as unallocated.
 */
export async function importStatement(
  db: Database,
  actor: Actor,
  raw: unknown,
  storage: PrivateStorage = createStorage(getEnv()),
) {
  authorise(actor, 'bank_file:upload');
  if (!transfersOpen()) throw new FinanceError('transfers_closed');
  const data = parse(input, raw);
  // Only days that are over: more lines can still arrive today, and the day would not repeat exactly.
  if (data.startsOn > data.endsOn || data.endsOn >= today())
    throw new FinanceError('statement_days');
  return db.transaction(async (tx) => {
    // One statement at a time, so that two files with the same days cannot both add them.
    await tx.execute(sql`select pg_advisory_xact_lock(72419011)`);
    const [file] = await tx
      .select()
      .from(storedFile)
      .where(
        and(
          eq(storedFile.id, data.file),
          eq(storedFile.kind, 'bank_statement'),
          eq(storedFile.uploadedBy, actor.userId),
          isNull(storedFile.removedAt),
        ),
      );
    if (!file || (await tx.$count(bankStatement, eq(bankStatement.fileId, file.id))))
      throw new FinanceError('invalid_file');
    if (file.scanStatus !== 'clean') throw new FinanceError('file_not_ready');
    if (await tx.$count(bankStatement, eq(bankStatement.fileSha256, file.sha256)))
      throw new FinanceError('same_statement');
    const bytes = await storage.get(file.storageKey);
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== file.releasedSha256)
      throw new FinanceError('invalid_file');
    const lines = readStatement(readText(bytes) ?? '');
    const outside = lines.find(
      (line) => line.bookedOn < data.startsOn || line.bookedOn > data.endsOn,
    );
    if (outside) throw new FinanceError('statement_days', `row ${outside.row}`);
    const sum = lines.reduce((total, line) => total + line.amountMinor, data.opening);
    if (sum !== data.closing)
      throw new FinanceError(
        'statement_balance',
        `the lines lead to ${formatMoney(sum, 'NGN')}, not ${formatMoney(data.closing, 'NGN')}`,
      );

    const account = data.account.replace(/\s+/g, ' ');
    const earlier = await tx
      .select()
      .from(bankStatement)
      .where(
        and(
          sql`lower(${bankStatement.accountLabel}) = ${account.toLowerCase()}`,
          lte(bankStatement.startsOn, data.endsOn),
          gte(bankStatement.endsOn, data.startsOn),
        ),
      );
    const known = await tx
      .select({
        bookedOn: bankEntry.bookedOn,
        amountMinor: bankEntry.amountMinor,
        narration: bankEntry.narration,
        bankReference: bankEntry.bankReference,
      })
      .from(bankEntry)
      .innerJoin(bankStatement, eq(bankStatement.id, bankEntry.statementId))
      .where(
        and(
          sql`lower(${bankStatement.accountLabel}) = ${account.toLowerCase()}`,
          gte(bankEntry.bookedOn, data.startsOn),
          lte(bankEntry.bookedOn, data.endsOn),
        ),
      );
    const fresh = newLines(lines, known, (day) =>
      earlier.some((one) => one.startsOn <= day && day <= one.endsOn),
    );
    if (!fresh.length) throw new FinanceError('nothing_new');
    const [statement] = await tx
      .insert(bankStatement)
      .values({
        fileSha256: file.sha256,
        fileId: file.id,
        accountLabel: earlier[0]?.accountLabel ?? account,
        currency: 'NGN',
        startsOn: data.startsOn,
        endsOn: data.endsOn,
        openingMinor: data.opening,
        closingMinor: data.closing,
        lines: lines.length,
        alreadyKnown: lines.length - fresh.length,
        importedBy: actor.userId,
      })
      .returning({ id: bankStatement.id });
    const seen = new Map<string, number>();
    const rows = fresh.map((line) => {
      const print = printOf(line);
      const time = (seen.get(print) ?? 0) + 1;
      seen.set(print, time);
      return {
        statementId: statement!.id,
        lineNumber: line.row,
        externalKey: createHash('sha256')
          .update(JSON.stringify([account.toLowerCase(), print, time]))
          .digest('hex'),
        bookedOn: line.bookedOn,
        amountMinor: line.amountMinor,
        currency: 'NGN',
        narration: line.narration,
        bankReference: line.bankReference,
      };
    });
    for (let from = 0; from < rows.length; from += 1000)
      await tx.insert(bankEntry).values(rows.slice(from, from + 1000));
    await audit(tx, actor.userId, ['bank_statement', statement!.id], 'bank_statement.imported', {
      metadata: { lines: lines.length, alreadyKnown: lines.length - fresh.length },
    });
    return {
      added: fresh.length,
      incoming: fresh.filter((line) => line.amountMinor > 0n).length,
      alreadyKnown: lines.length - fresh.length,
    };
  });
}
