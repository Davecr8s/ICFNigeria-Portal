import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  attendanceImport,
  attendanceReview,
  attendanceRule,
  certificateBatch,
  certificateBatchItem,
  certificateTemplate,
  eligibilityDecision,
  eligibilityException,
  event,
  registration,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { countSeconds, judge, type Result } from './attendance-count';
import { isPrintable } from './certificate-document';
import { issueList } from './certificates';
import { listDesigns, requireOwnFile } from './designs';
import { EventError } from './errors';
import { currentImport, entriesOf, isOpen, placesOf, requireNoList } from './matching';
import {
  openRequest,
  readDecision,
  recordDecision,
  requestDetails,
  requestKinds,
  requestState,
  requireEligibility,
  tellApprovers,
  withdrawRequest,
} from './qualify-approval';
import {
  audit,
  authorise,
  certificatesOpen,
  creditOpen,
  lockEvent,
  optional,
  parse,
  reason,
  requireCertificates,
  type EventRow,
} from './shared';

const minutesOf = (seconds: number) => Math.floor(seconds / 60);
/** The reason that is kept with a decision, in words that name nobody. */
function reasonFor(result: Result, seconds: number, minimum: number, exception: string | null) {
  const time = `Attended ${minutesOf(seconds)} min ${seconds % 60} s of the ${minimum} min needed.`;
  if (result === 'absent') return 'Registered, but no attendance was found.';
  return result === 'exception' ? `${time} Exception: ${exception}` : time;
}

/** Works out where everyone with a place stands now. Saves nothing. */
async function calculate(db: Executor, row: EventRow) {
  const report = await currentImport(db, row.id);
  const [rule] = row.attendanceRuleId
    ? await db
        .select({
          id: attendanceRule.id,
          name: attendanceRule.name,
          version: attendanceRule.version,
          minutes: attendanceRule.minimumMinutes,
          scheduledOnly: attendanceRule.scheduledOnly,
          state: requestState(attendanceRule.approvalRequestId),
        })
        .from(attendanceRule)
        .where(eq(attendanceRule.id, row.attendanceRuleId))
    : [];
  const usable = rule?.state === 'approved' ? rule : null;
  const entries = report ? await entriesOf(db, report.id) : [];
  const openRows = entries.filter(isOpen).length;
  const exceptions = report
    ? await db
        .select()
        .from(eligibilityException)
        .where(
          and(
            eq(eligibilityException.importId, report.id),
            isNull(eligibilityException.withdrawnAt),
          ),
        )
    : [];
  // Without a rule, the planned time is the careful choice.
  const window = usable?.scheduledOnly === false ? null : row;
  const places = (await placesOf(db, row.id)).filter((place) => place.status === 'registered');
  const people = places.map((place) => {
    const joins = entries.filter((entry) => entry.registrationId === place.id);
    const seconds = countSeconds(joins, window);
    const exception = exceptions.find((one) => one.registrationId === place.id);
    const first = joins.length ? Math.min(...joins.map((join) => +join.joinedAt)) : null;
    const result = judge({
      seconds,
      joins: joins.length,
      minimumMinutes: usable?.minutes ?? null,
      hasReport: report !== null,
      openRows,
      hasException: exception !== undefined,
    });
    return {
      id: place.id,
      name: place.name,
      email: place.email,
      userId: place.userId,
      isMember: place.memberId !== null,
      chapterId: place.chapterId,
      joins: joins.length,
      seconds,
      /** Whole minutes after the planned start. */
      lateMinutes: first === null ? 0 : Math.max(0, minutesOf((first - +row.startsAt) / 1000)),
      result,
      exception: exception ? { id: exception.id, reason: exception.reason } : null,
    };
  });
  // What the sender read. Another answer in between makes the list a different one.
  const seen = createHash('sha256')
    .update(
      JSON.stringify([
        report?.id,
        usable?.id,
        openRows,
        people.map((one) => [one.id, one.seconds, one.result, one.exception?.id]),
      ]),
    )
    .digest('hex');
  return { report, rule: usable, openRows, people, seen };
}

