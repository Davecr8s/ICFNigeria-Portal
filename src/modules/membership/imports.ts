import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { exportRows } from '@/platform/audit/export';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  balanceSigns,
  chapterStatusChange,
  earlierPayment,
  globalStatusCheck,
  importBatch,
  importCheck,
  importCommit,
  importControl,
  importDateFormats,
  importDecisions,
  importExplanation,
  importOutcomes,
  importReport,
  importResults,
  importRow,
  importRowDecision,
  importRowOutcome,
  importSources,
  importTotal,
  member,
  memberMerge,
  memberProfile,
  membershipTerm,
  openingBalance,
  roleAssignment,
  storedFile,
  user,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { readText } from '@/platform/files/inspect';
import { removeFile } from '@/platform/files/retention';
import { enqueue } from '@/platform/jobs/client';
import { JobError } from '@/platform/jobs/run';
import { queueMessage } from '@/platform/messages/queue';
import {
  decide,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '@/platform/permissions/policy';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { membershipTeam, newReference, versionOf } from './applications';
import { readCsv, tidy, writeCsv } from '@/platform/files/csv';
import {
  choicesFor,
  globalKey,
  guessColumn,
  importFields,
  isInterim,
  isMoney,
  pickColumns,
  readDate,
  readGlobalStatus,
  stillBroken,
  type KnownMember,
  type Reading,
} from './import-rows';
import { today } from './review';
import {
  asReading,
  assertExact,
  contextFor,
  earlierTotals,
  fingerprint,
  latestCheck,
  latestDecisions,
  reconcile,
  saveTotals,
  sumUp,
} from './earlier';
import {
  compareForm,
  moneyOf,
  planRow,
  readMoney,
  referenceKey,
  sortFile,
  splitEmpty,
  type Context,
  type Plan,
} from './earlier-rows';
import { ImportError } from './import-errors';
import { readPhone } from './fields';

export { ImportError, type ImportProblem } from './import-errors';

type Batch = typeof importBatch.$inferSelect;
export type ImportOutcome = (typeof importOutcomes)[number];

export const importsOpen = () => getEnv().IMPORTS_MODE === 'open';
export const historyOpen = () => importsOpen() && getEnv().HISTORY_MODE === 'open';
/** Real members and payments enter the portal only in the authorised migration (P38). Until then this stays shut. */
export const migrationLocked = (source: Batch['source']) =>
  source !== 'global_report' && getEnv().APP_ENV === 'production';
/** Old forms, payments, balances and the January register have a setting of their own. */
const isOpen = (source: Batch['source']) =>
  source === 'master_list' || source === 'global_report' ? importsOpen() : historyOpen();

const prepares = (source: Batch['source']): Permission =>
  isMoney(source) ? 'history:prepare' : 'import:prepare';
const approves = (source: Batch['source']): Permission =>
  isMoney(source) ? 'history:approve' : 'import:approve';
/** Money files with people in them. Membership sees who each row is about, and no amounts. */
const namesPeople: readonly Batch['source'][] = [
  'payment_history',
  'opening_balance',
  'interim_renewals',
];
const personFields = ['fullName', 'chapterId', 'email', 'globalId'];
const holds = (actor: Actor, permission: Permission) => decide(actor, permission) === 'allowed';
const maySee = (actor: Actor, source: Batch['source']) =>
  holds(actor, prepares(source)) ||
  (namesPeople.includes(source) && holds(actor, 'import:prepare'));

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new ImportError('not_allowed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ImportError('invalid_input');
  return result.data;
}
function mustBeOpen(source: Batch['source']) {
  if (!isOpen(source)) throw new ImportError('closed');
}
/** Somebody who works with neither kind of file learns nothing, not even whether one exists. */
function authoriseAny(actor: Actor) {
  if (!holds(actor, 'import:prepare')) authorise(actor, 'history:prepare');
}
const words = (least: number, most: number) =>
  z.string().transform(tidy).pipe(z.string().min(least).max(most));
export const reason = words(5, 1000);
const target = z.object({ reference: z.string().max(40), version: z.string().max(20) });

export const audit = (
  tx: Transaction,
  actorId: string | null,
  importId: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) => recordAudit(tx, { actorId, action, targetType: 'import', targetId: importId, ...more });

/** Locks an import at the version the person was looking at, for somebody who may take this step with it. */
async function lock(
  tx: Transaction,
  actor: Actor,
  needs: (source: Batch['source']) => Permission,
  input: z.infer<typeof target>,
  ...open: Batch['status'][]
) {
  const [batch] = await tx
    .select()
    .from(importBatch)
    .where(eq(importBatch.reference, input.reference))
    .for('update');
  if (!batch) throw new ImportError('not_open');
  authorise(actor, needs(batch.source));
  if (versionOf(batch) !== input.version) throw new ImportError('changed');
  if (!open.includes(batch.status)) throw new ImportError('not_open');
  return batch;
}
/** Always later than before, so that every other open screen becomes out of date. */
export const move = (
  tx: Transaction,
  batch: Batch,
  change: Partial<Pick<Batch, 'status' | 'problem'>>,
) =>
  tx
    .update(importBatch)
    .set({ ...change, updatedAt: new Date(Math.max(Date.now(), batch.updatedAt.getTime() + 1)) })
    .where(eq(importBatch.id, batch.id));

/** Starts an import from a file that this person has just uploaded. */
export async function startImport(db: Database, actor: Actor, input: unknown): Promise<string> {
  const named = z.object({ source: z.enum(importSources) }).safeParse(input);
  authorise(actor, prepares(named.data?.source ?? 'master_list'));
  const data = parse(
    z.object({
      file: z.uuid(),
      source: z.enum(importSources),
      versionLabel: words(1, 60),
      fileDate: z.iso.date(),
    }),
    input,
  );
  mustBeOpen(data.source);
  if (data.fileDate > today() || data.fileDate < '2000-01-01') throw new ImportError('future_date');
  const result = await db.transaction(async (tx) => {
    // One at a time, so that the same file cannot start twice.
    await tx.execute(sql`select pg_advisory_xact_lock(72419005)`);
    const [file] = await tx
      .select()
      .from(storedFile)
      .where(
        and(
          eq(storedFile.id, data.file),
          eq(storedFile.kind, isMoney(data.source) ? 'history_source' : 'import_source'),
          eq(storedFile.uploadedBy, actor.userId),
          isNull(storedFile.removedAt),
        ),
      );
    if (!file || (await tx.$count(importBatch, eq(importBatch.fileId, file.id))))
      throw new ImportError('invalid_file');
    const [same] = await tx
      .select({ reference: importBatch.reference })
      .from(importBatch)
      .where(
        and(
          eq(importBatch.source, data.source),
          eq(importBatch.fileSha256, file.sha256),
          ne(importBatch.status, 'cancelled'),
        ),
      );
    if (same) {
      await removeFile(tx, actor.userId, file.id, 'The same file is already imported');
      return { same: same.reference };
    }
    const [batch] = await tx
      .insert(importBatch)
      .values({
        reference: newReference('IMP'),
        source: data.source,
        fileId: file.id,
        fileSha256: file.sha256,
        versionLabel: data.versionLabel,
        fileDate: data.fileDate,
        uploadedBy: actor.userId,
        updatedAt: new Date(),
      })
      .returning();
    await audit(tx, actor.userId, batch!.id, 'import.started', {
      metadata: { source: data.source, fileDate: data.fileDate },
    });
    return { started: batch!.reference };
  });
  if (result.same) throw new ImportError('same_file', result.same);
  return result.started!;
}

/** The sheets of the January register have a title above their headings. */
const firstHeadings: Partial<Record<Batch['source'], string>> = {
  interim_renewals: 'Renewal reference',
  interim_payments: 'Payment number',
  interim_unmatched: 'Item number',
};

async function readSource(
  db: Executor,
  batch: Batch,
  storage: PrivateStorage = createStorage(getEnv()),
) {
  const [file] = await db.select().from(storedFile).where(eq(storedFile.id, batch.fileId));
  if (!file || file.scanStatus !== 'clean' || file.removedAt) return null;
  const bytes = await storage.get(file.storageKey);
  const text = bytes && readText(bytes);
  if (text === null) throw new JobError('file_missing');
  return readCsv(text, firstHeadings[batch.source]);
}

/** Saves which column holds what, and queues a dry run. Can be repeated until the import is approved. */
export async function matchColumns(
  db: Database,
  actor: Actor,
  input: unknown,
  storage?: PrivateStorage,
) {
  authoriseAny(actor);
  const data = parse(
    target
      .extend({
        dateFormat: z.enum(importDateFormats).optional(),
        positiveMeans: z.enum(balanceSigns).optional(),
        fileCurrency: z.string().max(10).optional(),
      })
      .loose(),
    input,
  );
  await db.transaction(async (tx) => {
    const batch = await lock(tx, actor, prepares, data, 'uploaded', 'failed', 'review');
    mustBeOpen(batch.source);
    const file = await readSource(tx, batch, storage);
    if (!file) throw new ImportError('file_not_ready');
    if (!file.ok) throw new ImportError('unreadable_file');
    const columns: Record<string, string> = {};
    for (const [field, rule] of Object.entries(importFields[batch.source])) {
      const heading = data[`column_${field}`];
      if (!heading && !rule.required) continue;
      if (typeof heading !== 'string' || !file.headings.includes(heading))
        throw new ImportError('columns_needed');
      columns[field] = heading;
    }
    const chosen = Object.values(columns);
    if (new Set(chosen).size !== chosen.length) throw new ImportError('columns_needed');
    // 03/04 means two different days, so a person says which.
    const dated = Object.entries(importFields[batch.source]).some(
      ([field, rule]) => rule.date && columns[field],
    );
    if (dated && !data.dateFormat) throw new ImportError('columns_needed');
    const balance = batch.source === 'opening_balance';
    if (balance && !data.positiveMeans) throw new ImportError('columns_needed');
    // Every amount in the register is in naira: its first page says so. Elsewhere a person says it.
    const currency = isInterim(batch.source)
      ? 'NGN'
      : isMoney(batch.source) && !columns.currency
        ? (data.fileCurrency ?? '').trim().toUpperCase()
        : null;
    if (currency !== null && !/^[A-Z]{3}$/.test(currency)) throw new ImportError('columns_needed');
    const stated = isMoney(batch.source) ? readStated(data) : [];
    const number = 1 + (await tx.$count(importCheck, eq(importCheck.importId, batch.id)));
    const [check] = await tx
      .insert(importCheck)
      .values({
        importId: batch.id,
        number,
        columns,
        ignored: file.headings.filter((heading) => !chosen.includes(heading)),
        dateFormat: data.dateFormat ?? 'ymd',
        positiveMeans: balance ? data.positiveMeans : null,
        currency,
        requestedBy: actor.userId,
      })
      .returning();
    if (stated.length)
      await tx.insert(importControl).values(stated.map((one) => ({ ...one, checkId: check!.id })));
    await move(tx, batch, { status: 'checking', problem: null });
    await enqueue(tx, 'import.run', { importId: batch.id }, check!.id);
    await audit(tx, actor.userId, batch.id, 'import.columns_matched', { metadata: { number } });
  });
}

/** What the owner of the source says it holds: rows and money for each currency. At least one is needed. */
function readStated(data: Record<string, unknown>) {
  const said = (name: string) => {
    const value = data[name];
    return typeof value === 'string' ? value.trim() : '';
  };
  const stated = Object.keys(data).flatMap((name) => {
    const currency = /^stated_rows_([A-Z]{3})$/.exec(name)?.[1];
    if (!currency) return [];
    const [rows, amount] = [said(name), said(`stated_amount_${currency}`)];
    if (!rows && !amount) return [];
    const amountMinor = readMoney(amount);
    if (!/^\d{1,5}$/.test(rows) || amountMinor === null) throw new ImportError('totals_needed');
    return [{ currency, rows: Number(rows), amountMinor }];
  });
  if (!stated.length) throw new ImportError('totals_needed');
  return stated;
}

/** Everyone the chapter knows, with only what a comparison needs. */
export async function knownMembers(db: Executor): Promise<KnownMember[]> {
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      email: member.contactEmail,
      accountEmail: user.email,
      chapterId: member.chapterId,
      chapterStatus: member.chapterStatus,
      userId: member.userId,
      phone: memberProfile.phone,
      hasCredential: sql<boolean>`exists (select 1 from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id}
        and ${affiliationClaim.credential} is not null)`,
      verifiedGlobalId: verifiedGlobalId.globalId,
      claimed: sql<
        (string | null)[] | null
      >`(select array_agg(${affiliationClaim.globalId}) from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id})`,
      inTerm: sql<boolean>`exists (select 1 from ${membershipTerm} where ${membershipTerm.memberId} = ${member.id}
        and ${today()}::date between ${membershipTerm.startsOn} and coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn}))`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .leftJoin(
      verifiedGlobalId,
      and(eq(verifiedGlobalId.memberId, member.id), isNull(verifiedGlobalId.endedAt)),
    )
    // A joined record is history. The record that was kept has its details.
    .leftJoin(memberMerge, eq(memberMerge.duplicateMemberId, member.id))
    .where(isNull(memberMerge.duplicateMemberId));
  const findings = await db
    .selectDistinctOn([globalStatusCheck.memberId], {
      memberId: globalStatusCheck.memberId,
      status: globalStatusCheck.status,
      validUntil: globalStatusCheck.validUntil,
      on: sql<string>`coalesce(${globalStatusCheck.reportDate}, (${globalStatusCheck.recordedAt} at time zone 'Africa/Lagos')::date)::text`,
    })
    .from(globalStatusCheck)
    // Something the person only claimed never outweighs a report.
    .where(inArray(globalStatusCheck.status, ['valid', 'expired', 'unclear']))
    .orderBy(globalStatusCheck.memberId, desc(globalStatusCheck.recordedAt));
  const latest = new Map(findings.map((row) => [row.memberId, row]));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    emails: [row.email, row.accountEmail],
    chapterId: row.chapterId,
    verifiedGlobalId: row.verifiedGlobalId,
    claimedGlobalIds: row.claimed ?? [],
    currentMember: row.chapterStatus === 'active' && row.inTerm,
    latest: latest.get(row.id) ?? null,
    phone: row.phone,
    hasCredential: row.hasCredential,
    hasAccount: row.userId !== null,
  }));
}

