import { and, eq, inArray, isNotNull, isNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { readPeriod, type Period } from '@/modules/finance';
import { exportRows } from '@/platform/audit/export';
import type { Database, Executor } from '@/platform/database/client';
import {
  attendanceImport,
  certificate,
  certificateBatch,
  certificateBatchItem,
  certificateChange,
  event,
  member,
  registration,
  storedFile,
  zoomSync,
} from '@/platform/database/schema';
import { writeCsv, type CsvCell } from '@/platform/files/csv';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { decideOwnInStanding } from '@/platform/permissions/standing';
import { personKey } from './attendance-count';
import { calculateAll } from './eligibility';
import { EventError } from './errors';
import { isOpen } from './matching';
import { requestState } from './qualify-approval';
import {
  countGroup,
  nextTask,
  outcomeOf,
  reportGroupNames,
  reportGroups,
  totalsOf,
  type ReportEvent,
  type ReportPerson,
  type ReportState,
  type TaskKind,
} from './report-count';
import { authorise, eventsOpen, parse, reason, toLagosInput, type EventRow } from './shared';

/** Every query of one report sees the same moment. */
const atOneMoment = <T>(db: Database, read: (tx: Executor) => Promise<T>) =>
  db.transaction(read, { isolationLevel: 'repeatable read', accessMode: 'read only' });

const findEvents = (db: Executor, where: SQL | undefined): Promise<EventRow[]> =>
  db
    .select()
    .from(event)
    // A draft is nobody's figure.
    .where(
      and(
        isNotNull(event.publishedAt),
        inArray(event.status, ['published', 'completed', 'cancelled']),
        where,
      ),
    )
    .orderBy(event.startsAt, event.id);
/** An event belongs to the day on which it starts in Lagos. */
const startsIn = ({ from, to }: Period) =>
  sql`(${event.startsAt} at time zone 'Africa/Lagos')::date between ${from} and ${to}`;

async function describe(db: Executor, events: EventRow[]): Promise<ReportEvent[]> {
  if (!events.length) return [];
  const ids = events.map((row) => row.id);
  const judged = await calculateAll(db, events);
  const lists = await db
    .select({
      eventId: certificateBatch.eventId,
      state: requestState(certificateBatch.approvalRequestId),
    })
    .from(certificateBatch)
    .where(inArray(certificateBatch.eventId, ids))
    .orderBy(sql`${certificateBatch.createdAt} desc`);
  const listed = await db
    .select({ id: certificateBatchItem.registrationId, design: certificateBatch.templateId })
    .from(certificateBatchItem)
    .innerJoin(certificateBatch, eq(certificateBatch.id, certificateBatchItem.batchId))
    .where(
      and(
        inArray(certificateBatch.eventId, ids),
        eq(requestState(certificateBatch.approvalRequestId), 'approved'),
      ),
    );
  const versions = await db
    .select({
      id: certificate.id,
      number: certificate.number,
      registrationId: certificate.registrationId,
      eventId: registration.eventId,
      status: certificate.status,
      revokedAt: certificate.revokedAt,
      replaces: certificate.replacesCertificateId,
      readyAt: storedFile.createdAt,
    })
    .from(certificate)
    .innerJoin(registration, eq(registration.id, certificate.registrationId))
    .leftJoin(storedFile, eq(storedFile.id, certificate.fileId))
    // Rows from before P29 have no design and no PDF.
    .where(and(inArray(registration.eventId, ids), isNotNull(certificate.templateId)));
  const earlier = await db
    .select({ eventId: attendanceImport.eventId, n: sql<number>`count(*)::int` })
    .from(attendanceImport)
    .where(inArray(attendanceImport.eventId, ids))
    .groupBy(attendanceImport.eventId);
  const designOf = new Map(listed.map((one) => [one.id, one.design]));
  const replaced = new Set(versions.flatMap((one) => one.replaces ?? []));
  const versionsOf = new Map<string, typeof versions>();
  for (const one of versions)
    versionsOf.set(one.registrationId, [...(versionsOf.get(one.registrationId) ?? []), one]);
  const now = new Date();

  return events.map((row, index) => {
    const { report, rule, entries, openRows, people, cancelled } = judged[index]!;
    const own = lists.filter((one) => one.eventId === row.id);
    const state: ReportState =
      row.status === 'cancelled'
        ? 'cancelled'
        : row.endsAt > now
          ? 'upcoming'
          : !report
            ? people.length
              ? 'no_report'
              : 'settled'
            : openRows
              ? 'rows_open'
              : 'settled';
    const certificateOf = (id: string) => {
      const all = versionsOf.get(id) ?? [];
      const newest = all.find((one) => !replaced.has(one.id));
      const ready = all.flatMap((one) => (one.readyAt ? [+one.readyAt] : []));
      const isListed = designOf.has(id);
      const standing: ReportPerson['certificate'] = newest
        ? newest.revokedAt
          ? 'withdrawn'
          : newest.status === 'ready'
            ? 'valid'
            : newest.status === 'failed'
              ? 'failed'
              : 'making'
        : isListed
          ? 'none'
          : null;
      return {
        listed: isListed,
        certificate: standing,
        certificateId: newest?.id ?? null,
        number: newest?.number ?? null,
        firstReadyAt: ready.length ? new Date(Math.min(...ready)) : null,
      };
    };
    const aside = (kind: (typeof entries)[number]['setAside']) =>
      entries.filter((entry) => entry.setAside === kind);
    const strangers = aside('not_registered');
    return {
      id: row.id,
      title: row.title,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      state,
      hasRule: rule !== null,
      list: own.some((one) => one.state === 'approved') ? 'approved' : (own[0]?.state ?? null),
      rows: report && {
        total: entries.length,
        matched: entries.filter((entry) => entry.registrationId !== null).length,
        open: entries.filter(isOpen).length,
        notRegistered: strangers.length,
        notAPerson: aside('not_a_person').length,
        repeat: aside('repeat').length,
        leftOut: report.leftOut,
        earlier: (earlier.find((one) => one.eventId === row.id)?.n ?? 1) - 1,
      },
      cameWithout: new Set(
        strangers.map((entry) =>
          personKey({
            name: entry.reportedName,
            email: entry.reportedEmail,
            registrantId: entry.reportedRegistrantId,
          }),
        ),
      ).size,
      replaced: versions.filter((one) => one.eventId === row.id && replaced.has(one.id)).length,
      people: [
        ...people.map((one) => ({
          id: one.id,
          name: one.name,
          chapterId: one.chapterId,
          isMember: one.isMember,
          held: true,
          joins: one.joins,
          seconds: one.seconds,
          lateMinutes: one.lateMinutes,
          result: one.result,
          ...certificateOf(one.id),
        })),
        ...cancelled.map((one) => ({
          id: one.id,
          name: one.name,
          chapterId: one.chapterId,
          isMember: one.memberId !== null,
          held: false,
          joins: 0,
          seconds: 0,
          lateMinutes: 0,
          result: 'absent' as const,
          ...certificateOf(one.id),
        })),
      ],
    };
  });
}
const reportOn = async (db: Executor, period: Period) =>
  describe(db, await findEvents(db, startsIn(period)));

/** For Education: every event of the period, and the sums of what the events show. */
export async function getEducationReport(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'education_report:view');
  const events = await atOneMoment(db, (tx) => reportOn(tx, period));
  return { events, totals: totalsOf(events) };
}

