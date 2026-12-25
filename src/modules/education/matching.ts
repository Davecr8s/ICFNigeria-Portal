import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  attendanceEntry,
  attendanceImport,
  attendanceReview,
  member,
  registration,
  user,
} from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import {
  matchRow,
  personKey,
  rowKey,
  suggestPlaces,
  type MatchProblem,
  type Place,
} from './attendance-count';
import { EventError } from './errors';
import { attendanceOpen, audit, authorise, lockEvent, parse, reason } from './shared';

export type EntryRow = typeof attendanceEntry.$inferSelect;

/** The report that counts: the one that no other replaces. */
export const currentImports = (db: Executor, eventIds: string[]) =>
  db
    .select()
    .from(attendanceImport)
    .where(
      and(
        inArray(attendanceImport.eventId, eventIds),
        eq(attendanceImport.id, sql`current_attendance_import("attendance_import"."event_id")`),
      ),
    );
export const currentImport = async (db: Executor, eventId: string) =>
  (await currentImports(db, [eventId]))[0] ?? null;
export const entriesOf = (db: Executor, ...importIds: string[]) =>
  db
    .select()
    .from(attendanceEntry)
    .where(inArray(attendanceEntry.importId, importIds))
    .orderBy(asc(attendanceEntry.rowNumber));

/** While a list waits or is approved, nothing under it may change. The database refuses it too. */
export async function hasLiveList(db: Executor, eventId: string): Promise<boolean> {
  const { rows } = await db.execute<{ live: boolean }>(sql`select has_live_list(${eventId}) live`);
  return rows[0]!.live;
}
export async function requireNoList(db: Executor, eventId: string) {
  if (await hasLiveList(db, eventId)) throw new EventError('already_judged');
}

export async function placesOf(db: Executor, ...eventIds: string[]) {
  const rows = await db
    .select({
      id: registration.id,
      eventId: registration.eventId,
      name: registration.fullName,
      email: registration.email,
      status: registration.status,
      registrantId: registration.providerRegistrantId,
      memberId: registration.memberId,
      chapterId: member.chapterId,
      // A staff member may have registered as a guest, with the address of their account.
      userId: sql<string | null>`coalesce(${member.userId}, (
        select u.id from "user" u where lower(u.email) = lower("registration"."email") limit 1))`,
      contactEmail: member.contactEmail,
      accountEmail: user.email,
    })
    .from(registration)
    .leftJoin(member, eq(member.id, registration.memberId))
    .leftJoin(user, eq(user.id, member.userId))
    .where(inArray(registration.eventId, eventIds))
    .orderBy(asc(registration.fullName));
  return rows.map(({ contactEmail, accountEmail, ...row }) => ({
    ...row,
    otherEmails: [contactEmail, accountEmail].filter((one) => one !== null),
  }));
}

const reported = (row: EntryRow) => ({
  name: row.reportedName,
  email: row.reportedEmail,
  registrantId: row.reportedRegistrantId,
});
/** The rows that repeat an earlier one exactly. */
function repeatsIn(entries: readonly EntryRow[]): Set<string> {
  const seen = new Set<string>();
  return new Set(
    entries.flatMap((row) => {
      const key = rowKey({ ...reported(row), ...row });
      if (seen.has(key)) return [row.id];
      seen.add(key);
      return [];
    }),
  );
}
export const isOpen = (row: EntryRow) => row.registrationId === null && row.setAside === null;

const automatic = {
  registrant: 'The registration number of Zoom is the same',
  email: 'The email address is the same',
};

/** Matches what is certain. The caller holds the lock of the event. */
export async function matchCertain(
  tx: Transaction,
  actor: Actor,
  eventId: string,
  importId: string,
): Promise<number> {
  const entries = await entriesOf(tx, importId);
  const places: Place[] = await placesOf(tx, eventId);
  const repeats = repeatsIn(entries);
  const found = entries.filter(isOpen).flatMap((row) => {
    const match = matchRow(reported(row), places, repeats.has(row.id));
    return match.placeId === null
      ? []
      : [
          {
            entryId: row.id,
            eventId,
            outcome: 'matched' as const,
            registrationId: match.placeId,
            basis: match.basis,
            reason: automatic[match.basis],
            decidedBy: actor.userId,
          },
        ];
  });
  for (let from = 0; from < found.length; from += 1000)
    await tx.insert(attendanceReview).values(found.slice(from, from + 1000));
  if (found.length)
    await audit(tx, actor.userId, eventId, 'attendance.matched', {
      metadata: { report: importId, rows: found.length },
    });
  return found.length;
}

/** For reports that were added before there was matching, or after a late registration number. */
export async function matchReport(db: Database, actor: Actor, input: unknown): Promise<number> {
  authorise(actor, 'attendance:manage');
  if (!attendanceOpen()) throw new EventError('attendance_closed');
  const data = parse(z.object({ event: z.uuid() }), input);
  return db.transaction(async (tx) => {
    await lockEvent(tx, data.event);
    await requireNoList(tx, data.event);
    const report = await currentImport(tx, data.event);
    if (!report) throw new EventError('no_report');
    return matchCertain(tx, actor, data.event, report.id);
  });
}

