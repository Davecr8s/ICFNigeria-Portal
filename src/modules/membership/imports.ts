import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { exportRows } from '@/platform/audit/export';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  chapterStatusChange,
  globalStatusCheck,
  importBatch,
  importCheck,
  importCommit,
  importDateFormats,
  importDecisions,
  importOutcomes,
  importResults,
  importRow,
  importRowDecision,
  importRowOutcome,
  importSources,
  member,
  memberMerge,
  membershipTerm,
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
  pickColumns,
  readGlobalStatus,
  sortRows,
  stillBroken,
  type KnownMember,
  type Reading,
} from './import-rows';
import { today } from './review';

export type ImportProblem =
  | 'not_allowed'
  | 'closed'
  | 'invalid_input'
  | 'future_date'
  | 'invalid_file'
  | 'file_not_ready'
  | 'unreadable_file'
  | 'same_file'
  | 'columns_needed'
  | 'not_open'
  | 'changed'
  | 'own_file'
  | 'not_possible'
  | 'confirmation_needed'
  | 'needs_migration'
  | 'out_of_date'
  | 'same_member_twice';
/** A business refusal, named so that pages can explain it. */
export class ImportError extends Error {
  constructor(
    readonly code: ImportProblem,
    /** The other import, for `same_file`. */
    readonly reference?: string,
  ) {
    super(code);
  }
}

type Batch = typeof importBatch.$inferSelect;
export type ImportOutcome = (typeof importOutcomes)[number];

export const importsOpen = () => getEnv().IMPORTS_MODE === 'open';
/** Real members enter the portal only in the authorised migration (P38). Until then this stays shut. */
export const masterListLocked = () => getEnv().APP_ENV === 'production';

/** Every command and query checks for itself, whatever the page has already checked. */
function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new ImportError('not_allowed');
}
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ImportError('invalid_input');
  return result.data;
}
function mustBeOpen() {
  if (!importsOpen()) throw new ImportError('closed');
}
const words = (least: number, most: number) =>
  z.string().transform(tidy).pipe(z.string().min(least).max(most));
const reason = words(5, 1000);
const target = z.object({ reference: z.string().max(40), version: z.string().max(20) });

const audit = (
  tx: Transaction,
  actorId: string | null,
  importId: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) => recordAudit(tx, { actorId, action, targetType: 'import', targetId: importId, ...more });

/** Locks an import at the version the person was looking at. */
async function lock(tx: Transaction, input: z.infer<typeof target>, ...open: Batch['status'][]) {
  const [batch] = await tx
    .select()
    .from(importBatch)
    .where(eq(importBatch.reference, input.reference))
    .for('update');
  if (!batch) throw new ImportError('not_open');
  if (versionOf(batch) !== input.version) throw new ImportError('changed');
  if (!open.includes(batch.status)) throw new ImportError('not_open');
  return batch;
}
/** Always later than before, so that every other open screen becomes out of date. */
const move = (tx: Transaction, batch: Batch, change: Partial<Pick<Batch, 'status' | 'problem'>>) =>
  tx
    .update(importBatch)
    .set({ ...change, updatedAt: new Date(Math.max(Date.now(), batch.updatedAt.getTime() + 1)) })
    .where(eq(importBatch.id, batch.id));

/** Starts an import from a file that this person has just uploaded. */
export async function startImport(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'import:prepare');
  mustBeOpen();
  const data = parse(
    z.object({
      file: z.uuid(),
      source: z.enum(importSources),
      versionLabel: words(1, 60),
      fileDate: z.iso.date(),
    }),
    input,
  );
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
          eq(storedFile.kind, 'import_source'),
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
  return readCsv(text);
}

/** Saves which column holds what, and queues a dry run. Can be repeated until the import is approved. */
export async function matchColumns(
  db: Database,
  actor: Actor,
  input: unknown,
  storage?: PrivateStorage,
) {
  authorise(actor, 'import:prepare');
  mustBeOpen();
  const data = parse(
    target.extend({ dateFormat: z.enum(importDateFormats).optional() }).loose(),
    input,
  );
  await db.transaction(async (tx) => {
    const batch = await lock(tx, data, 'uploaded', 'failed', 'review');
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
    if (columns.expiresOn && !data.dateFormat) throw new ImportError('columns_needed');
    const number = 1 + (await tx.$count(importCheck, eq(importCheck.importId, batch.id)));
    const [check] = await tx
      .insert(importCheck)
      .values({
        importId: batch.id,
        number,
        columns,
        ignored: file.headings.filter((heading) => !chosen.includes(heading)),
        dateFormat: data.dateFormat ?? 'ymd',
        requestedBy: actor.userId,
      })
      .returning();
    await move(tx, batch, { status: 'checking', problem: null });
    await enqueue(tx, 'import.run', { importId: batch.id }, check!.id);
    await audit(tx, actor.userId, batch.id, 'import.columns_matched', { metadata: { number } });
  });
}