/** For Education: one event with its people. */
export async function getEventReport(db: Database, actor: Actor, id: string) {
  authorise(actor, 'education_report:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [found] = await atOneMoment(db, async (tx) =>
    describe(tx, await findEvents(tx, eq(event.id, id))),
  );
  return found ?? null;
}

/** For the Board: totals only. No event, name or number of a certificate leaves this function. */
export async function getEducationTotals(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'board_overview:view');
  return totalsOf(await atOneMoment(db, (tx) => reportOn(tx, period)));
}
/** Totals for the measures of proposal section 11. */
export async function getEducationMeasures(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'measure:view');
  const { issuing, rows } = totalsOf(await atOneMoment(db, (tx) => reportOn(tx, period)));
  return { issuing, rows };
}

export type EducationTask = {
  kind: TaskKind;
  eventId: string;
  title: string;
  since: Date;
  /** Rows, certificates or tasks. */
  count: number;
  certificateId?: string;
};
/** Everything that somebody has to do before the events are finished, whatever their date. The oldest comes first. */
export async function listEducationTasks(db: Database, actor: Actor): Promise<EducationTask[]> {
  authorise(actor, 'education_report:view');
  return atOneMoment(db, async (tx) => {
    const unfinished = await findEvents(
      tx,
      and(
        inArray(event.status, ['published', 'completed']),
        lt(event.endsAt, sql`now()`),
        sql`not exists (select 1 from certificate_batch b join approval_decision d on d.request_id = b.approval_request_id
          where b.event_id = "event"."id" and d.decision = 'approved')`,
      ),
    );
    const tasks: EducationTask[] = (await describe(tx, unfinished)).flatMap((one) => {
      const kind = nextTask(one);
      const count = kind === 'rows_open' ? one.rows!.open : 1;
      return kind ? [{ kind, eventId: one.id, title: one.title, since: one.endsAt, count }] : [];
    });
    const about = { eventId: event.id, title: event.title };
    const failed = await tx
      .select({
        ...about,
        since: sql<Date>`min(${certificate.issuedAt})`.mapWith(certificate.issuedAt),
        count: sql<number>`count(*)::int`,
      })
      .from(certificate)
      .innerJoin(registration, eq(registration.id, certificate.registrationId))
      .innerJoin(event, eq(event.id, registration.eventId))
      .where(
        and(
          isNotNull(certificate.templateId),
          isNull(certificate.revokedAt),
          // One that still waits after an hour needs the same button.
          or(
            eq(certificate.status, 'failed'),
            and(
              eq(certificate.status, 'waiting'),
              lt(certificate.issuedAt, sql`now() - interval '1 hour'`),
            ),
          ),
        ),
      )
      .groupBy(event.id);
    const changes = await tx
      .select({ ...about, since: certificateChange.createdAt, certificateId: certificate.id })
      .from(certificateChange)
      .innerJoin(certificate, eq(certificate.id, certificateChange.certificateId))
      .innerJoin(registration, eq(registration.id, certificate.registrationId))
      .innerJoin(event, eq(event.id, registration.eventId))
      .where(eq(requestState(certificateChange.approvalRequestId), 'waiting'));
    const zoom = await tx
      .select({
        ...about,
        since: sql<Date>`min(${zoomSync.updatedAt})`.mapWith(zoomSync.updatedAt),
        count: sql<number>`count(*)::int`,
      })
      .from(zoomSync)
      .innerJoin(event, eq(event.id, zoomSync.eventId))
      .where(eq(zoomSync.status, 'failed'))
      .groupBy(event.id);
    return [
      ...tasks,
      ...failed.map((one) => ({ ...one, kind: 'certificate_failed' as const })),
      ...changes.map((one) => ({ ...one, kind: 'change_waiting' as const, count: 1 })),
      ...zoom.map((one) => ({ ...one, kind: 'zoom_failed' as const })),
    ].sort((a, b) => +a.since - +b.since);
  });
}