/** The lists of an event, the newest first. */
const listsOf = (db: Executor, eventId: string) =>
  db
    .select({
      id: certificateBatch.id,
      request: certificateBatch.approvalRequestId,
      state: requestState(certificateBatch.approvalRequestId),
      sentAt: certificateBatch.createdAt,
      people: sql<number>`(select count(*)::int from certificate_batch_item i where i.batch_id = "certificate_batch"."id")`,
    })
    .from(certificateBatch)
    .where(eq(certificateBatch.eventId, eventId))
    .orderBy(desc(certificateBatch.createdAt));

export async function getEligibility(db: Database, actor: Actor, id: string) {
  authorise(actor, 'eligibility:prepare');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db.select().from(event).where(eq(event.id, id));
  const took = row && ['published', 'completed'].includes(row.status) && row.startsAt <= new Date();
  if (!row || !took) return null;
  const { report, people, rule, openRows, seen } = await calculate(db, row);
  const lists = await listsOf(db, id);
  return {
    event: { id, title: row.title, startsAt: row.startsAt, endsAt: row.endsAt },
    canSetRule: row.attendanceMinimumMinutes === null,
    report: report && { importedAt: report.importedAt, leftOut: report.leftOut },
    rule,
    openRows,
    seen,
    people: people.map(({ userId, ...one }) => ({ ...one, isSelf: userId === actor.userId })),
    lists: await Promise.all(
      lists.map(async (list) => ({
        ...list,
        ...(await requestDetails(db, list.request)),
        id: list.id,
      })),
    ),
    live: lists.some((list) => list.state === 'waiting' || list.state === 'approved'),
  };
}
export type Eligibility = NonNullable<Awaited<ReturnType<typeof getEligibility>>>;

