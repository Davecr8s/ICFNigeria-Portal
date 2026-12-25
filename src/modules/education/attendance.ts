import { and, asc, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor } from '@/platform/database/client';
import {
  attendanceEntry,
  attendanceImport,
  dayOrders,
  event,
  storedFile,
  user,
} from '@/platform/database/schema';
import { readRows, writeCsv } from '@/platform/files/csv';
import { readOwnText } from '@/platform/files/own';
import { removeFile } from '@/platform/files/retention';
import type { Actor } from '@/platform/permissions/policy';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import {
  describeReport,
  guessColumns,
  readReport,
  templateHeadings,
  timeZones,
  type AttendanceColumns,
  type Report,
} from './attendance-rows';
import { EventError } from './errors';
import { audit, authorise, lockEvent, parse, reason, type EventRow } from './shared';

/** Closed: nobody can add a report. What was added stays. */
export const attendanceOpen = () => getEnv().ATTENDANCE_MODE === 'open';

/** Only an approved event that has begun can have attendance. */
const tookPlace = (row: EventRow, now = new Date()) =>
  (row.status === 'published' || row.status === 'completed') && row.startsAt <= now;

const current = sql`not exists (select 1 from attendance_import n where n.replaces_id = "attendance_import"."id")`;

/** Events that have begun, the latest first, with how many rows of attendance each has. */
export async function listPastEvents(db: Database, actor: Actor) {
  authorise(actor, 'attendance:manage');
  return db
    .select({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      taken: sql<number>`(select count(*)::int from registration r where r.event_id = "event"."id" and r.status = 'registered')`,
      rows: sql<
        number | null
      >`(select (select count(*)::int from attendance_entry e where e.import_id = i.id) from attendance_import i where i.event_id = "event"."id" and not exists (select 1 from attendance_import n where n.replaces_id = i.id))`,
    })
    .from(event)
    .where(and(inArray(event.status, ['published', 'completed']), lte(event.startsAt, sql`now()`)))
    .orderBy(desc(event.startsAt))
    .limit(200);
}

const shownEntries = 100;

/** Everything about the attendance of one event. Null when it cannot have any. */
export async function getAttendance(db: Database, actor: Actor, id: string) {
  authorise(actor, 'attendance:manage');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db.select().from(event).where(eq(event.id, id));
  if (!row || !tookPlace(row)) return null;
  const versions = await db
    .select({
      id: attendanceImport.id,
      fileId: attendanceImport.fileId,
      isCurrent: sql<boolean>`${current}`,
      importedAt: attendanceImport.importedAt,
      importedBy: user.name,
      sha256: attendanceImport.contentSha256,
      timeZone: attendanceImport.timeZone,
      leftOut: attendanceImport.leftOut,
      leftOutReason: attendanceImport.leftOutReason,
      replaceReason: attendanceImport.replaceReason,
      rows: sql<number>`(select count(*)::int from attendance_entry e where e.import_id = "attendance_import"."id")`,
    })
    .from(attendanceImport)
    .leftJoin(user, eq(user.id, attendanceImport.importedBy))
    .where(eq(attendanceImport.eventId, id))
    .orderBy(desc(attendanceImport.importedAt));
  const counts = versions.find((version) => version.isCurrent);
  const entries = counts
    ? await db
        .select({
          id: attendanceEntry.id,
          row: attendanceEntry.rowNumber,
          name: attendanceEntry.reportedName,
          email: attendanceEntry.reportedEmail,
          joinedAt: attendanceEntry.joinedAt,
          leftAt: attendanceEntry.leftAt,
        })
        .from(attendanceEntry)
        .where(eq(attendanceEntry.importId, counts.id))
        .orderBy(asc(attendanceEntry.rowNumber))
        .limit(shownEntries)
    : [];
  const files = await db
    .select({
      id: storedFile.id,
      name: storedFile.originalName,
      ready: sql<boolean>`${storedFile.scanStatus} = 'clean'`,
    })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.kind, 'attendance_report'),
        eq(storedFile.uploadedBy, actor.userId),
        isNull(storedFile.removedAt),
        unused,
      ),
    )
    .orderBy(desc(storedFile.createdAt))
    .limit(20);
  const { title, startsAt, endsAt } = row;
  const judged = await isJudged(db, id);
  return { id, title, startsAt, endsAt, judged, versions, entries, files };
}
const unused = sql`not exists (select 1 from attendance_import i where i.file_id = "stored_file"."id")`;