/** The dry run. Reads the file and writes proposals to the holding area. Safe to repeat. */
export function createImportRun(db: Database, storage: PrivateStorage) {
  return async ({ importId }: { importId: string }): Promise<string> =>
    db.transaction(async (tx) => {
      const [batch] = await tx
        .select()
        .from(importBatch)
        .where(eq(importBatch.id, importId))
        .for('update');
      if (batch?.status !== 'checking') return 'nothing_to_check';
      const check = (await latestCheck(tx, batch.id))!;
      const file = await readSource(tx, batch, storage);
      if (!file) throw new JobError('file_missing');
      if (!file.ok) {
        await move(tx, batch, { status: 'failed', problem: file.problem });
        await audit(tx, null, batch.id, 'import.failed', { metadata: { problem: file.problem } });
        return 'unreadable';
      }
      const { used, empty } = splitEmpty(
        batch.source,
        pickColumns(file.headings, file.rows, check.columns),
      );
      const context = await contextFor(tx, batch, check);
      const members = await knownMembers(tx);
      const readings = sortFile(batch.source, used, members, context);
      // Our own keys are random, so a rehearsal elsewhere could never give the same fingerprint with them.
      const names = new Map(members.map((one) => [one.id, one.chapterId ?? one.name]));
      const nameOf = (id: string | null) => id && names.get(id);
      await tx.insert(importReport).values({
        checkId: check.id,
        headingRow: file.headingRow,
        rows: readings.length,
        emptyRows: empty,
        resultSha256: fingerprint(
          readings.map((one) => [
            one.number,
            Object.entries(one.data).sort(),
            one.result,
            one.reasons,
            one.notes,
            nameOf(one.memberId),
            one.candidates
              .map((other) => [nameOf(other.memberId), [...other.reasons].sort()].flat().join(' '))
              .sort(),
          ]),
        ),
      });
      await saveTotals(
        tx,
        check.id,
        'file',
        sumUp(readings.flatMap((one) => moneyOf(batch.source, one.data, context) ?? [])),
      );
      for (let at = 0; at < readings.length; at += 500)
        await tx
          .insert(importRow)
          .values(
            readings
              .slice(at, at + 500)
              .map(({ number, ...row }) => ({ ...row, checkId: check.id, rowNumber: number })),
          );
      await move(tx, batch, { status: 'review' });
      await audit(tx, null, batch.id, 'import.checked', {
        metadata: { number: check.number, rows: readings.length },
      });
      // Membership hears about a money file only when it has to say who somebody is.
      const people = readings.some((one) => one.result === 'duplicate' || one.memberId);
      for (const to of new Set([
        batch.uploadedBy,
        ...(isMoney(batch.source) ? await financeDirectors(tx) : []),
        ...(!isMoney(batch.source) || (namesPeople.includes(batch.source) && people)
          ? await membershipTeam(tx, ['membership_director'])
          : []),
      ]))
        await queueMessage(tx, {
          kind: 'import.checked',
          to,
          about: ['import', batch.id],
          key: check.id,
        });
      return 'checked';
    });
}

