import type { Result } from './attendance-count';
import type { RequestState } from './qualify-approval';

/** The definitions behind the Education reports (decision 32). No database here, so that each can be tested alone. */
export type ReportState =
  | 'cancelled'
  /** Not begun, or not over yet. */
  | 'upcoming'
  /** Over, but nobody added the attendance report. */
  | 'no_report'
  /** Rows of the report still wait for an answer. */
  | 'rows_open'
  /** What happened is known. Only these events count in a rate. */
  | 'settled';

export type ReportPerson = {
  id: string;
  name: string;
  chapterId: string | null;
  isMember: boolean;
  /** False when the place was given up. */
  held: boolean;
  joins: number;
  seconds: number;
  lateMinutes: number;
  result: Result;
  /** On a list that was approved. */
  listed: boolean;
  /** The newest version. "none": the approved list names no design. Null: not on an approved list. */
  certificate: 'valid' | 'making' | 'failed' | 'withdrawn' | 'none' | null;
  certificateId: string | null;
  number: string | null;
  /** When the first version was finished. A correction does not change it. */
  firstReadyAt: Date | null;
};
export type ReportRows = {
  total: number;
  matched: number;
  open: number;
  notRegistered: number;
  notAPerson: number;
  repeat: number;
  leftOut: number;
  /** Reports that the one in use replaced. */
  earlier: number;
};
export type ReportEvent = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  state: ReportState;
  hasRule: boolean;
  /** The newest list, or the approved one. */
  list: RequestState | null;
  rows: ReportRows | null;
  /** People, not joins, who came without a place. Never part of a rate. */
  cameWithout: number;
  /** Certificates that a correction replaced. */
  replaced: number;
  people: ReportPerson[];
};

type Need = 'nothing' | 'attendance' | 'rule';
const qualifies = (one: ReportPerson) =>
  // An exception that was only asked for is not a decision.
  one.result === 'eligible' || (one.result === 'exception' && one.listed);
const attended = (one: ReportPerson) => one.held && one.seconds > 0;
const define = <Name extends string>(
  groups: Record<Name, { label: string; needs: Need; has: (one: ReportPerson) => boolean }>,
) => groups;

/** Every number about people is the size of one of these groups, and its link lists that group. */
export const reportGroups = define({
  held: { label: 'Places held', needs: 'nothing', has: (one) => one.held },
  member: { label: 'Members', needs: 'nothing', has: (one) => one.held && one.isMember },
  guest: {
    label: 'People without a membership',
    needs: 'nothing',
    has: (one) => one.held && !one.isMember,
  },
  cancelled: { label: 'Places given up', needs: 'nothing', has: (one) => !one.held },
  attended: { label: 'Attended', needs: 'attendance', has: attended },
  absent: {
    label: 'No attendance found',
    needs: 'attendance',
    has: (one) => one.held && one.seconds === 0,
  },
  qualifies: { label: 'Qualifies', needs: 'rule', has: qualifies },
  too_short: { label: 'Too short', needs: 'rule', has: (one) => one.result === 'too_short' },
  exception: {
    label: 'Exception asked',
    needs: 'rule',
    has: (one) => one.result === 'exception' && !one.listed,
  },
  listed: { label: 'On the approved list', needs: 'nothing', has: (one) => one.listed },
  certified: {
    label: 'Certificate ready',
    needs: 'nothing',
    has: (one) => one.certificate === 'valid',
  },
  making: {
    label: 'Certificate being made',
    needs: 'nothing',
    has: (one) => one.certificate === 'making',
  },
  failed: {
    label: 'Certificate failed',
    needs: 'nothing',
    has: (one) => one.certificate === 'failed',
  },
  withdrawn: {
    label: 'Certificate withdrawn',
    needs: 'nothing',
    has: (one) => one.certificate === 'withdrawn',
  },
  no_design: {
    label: 'List without a design',
    needs: 'nothing',
    has: (one) => one.certificate === 'none',
  },
});
export type ReportGroup = keyof typeof reportGroups;
export const reportGroupNames = Object.keys(reportGroups) as ReportGroup[];