/** Asks for a certificate for someone who attended, but too short. The approver sees it and decides. */
export async function askException(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  requireEligibility();
  const data = parse(z.object({ event: z.uuid(), place: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    await requireNoList(tx, row.id);
    const { report, people } = await calculate(tx, row);
    const person = people.find((one) => one.id === data.place);
    if (!person) throw new EventError('invalid_input');
    if (person.userId === actor.userId) throw new EventError('own_attendance');
    if (person.result === 'absent') throw new EventError('no_attendance');
    if (person.result !== 'too_short') throw new EventError('not_open');
    const [added] = await tx
      .insert(eligibilityException)
      .values({
        registrationId: person.id,
        eventId: row.id,
        importId: report!.id,
        reason: data.reason,
        askedBy: actor.userId,
      })
      .returning({ id: eligibilityException.id });
    await audit(tx, actor.userId, row.id, 'eligibility.exception_asked', {
      reason: data.reason,
      metadata: { exception: added!.id, registration: person.id, seconds: person.seconds },
    });
  });
}

export async function withdrawException(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  const data = parse(z.object({ event: z.uuid(), exception: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockEvent(tx, data.event);
    await requireNoList(tx, data.event);
    const rows = await tx
      .update(eligibilityException)
      .set({ withdrawnAt: new Date() })
      .where(
        and(
          eq(eligibilityException.id, data.exception),
          eq(eligibilityException.eventId, data.event),
          isNull(eligibilityException.withdrawnAt),
        ),
      )
      .returning({ id: eligibilityException.id });
    if (!rows.length) throw new EventError('not_open');
    await audit(tx, actor.userId, data.event, 'eligibility.exception_withdrawn', {
      metadata: { exception: data.exception },
    });
  });
}

const outcomes = {
  eligible: 'eligible',
  exception: 'exception',
  too_short: 'not_eligible',
  absent: 'not_eligible',
} as const;

const words = (min: number, max: number) => optional(z.string().trim().min(min).max(max));
const list = z.object({
  event: z.uuid(),
  seen: z.string(),
  reason,
  design: optional(z.uuid()),
  creditType: words(3, 80),
  creditWording: words(10, 300),
  creditAuthority: words(5, 300),
  creditEvidence: optional(z.uuid()),
});

/** The design, and credit only as someone with authority worded it. Without all four parts there is no credit. */
async function readContent(tx: Transaction, actor: Actor, data: z.output<typeof list>) {
  const { creditType, creditWording, creditAuthority, creditEvidence } = data;
  const parts = [creditType, creditWording, creditAuthority, creditEvidence];
  const given = parts.filter((part) => part !== null).length;
  if (data.design) requireCertificates();
  else if (certificatesOpen()) throw new EventError('no_design');
  if (data.design && !(await listDesigns(tx, actor)).some((one) => one.id === data.design))
    throw new EventError('no_design');
  if (given) {
    if (!creditOpen()) throw new EventError('credit_closed');
    if (decide(actor, 'certificate:credit') !== 'allowed') throw new EventError('not_allowed');
    if (given < parts.length || !data.design) throw new EventError('invalid_input');
    if (!(await isPrintable(creditType!, creditWording!))) throw new EventError('letters');
    await requireOwnFile(tx, actor, creditEvidence!, 'credit_evidence');
  }
  return {
    templateId: data.design,
    creditType,
    creditWording,
    creditAuthority,
    creditEvidenceId: creditEvidence,
  };
}

/** Records where everyone stands and sends it for approval. Nothing is issued here. */
export async function sendList(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  requireEligibility();
  const data = parse(list, input);
  return db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    if (row.endsAt > new Date()) throw new EventError('not_over');
    await requireNoList(tx, row.id);
    const { report, rule, openRows, people, seen } = await calculate(tx, row);
    if (!report) throw new EventError('no_report');
    if (!rule) throw new EventError('no_rule');
    if (openRows) throw new EventError('rows_open');
    if (seen !== data.seen) throw new EventError('changed');
    const listed = people.filter((one) => one.result === 'eligible' || one.result === 'exception');
    if (!listed.length) throw new EventError('nobody');
    const content = await readContent(tx, actor, data);
    const request = await openRequest(tx, actor, 'certificate_release', data.reason);
    const [batch] = await tx
      .insert(certificateBatch)
      .values({
        eventId: row.id,
        importId: report.id,
        ruleId: rule.id,
        ...content,
        approvalRequestId: request,
      })
      .returning({ id: certificateBatch.id });
    const decisions = await tx
      .insert(eligibilityDecision)
      .values(
        people.map((one) => ({
          registrationId: one.id,
          batchId: batch!.id,
          secondsAttended: one.seconds,
          minutesAttended: minutesOf(one.seconds),
          minimumMinutes: rule.minutes,
          outcome: outcomes[one.result as keyof typeof outcomes],
          reason: reasonFor(one.result, one.seconds, rule.minutes, one.exception?.reason ?? null),
          decidedBy: actor.userId,
        })),
      )
      .returning({
        id: eligibilityDecision.id,
        registrationId: eligibilityDecision.registrationId,
        outcome: eligibilityDecision.outcome,
      });
    await tx.insert(certificateBatchItem).values(
      decisions
        .filter((one) => one.outcome !== 'not_eligible')
        .map((one) => ({
          batchId: batch!.id,
          registrationId: one.registrationId,
          decisionId: one.id,
        })),
    );
    await tellApprovers(tx, actor, ['event', row.id], request);
    await audit(tx, actor.userId, row.id, 'eligibility.sent', {
      reason: data.reason,
      metadata: {
        list: batch!.id,
        report: report.id,
        rule: rule.id,
        design: content.templateId,
        hasCredit: content.creditType !== null,
        people: people.length,
        listed: listed.length,
        exceptions: listed.filter((one) => one.result === 'exception').length,
      },
    });
    return listed.length;
  });
}

export async function withdrawList(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'eligibility:prepare');
  const data = parse(z.object({ list: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const batch = await lockList(tx, eq(certificateBatch.id, data.list));
    await withdrawRequest(tx, batch.approvalRequestId);
    await audit(tx, actor.userId, batch.eventId, 'eligibility.withdrawn', {
      metadata: { list: batch.id },
    });
  });
}

async function lockList(tx: Transaction, which: ReturnType<typeof eq>) {
  const [batch] = await tx.select().from(certificateBatch).where(which);
  if (!batch) throw new EventError('not_found');
  await lockEvent(tx, batch.eventId);
  return batch;
}