async function financeDirectors(tx: Executor): Promise<string[]> {
  const rows = await tx
    .selectDistinct({ userId: roleAssignment.userId })
    .from(roleAssignment)
    .where(
      and(
        eq(roleAssignment.role, 'finance_director'),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.startsAt} <= now() and (${roleAssignment.endsAt} is null or ${roleAssignment.endsAt} > now())`,
      ),
    );
  return rows.map((row) => row.userId);
}

/** The parts of a reading that an approval relies on. */
const essence = ({ number, result, reasons, memberId, candidates }: Reading) =>
  JSON.stringify([
    number,
    result,
    reasons,
    memberId,
    candidates.map((one) => [one.memberId, [...one.reasons].sort()]),
  ]);

/** Sorts the rows again. If anything about the people or the money has changed since the check, nothing goes on. */
export function assertCurrent(
  source: Batch['source'],
  rows: readonly (typeof importRow.$inferSelect)[],
  members: readonly KnownMember[],
  context: Context,
) {
  const again = sortFile(
    source,
    rows.map((row) => ({
      number: row.rowNumber,
      data: row.data,
      broken: stillBroken(row.reasons),
    })),
    members,
    context,
  );
  if (again.some((reading, index) => essence(reading) !== essence(asReading(rows[index]!))))
    throw new ImportError('out_of_date');
}

/** Records what a reviewer says about one row. Saying who a person is needs the Director. */
export async function decideRow(db: Database, actor: Actor, input: unknown) {
  authoriseAny(actor);
  const data = parse(
    target.extend({
      row: z.uuid(),
      // One field: the decision, and for the same person also who.
      choice: z.string().transform((value, ctx) => {
        const [decision, memberId = null] = value.split(':');
        const known = importDecisions.find((name) => name === decision);
        if (known && (known === 'same_person') === z.uuid().safeParse(memberId).success)
          return { decision: known, memberId };
        ctx.addIssue({ code: 'custom', message: 'unknown choice' });
        return z.NEVER;
      }),
      reason,
    }),
    input,
  );
  const { decision, memberId } = data.choice;
  await db.transaction(async (tx) => {
    // Who a person is, is for the Membership Director to say, in a file with money as well.
    const needs = decision === 'leave_out' ? prepares : (): Permission => 'import:approve';
    const batch = await lock(tx, actor, needs, data, 'review');
    mustBeOpen(batch.source);
    if (decision !== 'leave_out' && batch.uploadedBy === actor.userId)
      throw new ImportError('own_file');
    const check = (await latestCheck(tx, batch.id))!;
    const [row] = await tx
      .select()
      .from(importRow)
      .where(and(eq(importRow.id, data.row), eq(importRow.checkId, check.id)));
    if (!row) throw new ImportError('not_possible');
    const choices = choicesFor(batch.source, asReading(row), await idsOf(tx, [row]));
    const allowed = {
      leave_out: choices.leaveOut,
      new_person: choices.newPerson,
      same_person: choices.samePerson.includes(memberId ?? ''),
    }[decision];
    if (!allowed) throw new ImportError('not_possible');
    await tx.insert(importRowDecision).values({
      rowId: row.id,
      decision,
      memberId,
      reason: data.reason,
      decidedBy: actor.userId,
      decidedAt: new Date(),
    });
    await move(tx, batch, {});
    await audit(tx, actor.userId, batch.id, 'import.row_decided', {
      reason: data.reason,
      metadata: { row: row.rowNumber, decision, memberId },
    });
  });
}

/** The IDs that the people suggested for these rows already hold. */
async function idsOf(db: Executor, rows: readonly Pick<Reading, 'memberId' | 'candidates'>[]) {
  const ids = [
    ...new Set(
      rows.flatMap((row) => [row.memberId ?? [], row.candidates.map((one) => one.memberId)].flat()),
    ),
  ];
  const people = ids.length
    ? await db
        .select({
          id: member.id,
          name: member.fullName,
          email: member.contactEmail,
          chapterId: member.chapterId,
          chapterStatus: member.chapterStatus,
          hasAccount: sql<boolean>`${member.userId} is not null`,
          verifiedGlobalId: verifiedGlobalId.globalId,
        })
        .from(member)
        .leftJoin(
          verifiedGlobalId,
          and(eq(verifiedGlobalId.memberId, member.id), isNull(verifiedGlobalId.endedAt)),
        )
        .where(inArray(member.id, ids))
    : [];
  return new Map(people.map((person) => [person.id, person]));
}

type Outcome = Plan;

/**
 * Approves an import and applies it, all or nothing. Every row is sorted again first: if anything about
 * the people concerned has changed since the check, nothing happens and a new check is needed.
 */
export async function approveImport(db: Database, actor: Actor, input: unknown) {
  if (!holds(actor, 'import:approve')) authorise(actor, 'history:approve');
  const data = parse(target.extend({ reason }), input);
  if (!recentlyConfirmed(actor)) throw new ImportError('confirmation_needed');
  await db.transaction(async (tx) => {
    // One import at a time.
    await tx.execute(sql`select pg_advisory_xact_lock(72419005)`);
    const batch = await lock(tx, actor, approves, data, 'review');
    mustBeOpen(batch.source);
    if (batch.uploadedBy === actor.userId) throw new ImportError('own_file');
    if (isInterim(batch.source)) throw new ImportError('later_step');
    if (migrationLocked(batch.source)) throw new ImportError('needs_migration');
    const check = (await latestCheck(tx, batch.id))!;
    const rows = await tx
      .select()
      .from(importRow)
      .where(eq(importRow.checkId, check.id))
      .orderBy(asc(importRow.rowNumber));
    const members = await knownMembers(tx);
    const context = await contextFor(tx, batch, check);
    assertCurrent(batch.source, rows, members, context);
    const money = isMoney(batch.source) ? await reconcile(tx, batch, check) : null;
    if (money && !money.agrees && !money.explanation)
      throw new ImportError('difference_unexplained');
    const before = await earlierTotals(tx, batch.source);

    const [commit] = await tx
      .insert(importCommit)
      .values({
        importId: batch.id,
        checkId: check.id,
        reason: data.reason,
        approvedBy: actor.userId,
        approvedAt: new Date(),
      })
      .returning();
    const decisions = new Map(
      (await latestDecisions(tx, check.id)).map((entry) => [entry.rowId, entry]),
    );
    const [own] = await tx
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, actor.userId));
    // What the portal already holds counts too: a person's decision may point at somebody with the same payment.
    const touched = new Set<string>([
      ...(context.earlier ?? []).map((one) =>
        [one.memberId, one.paidOn, one.currency, one.amountMinor].join(' '),
      ),
      ...(context.balances ?? []).map((one) => [one.memberId, one.asAt, one.currency].join(' ')),
    ]);
    const markOf = (memberId: string, row: typeof importRow.$inferSelect) => {
      const { currency, amountMinor } = moneyOf(batch.source, row.data, context)!;
      return batch.source === 'opening_balance'
        ? [memberId, batch.fileDate, currency].join(' ')
        : [memberId, readDate(row.data.paidOn!, check.dateFormat), currency, amountMinor].join(' ');
    };
    const people = new Map(members.map((one) => [one.id, one]));
    const outcomes: (Outcome & { rowId: string })[] = [];
    for (const row of rows) {
      const said = decisions.get(row.id);
      const outcome = planRow(batch.source, row, said);
      if (outcome.memberId && outcome.outcome !== 'left_out' && outcome.outcome !== 'no_change') {
        // Nobody confirms their own record, even inside a file.
        if (outcome.memberId === own?.id) {
          // The totals were agreed with this row in them, so it cannot quietly stay behind.
          if (money) throw new ImportError('own_record');
          outcomes.push({
            rowId: row.id,
            outcome: 'left_out',
            why: 'own_record',
            memberId: own.id,
          });
          continue;
        }
        // One person may have many payments, but every other row changes a record once.
        const mark = money ? markOf(outcome.memberId, row) : outcome.memberId;
        if (touched.has(mark))
          throw new ImportError(money ? 'same_payment_twice' : 'same_member_twice');
        touched.add(mark);
      }
      if (outcome.outcome === 'payment_recorded' || outcome.outcome === 'balance_recorded') {
        const { currency, amountMinor } = moneyOf(batch.source, row.data, context)!;
        const record = { memberId: outcome.memberId!, amountMinor, currency, rowId: row.id };
        if (outcome.outcome === 'balance_recorded')
          await tx.insert(openingBalance).values({ ...record, asAt: batch.fileDate });
        else
          await tx.insert(earlierPayment).values({
            ...record,
            sourceReference: referenceKey(row.data.sourceReference!),
            paidOn: readDate(row.data.paidOn!, check.dateFormat)!,
            receiptNumber: row.data.receiptNumber || null,
            payerName: row.data.payerName || null,
            purpose: row.data.purpose || null,
          });
        outcomes.push({ ...outcome, rowId: row.id });
        continue;
      }
      if (outcome.outcome === 'details_added') {
        const known = people.get(outcome.memberId!)!;
        const { fills } = compareForm(row.data, known);
        // Somebody may have been chosen by hand who needs nothing, or who has signed in since.
        if (!fills.length || known.hasAccount) {
          outcomes.push(
            known.hasAccount
              ? { rowId: row.id, outcome: 'left_out', why: 'has_account', memberId: known.id }
              : { rowId: row.id, outcome: 'no_change', memberId: known.id },
          );
          continue;
        }
        await fillDetails(tx, known.id, row.data, fills);
        outcomes.push({ ...outcome, rowId: row.id });
        continue;
      }
      const memberId = await apply(tx, actor, batch, check, row, outcome, said?.reason);
      outcomes.push({ ...outcome, memberId, rowId: row.id });
    }
    for (let at = 0; at < outcomes.length; at += 500)
      await tx
        .insert(importRowOutcome)
        .values(outcomes.slice(at, at + 500).map((entry) => ({ ...entry, commitId: commit!.id })));
    if (money) {
      const after = await earlierTotals(tx, batch.source);
      assertExact(before, money.addingByPeriod, after);
      await saveTotals(tx, check.id, 'before', before);
      await saveTotals(tx, check.id, 'added', money.addingByPeriod);
      await saveTotals(tx, check.id, 'after', after);
    }
    await move(tx, batch, { status: 'committed' });
    await audit(tx, actor.userId, batch.id, 'import.committed', {
      reason: data.reason,
      metadata: Object.fromEntries(
        importOutcomes.map((name) => [
          name,
          outcomes.filter(({ outcome }) => outcome === name).length,
        ]),
      ),
    });
  });
}

/** Fills what is empty, and never replaces anything. A Global ID or credential on an old form is only a claim. */
async function fillDetails(
  tx: Transaction,
  memberId: string,
  data: Record<string, string>,
  fills: readonly string[],
) {
  const has = (name: string) => fills.includes(name);
  if (has('fills_email'))
    await tx
      .update(member)
      .set({ contactEmail: data.email!.toLowerCase(), updatedAt: new Date() })
      .where(and(eq(member.id, memberId), isNull(member.contactEmail)));
  if (has('fills_phone'))
    await tx
      .insert(memberProfile)
      .values({ memberId, phone: readPhone(data.phone!) })
      .onConflictDoUpdate({
        target: memberProfile.memberId,
        set: { phone: readPhone(data.phone!), updatedAt: new Date() },
        setWhere: isNull(memberProfile.phone),
      });
  if (has('fills_global_id') || has('fills_credential'))
    await tx.insert(affiliationClaim).values({
      memberId,
      globalId: has('fills_global_id') ? globalKey(data.globalId!) : null,
      credential: has('fills_credential') ? data.credential! : null,
    });
}

/** Writes the change for one row and returns the member it concerns. */
async function apply(
  tx: Transaction,
  actor: Actor,
  batch: Batch,
  check: typeof importCheck.$inferSelect,
  row: typeof importRow.$inferSelect,
  { outcome, memberId = null }: Outcome,
  said?: string,
): Promise<string | null> {
  const { data } = row;
  const from = `${batch.source === 'master_list' ? 'Chapter Master List' : 'ICF Global report'} ${batch.reference}`;
  /** What the list says about ICF Global is a claim until a report or a person confirms it. */
  const claim = async (id: string) => {
    const globalId = data.globalId ? globalKey(data.globalId) : null;
    const [same] = await tx
      .select({ id: affiliationClaim.id })
      .from(affiliationClaim)
      .where(and(eq(affiliationClaim.memberId, id), eq(affiliationClaim.globalId, globalId ?? '')));
    if ((globalId && !same) || data.credential)
      await tx
        .insert(affiliationClaim)
        .values({ memberId: id, globalId, credential: data.credential || null });
  };

  if (outcome === 'member_created') {
    const [created] = await tx
      .insert(member)
      .values({
        chapterId: data.chapterId!,
        fullName: data.fullName!,
        contactEmail: data.email ? data.email.toLowerCase() : null,
      })
      .returning({ id: member.id });
    // Pending, whatever the list says: which status an imported member gets is not decided (D03, D28).
    await tx.insert(chapterStatusChange).values({
      memberId: created!.id,
      toStatus: 'pending',
      reason: `Added from the ${from}`,
      actorId: actor.userId,
    });
    await claim(created!.id);
    return created!.id;
  }
  if (outcome === 'chapter_id_added') {
    await tx
      .update(member)
      .set({ chapterId: data.chapterId!, updatedAt: new Date() })
      .where(and(eq(member.id, memberId!), isNull(member.chapterId)));
    await claim(memberId!);
  }
  if (outcome === 'global_id_linked')
    await tx.insert(verifiedGlobalId).values({
      memberId: memberId!,
      globalId: globalKey(data.globalId!),
      evidence: `${from}, row ${row.rowNumber}. ${said}`,
      verifiedBy: actor.userId,
    });
  if (outcome === 'global_id_linked' || outcome === 'status_recorded') {
    const finding = readGlobalStatus(data, batch.fileDate, check.dateFormat)!;
    const [newer] = await tx
      .select({ id: globalStatusCheck.id })
      .from(globalStatusCheck)
      .where(
        and(
          eq(globalStatusCheck.memberId, memberId!),
          sql`coalesce(${globalStatusCheck.reportDate}, (${globalStatusCheck.recordedAt} at time zone 'Africa/Lagos')::date) > ${batch.fileDate}::date`,
          inArray(globalStatusCheck.status, ['valid', 'expired', 'unclear']),
        ),
      )
      .limit(1);
    // An older report may prove who someone is, but not what their status is now.
    if (!newer)
      await tx.insert(globalStatusCheck).values({
        memberId: memberId!,
        ...finding,
        source: from,
        reportDate: batch.fileDate,
        recordedBy: actor.userId,
      });
  }
  return memberId;
}

/** Closes an import before it is approved. Nothing in it was ever applied. */
export async function cancelImport(db: Database, actor: Actor, input: unknown) {
  authoriseAny(actor);
  const data = parse(target.extend({ reason }), input);
  await db.transaction(async (tx) => {
    const batch = await lock(tx, actor, prepares, data, 'uploaded', 'failed', 'review');
    await move(tx, batch, { status: 'cancelled', problem: null });
    await removeFile(tx, actor.userId, batch.fileId, 'The import was cancelled');
    await audit(tx, actor.userId, batch.id, 'import.cancelled', { reason: data.reason });
  });
}

/** Records why the stated totals, the file and what goes in differ. It covers this difference and no other. */
export async function explainDifference(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'history:prepare');
  const data = parse(target.extend({ reason: words(10, 1000) }), input);
  await db.transaction(async (tx) => {
    const batch = await lock(tx, actor, prepares, data, 'review');
    mustBeOpen(batch.source);
    if (!isMoney(batch.source)) throw new ImportError('nothing_to_explain');
    const check = (await latestCheck(tx, batch.id))!;
    const { agrees, difference } = await reconcile(tx, batch, check);
    if (agrees) throw new ImportError('nothing_to_explain');
    await tx.insert(importExplanation).values({
      checkId: check.id,
      difference,
      reason: data.reason,
      explainedBy: actor.userId,
      explainedAt: new Date(),
    });
    await move(tx, batch, {});
    await audit(tx, actor.userId, batch.id, 'import.difference_explained', {
      reason: data.reason,
    });
  });
}

export const importSourceNames = {
  master_list: 'Chapter Master List',
  global_report: 'ICF Global report',
  historic_form: 'Old membership forms',
  payment_history: 'Earlier payments',
  opening_balance: 'Opening balances',
  interim_renewals: 'January register: Renewals',
  interim_payments: 'January register: Payments',
  interim_unmatched: 'January register: Unmatched',
} as const satisfies Record<Batch['source'], string>;
/** The files each workspace may add. */
export const sourcesFor = (area: 'membership' | 'finance') =>
  importSources.filter((source) => isMoney(source) === (area === 'finance') && isOpen(source));
export const importStatusNames = {
  uploaded: 'Choose columns',
  checking: 'Being checked',
  failed: 'Cannot be read',
  review: 'In review',
  committed: 'Committed',
  cancelled: 'Cancelled',
} as const satisfies Record<Batch['status'], string>;
/** The files each workspace sees. Membership also sees money files with people to name. */
const shownIn = (area: 'membership' | 'finance') =>
  importSources.filter((one) =>
    area === 'finance' ? isMoney(one) : !isMoney(one) || namesPeople.includes(one),
  );
const filtersOf = (area: 'membership' | 'finance'): readonly string[] => [
  ...shownIn(area).map((one) => importSourceNames[one]),
  ...Object.values(importStatusNames),
];
export const importFilters = { membership: filtersOf('membership'), finance: filtersOf('finance') };
export const importPageSize = 25;

export async function listImports(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
  area: 'membership' | 'finance' = 'membership',
) {
  authorise(actor, area === 'finance' ? 'history:prepare' : 'import:prepare');
  const keyOf = (names: Record<string, string>) =>
    Object.keys(names).find((key) => names[key] === status);
  const source = keyOf(importSourceNames) as Batch['source'] | undefined;
  const state = keyOf(importStatusNames) as Batch['status'] | undefined;
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    inArray(importBatch.source, shownIn(area)),
    source && eq(importBatch.source, source),
    state && eq(importBatch.status, state),
    q
      ? or(
          sql`${importBatch.reference} ilike ${text}`,
          sql`${importBatch.versionLabel} ilike ${text}`,
        )
      : undefined,
  );
  const rows = await db
    .select({
      reference: importBatch.reference,
      source: importBatch.source,
      versionLabel: importBatch.versionLabel,
      fileDate: importBatch.fileDate,
      status: importBatch.status,
      by: user.name,
      createdAt: importBatch.createdAt,
    })
    .from(importBatch)
    .innerJoin(user, eq(user.id, importBatch.uploadedBy))
    .where(wanted)
    .orderBy(desc(importBatch.createdAt), asc(importBatch.id))
    .limit(importPageSize)
    .offset((page - 1) * importPageSize);
  return { rows, total: await db.$count(importBatch, wanted) };
}

/** Lists of rows a reviewer can open. The last one crosses the results. */
export const rowLists = [...importResults, 'no_chapter_membership'] as const;
export type RowList = (typeof rowLists)[number];
const exports = (source: Batch['source']): Permission =>
  isMoney(source) ? 'history:approve' : 'import:export';
const inList = (list: RowList) =>
  list === 'no_chapter_membership'
    ? sql`${importRow.notes} ? 'no_chapter_membership'`
    : eq(importRow.result, list);

/** One import, with its totals and one page of one list of rows. Null when it does not exist. */
export async function getImport(
  db: Database,
  actor: Actor,
  { reference, list, page }: { reference: string; list: RowList | ''; page: number },
  storage?: PrivateStorage,
) {
  authoriseAny(actor);
  const [found] = await db
    .select({
      batch: importBatch,
      by: user.name,
      file: {
        id: storedFile.id,
        name: storedFile.originalName,
        status: storedFile.scanStatus,
        refusal: storedFile.refusal,
        removedAt: storedFile.removedAt,
      },
    })
    .from(importBatch)
    .innerJoin(user, eq(user.id, importBatch.uploadedBy))
    .innerJoin(storedFile, eq(storedFile.id, importBatch.fileId))
    .where(eq(importBatch.reference, reference));
  if (!found) return null;
  if (!maySee(actor, found.batch.source)) throw new ImportError('not_allowed');
  const { batch } = found;
  /** False for Membership looking at a file with money: it sees the people and none of the amounts. */
  const whole = holds(actor, prepares(batch.source));
  const canMatch = whole && ['uploaded', 'failed', 'review'].includes(batch.status);
  const source = canMatch ? await readSource(db, batch, storage).catch(() => null) : null;
  const check = await latestCheck(db, batch.id);
  const checked = check && ['review', 'committed', 'cancelled'].includes(batch.status);

  const approver = alias(user, 'approver');
  const [approval] = await db
    .select({ reason: importCommit.reason, at: importCommit.approvedAt, by: approver.name })
    .from(importCommit)
    .innerJoin(approver, eq(approver.id, importCommit.approvedBy))
    .where(eq(importCommit.importId, batch.id));
  const totals = checked ? await totalsOf(db, batch, check.id) : null;
  const shown = checked && list ? and(eq(importRow.checkId, check.id), inList(list)) : undefined;
  const rows = shown
    ? await db
        .select()
        .from(importRow)
        .where(shown)
        .orderBy(asc(importRow.rowNumber))
        .limit(importPageSize)
        .offset((page - 1) * importPageSize)
    : [];
  const decisions = rows.length && check ? await latestDecisions(db, check.id) : [];
  const people = await idsOf(db, [...rows, ...decisions.map((d) => ({ ...d, candidates: [] }))]);
  const mayDecide = holds(actor, 'import:approve') && batch.uploadedBy !== actor.userId;
  const [report] = checked
    ? await db.select().from(importReport).where(eq(importReport.checkId, check.id))
    : [];
  const money = checked && whole && isMoney(batch.source) ? await moneyOfImport() : null;
  const fields = importFields[batch.source];

  return {
    ...batch,
    version: versionOf(batch),
    by: found.by,
    file: found.file,
    columns: check?.columns ?? null,
    ignored: check?.ignored ?? [],
    dateFormat: check?.dateFormat ?? null,
    matching:
      canMatch && source?.ok
        ? {
            headings: source.headings.map((heading, at) => ({
              heading,
              // One value from the file, so that a person can tell the columns apart.
              example: source.rows.find((row) => row.cells[at])?.cells[at]?.slice(0, 40) ?? '',
            })),
            fields: Object.entries(fields).map(([name, rule]) => ({
              name,
              label: rule.label,
              required: rule.required === true,
              chosen: check?.columns[name] ?? (check ? '' : guessColumn(rule, source.headings)),
            })),
          }
        : null,
    unreadable: source && !source.ok ? source.problem : null,
    totals,
    approval: approval ?? null,
    list,
    listTotal: shown ? await db.$count(importRow, shown) : 0,
    rows: rows.map((row) => {
      const choices = choicesFor(batch.source, asReading(row), people);
      return {
        id: row.id,
        number: row.rowNumber,
        data: whole
          ? row.data
          : Object.fromEntries(
              Object.entries(row.data).filter(([field]) => personFields.includes(field)),
            ),
        result: row.result,
        reasons: row.reasons,
        notes: row.notes,
        matched: row.memberId ? (people.get(row.memberId) ?? null) : null,
        candidates: row.candidates.map((one) => ({ ...one, person: people.get(one.memberId)! })),
        decision: withPerson(decisions.find((entry) => entry.rowId === row.id)),
        choices:
          batch.status !== 'review'
            ? null
            : {
                newPerson: mayDecide && choices.newPerson,
                samePerson: mayDecide ? choices.samePerson : [],
                leaveOut: whole && choices.leaveOut,
              },
      };
    }),
    ownFile: batch.uploadedBy === actor.userId,
    canApprove: holds(actor, approves(batch.source)),
    canExport: holds(actor, exports(batch.source)) && Boolean(checked),
    locked: migrationLocked(batch.source),
    open: isOpen(batch.source),
    whole,
    isMoney: isMoney(batch.source),
    isInterim: isInterim(batch.source),
    needsDates: Object.values(fields).some((rule) => rule.date),
    positiveMeans: check?.positiveMeans ?? null,
    currency: check?.currency ?? null,
    report: report ?? null,
    money,
  };

  async function moneyOfImport() {
    const stages = await db
      .select()
      .from(importTotal)
      .where(eq(importTotal.checkId, check!.id))
      .orderBy(asc(importTotal.period), asc(importTotal.currency));
    const at = (stage: (typeof stages)[number]['stage']) =>
      stages.filter((row) => row.stage === stage);
    const committed = batch.status === 'committed';
    return {
      ...(await reconcile(db, batch, check!)),
      before: committed ? at('before') : await earlierTotals(db, batch.source),
      added: committed ? at('added') : null,
      after: committed ? at('after') : null,
    };
  }

  function withPerson(entry: (typeof decisions)[number] | undefined) {
    if (!entry) return null;
    return { ...entry, person: entry.memberId ? (people.get(entry.memberId)?.name ?? null) : null };
  }
}

/** What can happen to a row of each file. */
const lists = [
  'member_created',
  'chapter_id_added',
  'global_id_linked',
  'status_recorded',
] as const;
const possible: Record<Batch['source'], readonly ImportOutcome[]> = {
  master_list: lists,
  global_report: lists,
  historic_form: ['details_added'],
  payment_history: ['payment_recorded'],
  opening_balance: ['balance_recorded'],
  interim_renewals: ['renewal_recorded'],
  interim_payments: ['payment_recorded'],
  interim_unmatched: ['unmatched_listed'],
};

/** Counts that must add up to the rows in the file. */
async function totalsOf(db: Database, batch: Batch, checkId: string) {
  const [results, outcomes, [unpaid], [undecided], missing] = await Promise.all([
    db
      .select({ name: importRow.result, n: count() })
      .from(importRow)
      .where(eq(importRow.checkId, checkId))
      .groupBy(importRow.result),
    db
      .select({ name: importRowOutcome.outcome, n: count() })
      .from(importRowOutcome)
      .innerJoin(importRow, eq(importRow.id, importRowOutcome.rowId))
      .where(eq(importRow.checkId, checkId))
      .groupBy(importRowOutcome.outcome),
    db
      .select({ n: count() })
      .from(importRow)
      .where(and(eq(importRow.checkId, checkId), inList('no_chapter_membership'))),
    db
      .select({ n: count() })
      .from(importRow)
      .where(
        and(
          eq(importRow.checkId, checkId),
          eq(importRow.result, 'duplicate'),
          sql`not exists (select 1 from ${importRowDecision} where ${importRowDecision.rowId} = ${importRow.id})`,
        ),
      ),
    batch.source === 'global_report'
      ? db
          .select({ n: count() })
          .from(verifiedGlobalId)
          .where(
            and(
              isNull(verifiedGlobalId.endedAt),
              sql`not exists (select 1 from ${importRow} where ${importRow.checkId} = ${checkId}
                and upper(${importRow.data}->>'globalId') = ${verifiedGlobalId.globalId})`,
            ),
          )
      : null,
  ]);
  const byName = <T extends string>(names: readonly T[], rows: { name: T; n: number }[]) =>
    names.map((name) => ({ name, count: Number(rows.find((row) => row.name === name)?.n ?? 0) }));
  const perResult = byName(importResults, results);
  return {
    rows: perResult.reduce((sum, { count: n }) => sum + n, 0),
    results: perResult,
    outcomes: outcomes.length
      ? byName([...possible[batch.source], 'no_change' as const, 'left_out' as const], outcomes)
      : null,
    withoutChapterMembership: Number(unpaid!.n),
    undecided: Number(undecided!.n),
    /** Members with a verified Global ID who are not in this report. Nothing is changed for them. */
    missingFromReport: missing ? Number(missing[0]!.n) : null,
  };
}

/**
 * The column matching and what happened to every row, as a CSV file. It holds row numbers and Chapter IDs,
 * and never names or email addresses.
 */
export async function exportImport(db: Database, actor: Actor, input: unknown) {
  if (!holds(actor, 'import:export')) authorise(actor, 'history:approve');
  const data = parse(z.object({ reference: z.string().max(40), reason }), input);
  if (!recentlyConfirmed(actor)) throw new ImportError('confirmation_needed');
  return db.transaction(async (tx) => {
    const [batch] = await tx
      .select()
      .from(importBatch)
      .where(eq(importBatch.reference, data.reference));
    if (batch) authorise(actor, exports(batch.source));
    const check = batch && (await latestCheck(tx, batch.id));
    if (!check || !['review', 'committed', 'cancelled'].includes(batch.status))
      throw new ImportError('not_open');
    const approver = alias(user, 'approver');
    const [approval] = await tx
      .select({ reason: importCommit.reason, at: importCommit.approvedAt, by: approver.name })
      .from(importCommit)
      .innerJoin(approver, eq(approver.id, importCommit.approvedBy))
      .where(eq(importCommit.importId, batch.id));
    const decisions = new Map(
      (await latestDecisions(tx, check.id)).map((entry) => [entry.rowId, entry]),
    );
    const rows = await exportRows(
      tx,
      actor,
      {
        name: 'import_log',
        permission: exports(batch.source),
        reason: data.reason,
        filter: { import: batch.reference },
      },
      () =>
        tx
          .select({
            id: importRow.id,
            number: importRow.rowNumber,
            result: importRow.result,
            reasons: importRow.reasons,
            notes: importRow.notes,
            outcome: importRowOutcome.outcome,
            why: importRowOutcome.why,
            chapterId: member.chapterId,
          })
          .from(importRow)
          .leftJoin(importRowOutcome, eq(importRowOutcome.rowId, importRow.id))
          .leftJoin(member, eq(member.id, importRowOutcome.memberId))
          .where(eq(importRow.checkId, check.id))
          .orderBy(asc(importRow.rowNumber)),
    );
    const fields = importFields[batch.source];
    const [report] = await tx.select().from(importReport).where(eq(importReport.checkId, check.id));
    const money = isMoney(batch.source) ? await reconcile(tx, batch, check) : null;
    const stages = await tx
      .select()
      .from(importTotal)
      .where(eq(importTotal.checkId, check.id))
      .orderBy(asc(importTotal.stage), asc(importTotal.period), asc(importTotal.currency));
    return {
      name: `${batch.reference}.csv`,
      body: writeCsv([
        ['Import', batch.reference],
        ['File', importSourceNames[batch.source]],
        ['Version', batch.versionLabel],
        ['File date', batch.fileDate],
        ['File fingerprint (SHA-256)', batch.fileSha256],
        ['Status', importStatusNames[batch.status]],
        ['Check number', check.number],
        ['Date order', check.dateFormat],
        ['Rows', rows.length],
        ...(report
          ? [
              ['Rows with only a printed number', report.emptyRows],
              ['Result fingerprint (SHA-256)', report.resultSha256],
            ]
          : []),
        ...(approval
          ? [
              ['Approved by', approval.by],
              ['Approved at (UTC)', approval.at.toISOString()],
              ['Approval reason', approval.reason],
            ]
          : [['Approved by', 'Not approved']]),
        ...(money
          ? [
              [],
              ['Money', 'Currency', 'Rows', 'Amount'],
              ...(
                [
                  ['Stated by the owner of the file', money.stated],
                  ['Read from the file', money.read],
                  ['Added, or ready to be', money.adding],
                  ['Already held', money.already],
                  ['Waiting', money.waiting],
                ] as const
              ).flatMap(([name, sums]) =>
                sums.map((sum) => [name, sum.currency, sum.rows, sum.amountMinor]),
              ),
              ['Rows without a plain amount', '', money.unreadable],
              ['Agrees', money.agrees ? 'Yes' : 'No'],
              ...(money.explanation
                ? [
                    ['Difference explained by', money.explanation.by],
                    ['Explanation', money.explanation.reason],
                  ]
                : []),
              [],
              ['Totals by year', 'Year', 'Currency', 'Rows', 'Amount'],
              ...stages.map((one) => [
                one.stage,
                one.period,
                one.currency,
                one.rows,
                one.amountMinor,
              ]),
            ]
          : []),
        [],
        ['Field', 'Column in the file'],
        ...Object.entries(fields).map(([name, rule]) => [
          rule.label,
          check.columns[name] ?? 'Not used',
        ]),
        ...check.ignored.map((heading) => ['Ignored', heading]),
        [],
        [
          'Row',
          'Result',
          'Reasons',
          'Notes',
          'Decision',
          'Decided by',
          'Decision reason',
          'Outcome',
          'Why left out',
          'Chapter ID',
        ],
        ...rows.map((row) => {
          const said = decisions.get(row.id);
          return [
            row.number,
            row.result,
            row.reasons.join(' '),
            row.notes.join(' '),
            said?.decision ?? '',
            said?.by ?? '',
            said?.reason ?? '',
            row.outcome ?? '',
            row.why ?? '',
            row.chapterId ?? '',
          ];
        }),
      ]),
    };
  });
}