const latestCheck = async (db: Executor, importId: string) =>
  (
    await db
      .select()
      .from(importCheck)
      .where(eq(importCheck.importId, importId))
      .orderBy(desc(importCheck.number))
      .limit(1)
  )[0];

/** Everyone the chapter knows, with only what a comparison needs. */
async function knownMembers(db: Executor): Promise<KnownMember[]> {
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      email: member.contactEmail,
      accountEmail: user.email,
      chapterId: member.chapterId,
      chapterStatus: member.chapterStatus,
      verifiedGlobalId: verifiedGlobalId.globalId,
      claimed: sql<
        (string | null)[] | null
      >`(select array_agg(${affiliationClaim.globalId}) from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id})`,
      inTerm: sql<boolean>`exists (select 1 from ${membershipTerm} where ${membershipTerm.memberId} = ${member.id}
        and ${today()}::date between ${membershipTerm.startsOn} and coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn}))`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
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
      const readings = sortRows(
        batch.source,
        pickColumns(file.headings, file.rows, check.columns),
        await knownMembers(tx),
        { fileDate: batch.fileDate, format: check.dateFormat },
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
      for (const to of new Set([
        batch.uploadedBy,
        ...(await membershipTeam(tx, ['membership_director'])),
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

const asReading = (row: typeof importRow.$inferSelect): Reading => ({
  number: row.rowNumber,
  data: row.data,
  result: row.result,
  reasons: row.reasons,
  notes: row.notes,
  memberId: row.memberId,
  candidates: row.candidates,
});
/** The parts of a reading that an approval relies on. */
const essence = ({ number, result, reasons, memberId, candidates }: Reading) =>
  JSON.stringify([
    number,
    result,
    reasons,
    memberId,
    candidates.map((one) => [one.memberId, [...one.reasons].sort()]),
  ]);

/** Records what a reviewer says about one row. Saying who a person is needs the Director. */
export async function decideRow(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'import:prepare');
  mustBeOpen();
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
  if (decision !== 'leave_out') authorise(actor, 'import:approve');
  await db.transaction(async (tx) => {
    const batch = await lock(tx, data, 'review');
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

const latestDecisions = (db: Executor, checkId: string) =>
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

type Outcome = { outcome: ImportOutcome; why?: string; memberId?: string | null };

/**
 * Approves an import and applies it, all or nothing. Every row is sorted again first: if anything about
 * the people concerned has changed since the check, nothing happens and a new check is needed.
 */
export async function approveImport(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'import:approve');
  mustBeOpen();
  const data = parse(target.extend({ reason }), input);
  if (!recentlyConfirmed(actor)) throw new ImportError('confirmation_needed');
  await db.transaction(async (tx) => {
    // One import at a time.
    await tx.execute(sql`select pg_advisory_xact_lock(72419005)`);
    const batch = await lock(tx, data, 'review');
    if (batch.uploadedBy === actor.userId) throw new ImportError('own_file');
    if (batch.source === 'master_list' && masterListLocked())
      throw new ImportError('needs_migration');
    const check = (await latestCheck(tx, batch.id))!;
    const rows = await tx
      .select()
      .from(importRow)
      .where(eq(importRow.checkId, check.id))
      .orderBy(asc(importRow.rowNumber));
    const again = sortRows(
      batch.source,
      rows.map((row) => ({
        number: row.rowNumber,
        data: row.data,
        broken: stillBroken(row.reasons),
      })),
      await knownMembers(tx),
      { fileDate: batch.fileDate, format: check.dateFormat },
    );
    if (again.some((reading, index) => essence(reading) !== essence(asReading(rows[index]!))))
      throw new ImportError('out_of_date');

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
    const touched = new Set<string>();
    const outcomes: (Outcome & { rowId: string })[] = [];
    for (const row of rows) {
      const said = decisions.get(row.id);
      const outcome = plan(batch.source, row, said);
      if (outcome.memberId && outcome.outcome !== 'left_out' && outcome.outcome !== 'no_change') {
        // Nobody confirms their own record, even inside a file.
        if (outcome.memberId === own?.id) {
          outcomes.push({
            rowId: row.id,
            outcome: 'left_out',
            why: 'own_record',
            memberId: own.id,
          });
          continue;
        }
        if (touched.has(outcome.memberId)) throw new ImportError('same_member_twice');
        touched.add(outcome.memberId);
      }
      const memberId = await apply(tx, actor, batch, check, row, outcome, said?.reason);
      outcomes.push({ ...outcome, memberId, rowId: row.id });
    }
    for (let at = 0; at < outcomes.length; at += 500)
      await tx
        .insert(importRowOutcome)
        .values(outcomes.slice(at, at + 500).map((entry) => ({ ...entry, commitId: commit!.id })));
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

  /** What will happen to one row. Anything that is not plain is left out. */
  function plan(
    source: Batch['source'],
    row: typeof importRow.$inferSelect,
    said: { decision: (typeof importDecisions)[number]; memberId: string | null } | undefined,
  ): Outcome {
    const leave = (why: string): Outcome => ({ outcome: 'left_out', why, memberId: row.memberId });
    if (said?.decision === 'leave_out') return leave('decided');
    if (row.result === 'no_change') return { outcome: 'no_change', memberId: row.memberId };
    const report = source === 'global_report';
    if (row.result === 'ready')
      return report
        ? { outcome: 'status_recorded', memberId: row.memberId }
        : { outcome: 'member_created' };
    if (said?.decision === 'new_person') return { outcome: 'member_created' };
    if (said?.decision === 'same_person')
      return {
        outcome: !report
          ? 'chapter_id_added'
          : said.memberId === row.memberId
            ? 'status_recorded'
            : 'global_id_linked',
        memberId: said.memberId,
      };
    return leave(row.result);
  }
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
  authorise(actor, 'import:prepare');
  const data = parse(target.extend({ reason }), input);
  await db.transaction(async (tx) => {
    const batch = await lock(tx, data, 'uploaded', 'failed', 'review');
    await move(tx, batch, { status: 'cancelled', problem: null });
    await removeFile(tx, actor.userId, batch.fileId, 'The import was cancelled');
    await audit(tx, actor.userId, batch.id, 'import.cancelled', { reason: data.reason });
  });
}

export const importSourceNames = {
  master_list: 'Chapter Master List',
  global_report: 'ICF Global report',
} as const;
export const importStatusNames = {
  uploaded: 'Choose columns',
  checking: 'Being checked',
  failed: 'Cannot be read',
  review: 'In review',
  committed: 'Committed',
  cancelled: 'Cancelled',
} as const satisfies Record<Batch['status'], string>;
export const importFilters: readonly string[] = [
  ...Object.values(importSourceNames),
  ...Object.values(importStatusNames),
];
export const importPageSize = 25;

export async function listImports(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'import:prepare');
  const keyOf = (names: Record<string, string>) =>
    Object.keys(names).find((key) => names[key] === status);
  const source = keyOf(importSourceNames) as Batch['source'] | undefined;
  const state = keyOf(importStatusNames) as Batch['status'] | undefined;
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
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
  authorise(actor, 'import:prepare');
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
  const { batch } = found;
  const canMatch = ['uploaded', 'failed', 'review'].includes(batch.status);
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
  const mayDecide =
    decide(actor, 'import:approve') === 'allowed' && batch.uploadedBy !== actor.userId;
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
        data: row.data,
        result: row.result,
        reasons: row.reasons,
        notes: row.notes,
        matched: row.memberId ? (people.get(row.memberId) ?? null) : null,
        candidates: row.candidates.map((one) => ({ ...one, person: people.get(one.memberId)! })),
        decision: withPerson(decisions.find((entry) => entry.rowId === row.id)),
        choices:
          batch.status !== 'review'
            ? null
            : mayDecide
              ? choices
              : { ...choices, newPerson: false, samePerson: [] },
      };
    }),
    ownFile: batch.uploadedBy === actor.userId,
    canApprove: decide(actor, 'import:approve') === 'allowed',
    canExport: decide(actor, 'import:export') === 'allowed' && Boolean(checked),
    locked: batch.source === 'master_list' && masterListLocked(),
  };

  function withPerson(entry: (typeof decisions)[number] | undefined) {
    if (!entry) return null;
    return { ...entry, person: entry.memberId ? (people.get(entry.memberId)?.name ?? null) : null };
  }
}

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
    outcomes: outcomes.length ? byName(importOutcomes, outcomes) : null,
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
  authorise(actor, 'import:export');
  const data = parse(z.object({ reference: z.string().max(40), reason }), input);
  if (!recentlyConfirmed(actor)) throw new ImportError('confirmation_needed');
  return db.transaction(async (tx) => {
    const [batch] = await tx
      .select()
      .from(importBatch)
      .where(eq(importBatch.reference, data.reference));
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
        permission: 'import:export',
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
        ...(approval
          ? [
              ['Approved by', approval.by],
              ['Approved at (UTC)', approval.at.toISOString()],
              ['Approval reason', approval.reason],
            ]
          : [['Approved by', 'Not approved']]),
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