/** Everyone who matched rows, added the report, asked for an exception or is on the list. None of them decides. */
async function involvedIn(db: Executor, batch: typeof certificateBatch.$inferSelect) {
  if (!batch.importId) return new Set<string>();
  const { rows } = await db.execute<{ id: string | null }>(sql`
    select ${attendanceImport.importedBy} id from attendance_import where id = ${batch.importId}
    union select r.decided_by from ${attendanceReview} r join attendance_entry e on e.id = r.entry_id
      where e.import_id = ${batch.importId}
    union select asked_by from eligibility_exception where import_id = ${batch.importId}
`);
  const listed = (await placesOf(db, batch.eventId)).filter((one) => one.status === 'registered');
  return new Set(
    [...rows.map(({ id }) => id), ...listed.map((one) => one.userId)].filter((id) => id !== null),
  );
}

/** The whole list is approved or returned. An approval issues its certificates in the same step. */
export async function decideList(db: Database, actor: Actor, input: unknown) {
  const data = readDecision(actor, input);
  return db.transaction(async (tx) => {
    const batch = await lockList(tx, eq(certificateBatch.approvalRequestId, data.request));
    const { words, metadata } = await recordDecision(
      tx,
      actor,
      data,
      ['event', batch.eventId],
      await involvedIn(tx, batch),
    );
    await audit(tx, actor.userId, batch.eventId, `eligibility.${data.decision}`, {
      reason: words,
      metadata: { list: batch.id, ...metadata },
    });
    const issued = data.decision === 'approved' ? await issueList(tx, actor, batch.id) : 0;
    return { decision: data.decision, issued };
  });
}

/** What the approver reads: the results as they were sent, not as they would be now. */
export async function listWaitingLists(db: Database, actor: Actor) {
  authorise(actor, 'eligibility:approve');
  const batches = await db
    .select({
      batch: certificateBatch,
      title: event.title,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      rule: attendanceRule,
      design: certificateTemplate,
    })
    .from(certificateBatch)
    .innerJoin(event, eq(event.id, certificateBatch.eventId))
    .innerJoin(attendanceRule, eq(attendanceRule.id, certificateBatch.ruleId))
    .leftJoin(certificateTemplate, eq(certificateTemplate.id, certificateBatch.templateId))
    .where(eq(requestState(certificateBatch.approvalRequestId), 'waiting'))
    .orderBy(asc(certificateBatch.createdAt));
  if (!batches.length) return [];
  const people = await db
    .select({
      id: eligibilityDecision.id,
      batchId: eligibilityDecision.batchId,
      name: registration.fullName,
      isMember: sql<boolean>`${registration.memberId} is not null`,
      seconds: eligibilityDecision.secondsAttended,
      outcome: eligibilityDecision.outcome,
      reason: eligibilityDecision.reason,
    })
    .from(eligibilityDecision)
    .innerJoin(registration, eq(registration.id, eligibilityDecision.registrationId))
    .where(
      inArray(
        eligibilityDecision.batchId,
        batches.map(({ batch }) => batch.id),
      ),
    )
    .orderBy(asc(registration.fullName));
  return Promise.all(
    batches.map(async ({ batch, rule, design, ...about }) => {
      const request = await requestDetails(db, batch.approvalRequestId);
      return {
        ...about,
        id: batch.id,
        eventId: batch.eventId,
        rule: {
          name: rule.name,
          version: rule.version,
          minutes: rule.minimumMinutes,
          scheduledOnly: rule.scheduledOnly,
        },
        request,
        design: design && { name: design.name, version: design.version },
        credit: batch.creditType
          ? {
              type: batch.creditType,
              wording: batch.creditWording!,
              authority: batch.creditAuthority!,
              evidenceId: batch.creditEvidenceId!,
            }
          : null,
        people: people.filter((one) => one.batchId === batch.id),
        involved: request.byId === actor.userId || (await involvedIn(db, batch)).has(actor.userId),
      };
    }),
  );
}
export type WaitingList = Awaited<ReturnType<typeof listWaitingLists>>[number];

export async function countWaitingApprovals(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'eligibility:approve');
  const [row] = (
    await db.execute<{ waiting: number }>(sql`
      select count(*)::int waiting from approval_request r
      where r.kind in (${sql.join(
        requestKinds.map((kind) => sql`${kind}`),
        sql`, `,
      )}) and r.withdrawn_at is null
        and not exists (select 1 from approval_decision d where d.request_id = r.id)`)
  ).rows;
  return row!.waiting;
}