/** People were already judged by the current report, so a new one would leave those decisions without their proof. */
async function isJudged(db: Executor, eventId: string): Promise<boolean> {
  const { rows } = await db.execute<{ judged: boolean }>(
    sql`select exists (select 1 from eligibility_decision d join registration r on r.id = d.registration_id where r.event_id = ${eventId}) judged`,
  );
  return rows[0]!.judged;
}

async function ownReport(db: Executor, actor: Actor, id: string, storage: PrivateStorage) {
  const read = await readOwnText(db, actor, id, 'attendance_report', storage);
  if (read === 'file_not_ready') throw new EventError('file_not_ready');
  if (read === 'invalid_file') throw new EventError('invalid_input');
  return read;
}

const column = z
  .string()
  .trim()
  .max(300)
  .default('')
  .transform((text) => text || null);
const which = z.object({
  event: z.uuid(),
  file: z.uuid(),
  headingRow: z.coerce.number().int().min(1).max(5000).default(1),
});
const choice = z.object({
  name: column,
  email: column,
  registrant: column,
  joined: z.string().trim().min(1).max(300),
  left: z.string().trim().min(1).max(300),
  dayOrder: z.enum(dayOrders),
  timeZone: z.string().refine((zone) => timeZones.includes(zone)),
});
/** Null while something needed is missing, or one column is used twice. */
function columnsFrom(raw: unknown, headingRow: number): AttendanceColumns | null {
  const { data } = choice.safeParse(raw);
  if (!data) return null;
  const used = [data.name, data.email, data.registrant, data.joined, data.left].filter(Boolean);
  if (used.length < 3 || new Set(used).size !== used.length) return null;
  return { ...data, headingRow };
}

async function begunEvent(db: Executor, id: string) {
  const [row] = await db.select().from(event).where(eq(event.id, id));
  if (!row || !tookPlace(row)) throw new EventError('not_started');
  return row;
}

/** A trial run. Shows how the file would be read, row by row. Nothing is saved. */
export async function previewReport(
  db: Database,
  actor: Actor,
  raw: unknown,
  storage: PrivateStorage = createStorage(getEnv()),
) {
  authorise(actor, 'attendance:manage');
  const { event: eventId, file: fileId, headingRow } = parse(which, raw);
  const row = await begunEvent(db, eventId);
  const { file, text } = await ownReport(db, actor, fileId, storage);
  const table = readRows(text);
  if (!table.ok) throw new EventError('unreadable_file');
  const headings = [
    ...new Set(table.rows.find((one) => one.number === headingRow)?.cells.filter(Boolean) ?? []),
  ];
  const columns = columnsFrom(raw, headingRow);
  const read = columns ? readReport(text, columns) : null;
  return {
    event: { id: row.id, title: row.title, startsAt: row.startsAt, endsAt: row.endsAt },
    file: { id: file.id, name: file.originalName },
    headingRow,
    top: table.rows.slice(0, 8),
    headings,
    guess: guessColumns(headings),
    columns,
    report: read?.ok ? read.report : null,
    facts: read?.ok ? describeReport(read.report.rows, row) : null,
    unreadable: read !== null && !read.ok,
  };
}
export type ReportPreview = Awaited<ReturnType<typeof previewReport>>;

const optionalReason = z.preprocess(
  (value) => (value === '' || value === undefined ? null : value),
  reason.nullable(),
);
const acceptance = z.object({
  leftOutReason: optionalReason,
  replaceReason: optionalReason,
  sure: z.string().optional(),
});

/**
 * Adds the rows of a checked file to an event, all together or not at all. It reads the file again, so what counts is
 * the file and the choices, not what the browser sent. Nobody is matched or judged here (P28).
 */