const mostRows = 2000;
const review = z
  .object({
    event: z.uuid(),
    rows: z
      .string()
      .transform((text) => text.split(','))
      .pipe(z.array(z.uuid()).min(1).max(mostRows)),
    /** The newest review of these rows when the page was read. Empty when there was none. */
    seen: z.string().regex(/^\d*$/).default(''),
    // "place:<id>" or one of the reasons to set the row aside.
    owner: z.union([
      z.enum(['not_registered', 'not_a_person', 'repeat']),
      z
        .string()
        .startsWith('place:')
        .transform((text) => ({ place: text.slice(6) }))
        .pipe(z.object({ place: z.uuid() })),
    ]),
    reason,
  })
  .transform((data) => ({ ...data, rows: [...new Set(data.rows)] }));

const newestReview = async (db: Executor, rows: string[]) => {
  const [row] = await db
    .select({ id: attendanceReview.id })
    .from(attendanceReview)
    .where(inArray(attendanceReview.entryId, rows))
    .orderBy(desc(attendanceReview.id))
    .limit(1);
  return row ? String(row.id) : '';
};

/** A person says who some rows belong to, or corrects it. Earlier answers stay in the history. */
export async function reviewRows(db: Database, actor: Actor, input: unknown): Promise<number> {
  authorise(actor, 'attendance:manage');
  if (!attendanceOpen()) throw new EventError('attendance_closed');
  const data = parse(review, input);
  return db.transaction(async (tx) => {
    await lockEvent(tx, data.event);
    await requireNoList(tx, data.event);
    const report = await currentImport(tx, data.event);
    const known = report
      ? await tx.$count(
          attendanceEntry,
          and(eq(attendanceEntry.importId, report.id), inArray(attendanceEntry.id, data.rows)),
        )
      : 0;
    // Another report took over, or a colleague answered first.
    if (known !== data.rows.length || (await newestReview(tx, data.rows)) !== data.seen)
      throw new EventError('changed');
    const placeId = typeof data.owner === 'string' ? null : data.owner.place;
    if (placeId) {
      const place = (await placesOf(tx, data.event)).find((one) => one.id === placeId);
      if (place?.status !== 'registered') throw new EventError('invalid_input');
      if (place.userId === actor.userId) throw new EventError('own_attendance');
    }
    await tx.insert(attendanceReview).values(
      data.rows.map((entryId) => ({
        entryId,
        eventId: data.event,
        outcome: typeof data.owner === 'string' ? data.owner : ('matched' as const),
        registrationId: placeId,
        basis: 'person' as const,
        reason: data.reason,
        decidedBy: actor.userId,
      })),
    );
    await audit(tx, actor.userId, data.event, 'attendance.reviewed', {
      reason: data.reason,
      metadata: {
        report: report!.id,
        rows: data.rows.length,
        outcome: typeof data.owner === 'string' ? data.owner : 'matched',
        registration: placeId,
      },
    });
    return data.rows.length;
  });
}

/** Rows of the report in use, one group for each reported person and state. */
export async function getMatching(db: Executor, actor: Actor, eventId: string) {
  authorise(actor, 'attendance:manage');
  const report = await currentImport(db, eventId);
  if (!report) return null;
  // Read before the rows: an answer that comes in between must make "seen" too old, never too new.
  const history = await db
    .select({
      id: attendanceReview.id,
      entryId: attendanceReview.entryId,
      outcome: attendanceReview.outcome,
      registrationId: attendanceReview.registrationId,
      basis: attendanceReview.basis,
      reason: attendanceReview.reason,
      by: user.name,
      at: attendanceReview.decidedAt,
    })
    .from(attendanceReview)
    .innerJoin(attendanceEntry, eq(attendanceEntry.id, attendanceReview.entryId))
    .leftJoin(user, eq(user.id, attendanceReview.decidedBy))
    .where(eq(attendanceEntry.importId, report.id))
    .orderBy(asc(attendanceReview.id));
  const entries = await entriesOf(db, report.id);
  const places = await placesOf(db, eventId);
  const repeats = repeatsIn(entries);
  const reviewsOf = new Map<string, typeof history>();
  for (const one of history)
    reviewsOf.set(one.entryId, [...(reviewsOf.get(one.entryId) ?? []), one]);
  const groups = new Map<string, EntryRow[]>();
  for (const row of entries) {
    const key = [
      personKey(reported(row)),
      row.registrationId,
      row.setAside,
      isOpen(row) && repeats.has(row.id),
    ].join('|');
    const group = groups.get(key);
    if (group && group.length < mostRows) group.push(row);
    else groups.set(group ? `${key}|${row.id}` : key, [row]);
  }
  return [...groups.values()].map((rows) => {
    const first = rows[0]!;
    const match = matchRow(reported(first), places, repeats.has(first.id));
    const all = rows.flatMap((row) => reviewsOf.get(row.id) ?? []);
    const newest = all.reduce((most, one) => (one.id > most ? one.id : most), 0n);
    return {
      id: first.id,
      rows: rows.map((row) => row.id).join(','),
      seen: newest ? String(newest) : '',
      numbers: rows.map((row) => row.rowNumber),
      ...reported(first),
      joins: rows.map(({ joinedAt, leftAt }) => ({ joinedAt, leftAt })),
      open: isOpen(first),
      problem: match.placeId === null ? match.problem : (null as MatchProblem | null),
      setAside: first.setAside,
      place: places.find((place) => place.id === first.registrationId)?.name ?? null,
      suggestions: suggestPlaces(reported(first), places).map((place) => place.id),
      history: (reviewsOf.get(first.id) ?? []).map(({ id, registrationId, ...one }) => ({
        ...one,
        id: String(id),
        place: places.find((place) => place.id === registrationId)?.name ?? null,
      })),
    };
  });
}
export type RowGroup = NonNullable<Awaited<ReturnType<typeof getMatching>>>[number];