const lagosTime = (at: Date) => toLagosInput(at).replace('T', ' ');
const unknown = 'Not known yet';
const stateWords: Record<ReportState, string> = {
  cancelled: 'Cancelled',
  upcoming: 'Not over yet',
  no_report: 'No attendance report',
  rows_open: 'Rows need an answer',
  settled: 'Attendance settled',
};
export const reportStateNames: Readonly<Record<ReportState, string>> = stateWords;

const eventHeadings = [
  'Event',
  'Starts (Lagos time)',
  'State',
  ...reportGroupNames.map((group) => reportGroups[group].label),
  'Certificates corrected',
  'Came without a place',
  'Rows in the report',
  'Rows that need an answer',
  'Rows left out',
];
const eventTable = (events: readonly ReportEvent[]): CsvCell[][] =>
  events.map((one) => [
    one.title,
    lagosTime(one.startsAt),
    stateWords[one.state],
    ...reportGroupNames.map((group) => countGroup(one, group) ?? unknown),
    one.replaced,
    one.cameWithout,
    one.rows?.total ?? 'No report',
    one.rows?.open ?? 'No report',
    one.rows?.leftOut ?? 'No report',
  ]);
const personHeadings = [
  'Event',
  'Starts (Lagos time)',
  'Name',
  'Chapter ID',
  'Membership',
  'Place',
  'Whole minutes attended',
  'Whole minutes late',
  'Result',
  'On the approved list',
  'Certificate',
  'Certificate number',
];
/** In the words of the page. */
export const certificateWords = (one: ReportPerson) =>
  one.certificate === null
    ? ''
    : {
        valid: 'Ready',
        making: 'Being made',
        failed: 'Failed',
        withdrawn: 'Withdrawn',
        none: 'No design',
      }[one.certificate];