export async function importReport(
  db: Database,
  actor: Actor,
  raw: unknown,
  storage: PrivateStorage = createStorage(getEnv()),
) {
  authorise(actor, 'attendance:manage');
  if (!attendanceOpen()) throw new EventError('attendance_closed');
  const { event: eventId, file: fileId, headingRow } = parse(which, raw);
  const columns = columnsFrom(raw, headingRow);
  if (!columns) throw new EventError('columns');
  const words = parse(acceptance, raw);
  return db.transaction(async (tx) => {
    // The same file cannot reach two events at once.
    await tx.execute(sql`select pg_advisory_xact_lock(72419021)`);
    const row = await lockEvent(tx, eventId);
    if (!tookPlace(row)) throw new EventError('not_started');
    if (await isJudged(tx, eventId)) throw new EventError('already_judged');
    const { file, text } = await ownReport(tx, actor, fileId, storage);
    if (await tx.$count(attendanceImport, eq(attendanceImport.contentSha256, file.sha256)))
      throw new EventError('same_file');
    const read = readReport(text, columns);
    if (!read.ok) throw new EventError(read.problem === 'columns' ? 'columns' : 'unreadable_file');
    const { rows, broken }: Report = read.report;
    if (!rows.length) throw new EventError('no_rows');
    if (broken.length && !words.leftOutReason) throw new EventError('reason_left_out');
    if (!describeReport(rows, row).timesFit && !words.sure) throw new EventError('times_unsure');
    const [old] = await tx
      .select({ id: attendanceImport.id })
      .from(attendanceImport)
      .where(and(eq(attendanceImport.eventId, eventId), current));
    if (old && !words.replaceReason) throw new EventError('reason_replace');
    const [added] = await tx
      .insert(attendanceImport)
      .values({
        eventId,
        source: 'csv',
        contentSha256: file.sha256,
        fileId: file.id,
        importedBy: actor.userId,
        replacesId: old?.id,
        replaceReason: old ? words.replaceReason : null,
        headingRow,
        nameColumn: columns.name,
        emailColumn: columns.email,
        registrantColumn: columns.registrant,
        joinedColumn: columns.joined,
        leftColumn: columns.left,
        dayOrder: columns.dayOrder,
        timeZone: columns.timeZone,
        leftOut: broken.length,
        leftOutReason: broken.length ? words.leftOutReason : null,
      })
      .returning({ id: attendanceImport.id });
    for (let from = 0; from < rows.length; from += 1000)
      await tx.insert(attendanceEntry).values(
        rows.slice(from, from + 1000).map((entry) => ({
          importId: added!.id,
          eventId,
          rowNumber: entry.row,
          reportedName: entry.displayName || null,
          reportedEmail: entry.email,
          reportedRegistrantId: entry.registrantId,
          joinedAt: entry.joinedAt,
          leftAt: entry.leftAt,
        })),
      );
    await audit(tx, actor.userId, eventId, 'attendance.added', {
      reason: words.replaceReason ?? words.leftOutReason ?? undefined,
      metadata: {
        report: added!.id,
        rows: rows.length,
        leftOut: broken.length,
        replaces: old?.id ?? null,
      },
    });
    return { rows: rows.length, leftOut: broken.length };
  });
}

/** Throws away a file that was not used, such as the wrong one. */
export async function discardReport(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'attendance:manage');
  const data = parse(z.object({ file: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const [file] = await tx
      .select({ id: storedFile.id })
      .from(storedFile)
      .where(
        and(
          eq(storedFile.id, data.file),
          eq(storedFile.kind, 'attendance_report'),
          eq(storedFile.uploadedBy, actor.userId),
          isNull(storedFile.removedAt),
          unused,
        ),
      );
    if (!file) throw new EventError('invalid_input');
    await removeFile(tx, actor.userId, file.id, 'Not used as an attendance report');
  });
}

/** An empty file with the headings that the portal reads without questions. It holds nobody's details. */
export const attendanceTemplate = () => writeCsv([templateHeadings]);
