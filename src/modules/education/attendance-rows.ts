import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { dayOrders } from '@/platform/database/schema';
import { readCsv, type CsvProblem } from '@/platform/files/csv';
import type { AttendanceRecord } from './attendance-source';

/** The headings of our own template. A file from Zoom may use any others, because the person says which is which. */
export const templateHeadings = [
  'Name',
  'Email',
  'Registrant ID',
  'Join time',
  'Leave time',
] as const;

export type DayOrder = (typeof dayOrders)[number];
export type AttendanceColumns = {
  headingRow: number;
  name: string | null;
  email: string | null;
  registrant: string | null;
  joined: string;
  left: string;
  dayOrder: DayOrder;
  timeZone: string;
};

/** Every zone this computer knows, with the likely ones first. */
export const timeZones = [
  ...new Set(['Africa/Lagos', 'UTC', ...Intl.supportedValuesOf('timeZone')]),
];

const clocks = new Map<string, Intl.DateTimeFormat>();
/** What a clock in the zone shows, as if it were UTC. */
function shownAt(at: number, timeZone: string): number {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    clocks.set(timeZone, clock);
  }
  const part = Object.fromEntries(
    clock.formatToParts(at).map(({ type, value }) => [type, Number(value)]),
  );
  return Date.UTC(part.year!, part.month! - 1, part.day, part.hour, part.minute, part.second);
}

export type TimeProblem = 'time' | 'clock_change';

/**
 * A time as typed in a zone. When the clocks change, some times happen twice and some never. Those are refused,
 * because a guess could be an hour wrong.
 */
export function readMoment(text: string, order: DayOrder, timeZone: string): Date | TimeProblem {
  const match =
    /^(\d{1,4})([-/.])(\d{1,2})\2(\d{1,4})[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([AP])\.?M\.?)?$/i.exec(
      text,
    );
  if (!match) return 'time';
  const [, one, , two, three, hourText, minute, second = '0', half] = match;
  const [year, month, day] =
    order === 'year'
      ? [one!, two!, three!]
      : order === 'day'
        ? [three!, two!, one!]
        : [three!, one!, two!];
  let hour = Number(hourText);
  if (half) {
    if (hour < 1 || hour > 12) return 'time';
    hour = (hour % 12) + (half.toUpperCase() === 'P' ? 12 : 0);
  }
  if (
    year.length !== 4 ||
    day.length > 2 ||
    hour > 23 ||
    Number(minute) > 59 ||
    Number(second) > 59
  )
    return 'time';
  const wall = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    hour,
    Number(minute),
    Number(second),
  );
  const check = new Date(wall);
  if (check.getUTCMonth() !== Number(month) - 1 || check.getUTCDate() !== Number(day))
    return 'time';
  // The distance to UTC a day before and a day after covers both sides of a change.
  const found = new Set(
    [wall - 86_400_000, wall + 86_400_000]
      .map((near) => wall - (shownAt(near, timeZone) - near))
      .filter((at) => shownAt(at, timeZone) === wall),
  );
  return found.size === 1 ? new Date([...found][0]!) : 'clock_change';
}

export type RowProblem =
  TimeProblem | 'nobody' | 'order' | 'too_long_here' | 'too_long' | 'extra_cells';
export type ReadRow = AttendanceRecord & { row: number };
export type BrokenRow = { row: number; problem: RowProblem };
export type Report = { rows: ReadRow[]; broken: BrokenRow[] };

const longestCell = 300;
const day = 86_400_000;

/** Reads each row by itself, so that one broken row is named and the others still show. Null: a column is missing. */
export function readReport(
  text: string,
  columns: AttendanceColumns,
): { ok: true; report: Report } | { ok: false; problem: CsvProblem | 'columns' } {
  const file = readCsv(text, columns.headingRow);
  if (!file.ok) return file;
  const at = [columns.name, columns.email, columns.registrant, columns.joined, columns.left].map(
    (heading) => (heading === null ? null : file.headings.indexOf(heading)),
  );
  if (at.includes(-1)) return { ok: false, problem: 'columns' };
  const report: Report = { rows: [], broken: [] };
  for (const { number, cells } of file.rows) {
    const [name, email, registrantId, joined, left] = at.map((index) =>
      index === null ? '' : (cells[index] ?? ''),
    ) as [string, string, string, string, string];
    const joinedAt = readMoment(joined, columns.dayOrder, columns.timeZone);
    const leftAt = readMoment(left, columns.dayOrder, columns.timeZone);
    const problem: RowProblem | null = cells.slice(file.headings.length).some(Boolean)
      ? 'extra_cells'
      : [name, email, registrantId].some((cell) => cell.length > longestCell)
        ? 'too_long'
        : !name && !email && !registrantId
          ? 'nobody'
          : typeof joinedAt === 'string'
            ? joinedAt
            : typeof leftAt === 'string'
              ? leftAt
              : leftAt < joinedAt
                ? 'order'
                : +leftAt - +joinedAt > day
                  ? 'too_long_here'
                  : null;
    if (problem) report.broken.push({ row: number, problem });
    else
      report.rows.push({
        row: number,
        displayName: name,
        email: email || null,
        registrantId: registrantId || null,
        joinedAt: joinedAt as Date,
        leftAt: leftAt as Date,
      });
  }
  return { ok: true, report };
}

const margin = 60 * 60_000;
/** Counts that a person should see before they accept the rows. Nothing is changed or joined together here. */
export function describeReport(
  rows: readonly AttendanceRecord[],
  event: { startsAt: Date; endsAt: Date },
) {
  const isAddress = (email: string | null) => email !== null && z.email().safeParse(email).success;
  const print = (row: AttendanceRecord) =>
    createHash('sha256')
      .update(
        JSON.stringify([
          row.displayName.toLowerCase(),
          row.email?.toLowerCase(),
          row.registrantId,
          +row.joinedAt,
          +row.leftAt,
        ]),
      )
      .digest('hex');
  const outside = rows.filter(
    (row) => +row.leftAt < +event.startsAt - margin || +row.joinedAt > +event.endsAt + margin,
  ).length;
  return {
    withoutEmail: rows.filter((row) => !isAddress(row.email)).length,
    repeated: rows.length - new Set(rows.map(print)).size,
    outside,
    /** Most of the rows at another time than the event: probably the wrong zone, day order or file. */
    timesFit: rows.length > 0 && outside * 2 <= rows.length,
    first: rows.length ? new Date(Math.min(...rows.map((row) => +row.joinedAt))) : null,
    last: rows.length ? new Date(Math.max(...rows.map((row) => +row.leftAt))) : null,
  };
}

/** A first guess to save clicks. The person sees and confirms every choice. */
export function guessColumns(headings: readonly string[]) {
  const find = (pattern: RegExp) => headings.find((heading) => pattern.test(heading)) ?? '';
  const email = find(/e-?mail/i);
  const registrant = find(/registrant/i);
  return {
    name: headings.find((one) => /name/i.test(one) && one !== email && one !== registrant) ?? '',
    email,
    registrant,
    joined: find(/^join/i),
    left: find(/^leave/i),
  };
}