const personTable = (one: ReportEvent): CsvCell[][] =>
  one.people.map((person) => {
    // Time is shown only when it is final. Before that it would look like an answer.
    const known = person.held && one.state === 'settled';
    return [
      one.title,
      lagosTime(one.startsAt),
      person.name,
      person.chapterId ?? '',
      person.isMember ? 'Member' : 'Not a member',
      person.held ? 'Held' : 'Given up',
      known ? Math.floor(person.seconds / 60) : '',
      known && person.seconds > 0 ? person.lateMinutes : '',
      outcomeOf(one, person),
      person.listed ? 'Yes' : 'No',
      certificateWords(person),
      person.number ?? '',
    ];
  });

const wanted = z.discriminatedUnion('report', [
  z.object({ report: z.literal('events'), from: z.iso.date(), to: z.iso.date(), reason }),
  z.object({ report: z.literal('people'), event: z.uuid(), reason }),
]);
/**
 * Writes one report as a file. Only for the Education Director, with a reason and a recent confirmation, and each one is
 * recorded. It never holds an email address, nor a row of the report that nobody has matched.
 */
export async function exportEducationReport(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'education_report:export');
  const data = parse(wanted, raw);
  const period = data.report === 'events' ? readPeriod(data.from, data.to) : null;
  if (data.report === 'events' && !period) throw new EventError('invalid_input');
  if (!recentlyConfirmed(actor)) throw new EventError('confirmation_needed');
  return db.transaction(
    async (tx) => {
      const events = period
        ? await reportOn(tx, period)
        : data.report === 'people'
          ? await describe(tx, await findEvents(tx, eq(event.id, data.event)))
          : [];
      if (!period && !events.length) throw new EventError('not_found');
      const rows = await exportRows(
        tx,
        actor,
        {
          name: `education_${data.report}`,
          permission: 'education_report:export',
          reason: data.reason,
          filter: data.report === 'people' ? { event: data.event } : { ...period! },
        },
        async () => (period ? eventTable(events) : personTable(events[0]!)),
      );
      return {
        name: period
          ? `events-${period.from}-to-${period.to}.csv`
          : `event-people-${toLagosInput(events[0]!.startsAt).slice(0, 10)}.csv`,
        body: writeCsv([period ? eventHeadings : personHeadings, ...rows]),
      };
    },
    { isolationLevel: 'repeatable read' },
  );
}

export type OwnPastEvent = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  state: 'attended' | 'absent' | 'not_known' | 'cancelled' | 'given_up';
  /** Whole minutes, once they are final. */
  minutes: number | null;
  hasCertificate: boolean;
};
const mostOwn = 50;
/** For a current member: the events that are over and where they had a place. Nothing about anyone else. */
export async function listOwnPastEvents(db: Database, actor: Actor): Promise<OwnPastEvent[]> {
  if ((await decideOwnInStanding(db, actor, 'own_registration:view', actor.userId)) !== 'allowed')
    throw new EventError('not_allowed');
  if (!eventsOpen()) return [];
  return atOneMoment(db, async (tx) => {
    const places = await tx
      .select({ id: registration.id, eventId: registration.eventId })
      .from(registration)
      .innerJoin(member, eq(member.id, registration.memberId))
      .innerJoin(event, eq(event.id, registration.eventId))
      .where(and(eq(member.userId, actor.userId), lt(event.endsAt, sql`now()`)))
      .orderBy(sql`${event.startsAt} desc`)
      .limit(mostOwn);
    if (!places.length) return [];
    const own = new Set(places.map((one) => one.id));
    const events = await describe(
      tx,
      await findEvents(
        tx,
        inArray(
          event.id,
          places.map((one) => one.eventId),
        ),
      ),
    );
    return events.reverse().map((one) => {
      // Someone may have given up a place and then taken another one.
      const mine = one.people.filter((person) => own.has(person.id));
      const person = mine.find((place) => place.held);
      const known = one.state === 'settled' && person !== undefined;
      return {
        id: one.id,
        title: one.title,
        startsAt: one.startsAt,
        endsAt: one.endsAt,
        state:
          one.state === 'cancelled'
            ? 'cancelled'
            : !person
              ? 'given_up'
              : !known
                ? 'not_known'
                : person.seconds > 0
                  ? 'attended'
                  : 'absent',
        minutes: known && person.seconds > 0 ? Math.floor(person.seconds / 60) : null,
        hasCertificate: mine.some((place) => place.certificate === 'valid'),
      };
    });
  });
}