/** Null: not known yet. That is never the same as zero. */
export function countGroup(event: ReportEvent, group: ReportGroup): number | null {
  const { needs, has } = reportGroups[group];
  if (needs !== 'nothing' && event.state !== 'settled') return null;
  if (needs === 'rule' && !event.hasRule) return null;
  return event.people.filter(has).length;
}

/** One person's result in words. Someone who has enough time already qualifies, whatever the open rows say. */
export function outcomeOf(event: ReportEvent, one: ReportPerson): string {
  if (!one.held) return reportGroups.cancelled.label;
  if (event.state === 'cancelled') return 'Event cancelled';
  if (event.state === 'upcoming') return 'Not over yet';
  if (qualifies(one)) return reportGroups.qualifies.label;
  if (event.state !== 'settled') return 'Not known yet';
  if (one.seconds === 0) return reportGroups.absent.label;
  if (!event.hasRule) return 'Attended, no rule yet';
  return one.result === 'exception' ? reportGroups.exception.label : reportGroups.too_short.label;
}

export type Share = { part: number; whole: number };
const add = (numbers: readonly (number | null)[]) =>
  numbers.reduce<number>((sum, one) => sum + (one ?? 0), 0);

/** Half took this long or less. Between two middle values it takes the point halfway, as PostgreSQL does. */
export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return (sorted[Math.floor(middle)]! + sorted[Math.ceil(middle)]!) / 2;
}

/** Someone with a place at two events counts once for each. */
export function totalsOf(events: readonly ReportEvent[]) {
  const sum = (of: readonly ReportEvent[], group: ReportGroup) =>
    add(of.map((event) => countGroup(event, group)));
  const planned = events.filter((event) => event.state !== 'cancelled');
  const over = planned.filter((event) => event.state !== 'upcoming');
  const settled = over.filter((event) => event.state === 'settled');
  const judged = settled.filter((event) => event.hasRule);
  const listed = planned.flatMap((event) =>
    event.people.filter((one) => one.listed).map((one) => ({ ...one, endsAt: event.endsAt })),
  );
  const days = listed.flatMap((one) =>
    one.firstReadyAt ? [(+one.firstReadyAt - +one.endsAt) / 86_400_000] : [],
  );
  return {
    over: over.length,
    upcoming: planned.length - over.length,
    cancelled: events.length - planned.length,
    held: sum(planned, 'held'),
    givenUp: sum(planned, 'cancelled'),
    cameWithout: add(planned.map((event) => event.cameWithout)),
    attendance: { part: sum(settled, 'attended'), whole: sum(settled, 'held') } as Share,
    /** Events that are over and stay out of the attendance rate. */
    notKnown: over.length - settled.length,
    qualifying: { part: sum(judged, 'qualifies'), whole: sum(judged, 'attended') } as Share,
    /** Events that are over and stay out of the qualifying rate. */
    notJudged: over.length - judged.length,
    completion: { part: sum(planned, 'certified'), whole: listed.length } as Share,
    issuing: { n: days.length, days: median(days) },
    /** On an approved list, and no certificate was ever finished. */
    waiting: listed.filter(
      (one) => !one.firstReadyAt && (one.certificate === 'making' || one.certificate === 'failed'),
    ).length,
    rows: {
      part: add(planned.map((event) => event.rows?.open ?? 0)),
      whole: add(planned.map((event) => event.rows?.total ?? 0)),
    } as Share,
  };
}
export type ReportTotals = ReturnType<typeof totalsOf>;

export type TaskKind =
  | 'no_report'
  | 'rows_open'
  | 'no_rule'
  | 'not_sent'
  | 'returned'
  | 'list_waiting'
  | 'certificate_failed'
  | 'change_waiting'
  | 'zoom_failed';
/** The first thing that keeps an event from being finished. The next one shows once this is done. */
export function nextTask(event: ReportEvent): TaskKind | null {
  if (event.state === 'no_report' || event.state === 'rows_open') return event.state;
  if (event.state !== 'settled' || event.list === 'approved') return null;
  if (event.list === 'waiting') return 'list_waiting';
  if (!event.people.some(attended)) return null;
  if (!event.hasRule) return 'no_rule';
  if (!event.people.some((one) => qualifies(one) || one.result === 'exception')) return null;
  return event.list === 'returned' ? 'returned' : 'not_sent';
}
