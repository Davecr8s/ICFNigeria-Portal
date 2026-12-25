import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { withinLimit } from '@/platform/auth/limits';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { event, eventSession, registration, zoomSync } from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import { JobError } from '@/platform/jobs/run';
import type { Actor } from '@/platform/permissions/policy';
import { EventError } from './errors';
import { audit, authorise, lockEvent, parse, type EventRow } from './shared';
import {
  createPracticeZoom,
  practiceAnswers,
  ZoomError,
  zoomReady,
  type ZoomGateway,
} from './zoom';

/** After this many tries without an answer, a person decides. Zoom takes only three a day for one registration. */
const tries = 3;

/**
 * Notes that Zoom should follow a change, in the same transaction as the change. Nothing here can refuse or slow a
 * place, a new time or a cancellation. A session that was typed in by hand is not touched.
 */
export async function followInZoom(
  tx: Transaction,
  eventId: string,
  registrationId: string | null = null,
) {
  const [session] = await tx
    .select({ managed: eventSession.managed })
    .from(eventSession)
    .where(eq(eventSession.eventId, eventId));
  if (!session?.managed) return;
  const [row] = await tx
    .insert(zoomSync)
    .values({ eventId, registrationId })
    .onConflictDoUpdate({
      target: [zoomSync.eventId, zoomSync.registrationId],
      set: {
        status: 'waiting',
        version: sql`${zoomSync.version} + 1`,
        attempts: 0,
        lastError: null,
        updatedAt: new Date(),
      },
    })
    .returning({ id: zoomSync.id });
  if (zoomReady()) await enqueue(tx, 'zoom.sync', { syncId: row!.id });
}

type Outcome = { done: string } | { wait: string };

async function syncSession(tx: Transaction, zoom: ZoomGateway, row: EventRow): Promise<Outcome> {
  const known = row.zoomMeetingId ?? (await zoom.findSession(row.id));
  if (row.status === 'cancelled') {
    if (known) await zoom.cancelSession(known);
    return { done: 'cancelled' };
  }
  const [session] = await tx.select().from(eventSession).where(eq(eventSession.eventId, row.id));
  const details = {
    kind: session!.kind,
    title: row.title,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
  };
  if (known) await zoom.updateSession(known, details);
  const sessionId = known ?? (await zoom.createSession(row.id, details));
  if (row.zoomMeetingId) return { done: 'updated' };
  await tx.update(event).set({ zoomMeetingId: sessionId }).where(eq(event.id, row.id));
  await audit(tx, null, row.id, 'zoom.session_created');
  // People may have registered before the session existed.
  const people = await tx
    .select({ id: registration.id })
    .from(registration)
    .where(and(eq(registration.eventId, row.id), eq(registration.status, 'registered')));
  for (const { id } of people) await followInZoom(tx, row.id, id);
  return { done: 'created' };
}

async function syncRegistration(
  db: Database,
  tx: Transaction,
  zoom: ZoomGateway,
  row: EventRow,
  registrationId: string,
): Promise<Outcome> {
  const sessionId = row.zoomMeetingId;
  if (!sessionId) return { wait: 'waiting_for_session' };
  if (row.status === 'cancelled') return { done: 'session_cancelled' };
  const [place] = await tx.select().from(registration).where(eq(registration.id, registrationId));
  const { email, fullName, status, providerRegistrantId } = place!;
  if (status === 'registered' && providerRegistrantId) return { done: 'registered' };
  const others = await tx
    .select({ status: registration.status, registrant: registration.providerRegistrantId })
    .from(registration)
    .where(
      and(
        eq(registration.eventId, row.id),
        ne(registration.id, registrationId),
        sql`lower(${registration.email}) = lower(${email})`,
      ),
    );
  // Look first, because an earlier request may have worked without an answer.
  const found = providerRegistrantId ?? (await zoom.findRegistrant(sessionId, email));
  const isOthers = others.some((other) => found !== null && other.registrant === found);

  if (status === 'cancelled') {
    // Left for the newer place of the same person, if there is one.
    const isWanted = !providerRegistrantId && others.some((other) => other.status === 'registered');
    if (found && !isOthers && !isWanted) await zoom.cancelRegistrant(sessionId, found);
    return { done: 'cancelled' };
  }
  // The person gave up a place and took another. Zoom must forget the first one before it learns the second.
  if (isOthers) throw new ZoomError('unavailable');
  if (!found && !(await withinLimit(db, 'zoomRegister', `${row.id}:${email}`)))
    return Promise.reject(new JobError('daily_limit'));
  const registrantId = found ?? (await zoom.register(sessionId, { name: fullName, email }));
  await tx
    .update(registration)
    .set({ providerRegistrantId: registrantId })
    .where(eq(registration.id, registrationId));
  return { done: found ? 'found_again' : 'registered' };
}

/**
 * Makes Zoom agree with the portal, once for each session at a time. It reads what should be true now, so the same
 * job can run twice, late or out of order.
 */
export function createZoomSync(db: Database, zoom: ZoomGateway) {
  return async ({ syncId }: { syncId: string }): Promise<string> => {
    const result = await db.transaction(async (tx) => {
      const [task] = await tx.select().from(zoomSync).where(eq(zoomSync.id, syncId));
      if (task?.status !== 'waiting') return 'nothing_to_do';
      const lock = await tx.execute<{ taken: boolean }>(
        sql`select pg_try_advisory_xact_lock(72419020, hashtext(${task.eventId})) taken`,
      );
      if (!lock.rows[0]!.taken) return new JobError('busy');
      // Read behind the lock: an earlier job may just have finished this.
      const [now] = await tx.select().from(zoomSync).where(eq(zoomSync.id, syncId));
      if (now!.status !== 'waiting') return 'nothing_to_do';
      const [row] = await tx.select().from(event).where(eq(event.id, now!.eventId));
      const settle = (values: Partial<typeof zoomSync.$inferInsert>) =>
        tx
          .update(zoomSync)
          .set({ ...values, updatedAt: new Date() })
          // A change that came in meanwhile has its own job, and stays waiting for it.
          .where(and(eq(zoomSync.id, syncId), eq(zoomSync.version, now!.version)));
      try {
        const outcome = now!.registrationId
          ? await syncRegistration(db, tx, zoom, row!, now!.registrationId)
          : await syncSession(tx, zoom, row!);
        if ('wait' in outcome) return outcome.wait;
        await settle({ status: 'done', lastError: null });
        return outcome.done;
      } catch (error) {
        const limited = error instanceof JobError && error.code === 'daily_limit';
        if (!limited && !(error instanceof ZoomError)) throw error;
        const attempts = now!.attempts + 1;
        const isOver = limited || error.code === 'refused' || attempts >= tries;
        await settle({ status: isOver ? 'failed' : 'waiting', attempts, lastError: error.code });
        return isOver ? 'failed' : new JobError(`zoom_${error.code}`);
      }
    });
    // Thrown out here, so that the number of tries is kept.
    if (result instanceof JobError) throw result;
    return result;
  };
}

const kind = z.enum(['meeting', 'webinar']);

/** Asks Zoom for a session of an approved event. */
export async function requestSession(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'zoom:manage');
  const data = parse(z.object({ event: z.uuid(), kind }), input);
  if (!zoomReady()) throw new EventError('zoom_off');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    if (row.status !== 'published' || row.startsAt <= new Date() || row.zoomMeetingId)
      throw new EventError('not_open');
    const added = await tx
      .insert(eventSession)
      .values({ eventId: row.id, kind: data.kind, managed: true, updatedBy: actor.userId })
      .onConflictDoNothing()
      .returning({ id: eventSession.eventId });
    if (!added.length) throw new EventError('not_open');
    await audit(tx, actor.userId, row.id, 'zoom.session_requested', {
      metadata: { kind: data.kind },
    });
    await followInZoom(tx, row.id);
  });
}

/** Keeps the number of a session that was made in Zoom by hand. Nothing is sent to Zoom. */
export async function setSession(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'zoom:manage');
  const data = parse(
    z.object({
      event: z.uuid(),
      kind,
      number: z
        .string()
        .transform((text) => text.replace(/[\s-]/g, ''))
        .pipe(z.string().regex(/^\d{9,12}$/)),
    }),
    input,
  );
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    const [old] = await tx.select().from(eventSession).where(eq(eventSession.eventId, row.id));
    if (row.status === 'cancelled' || old?.managed) throw new EventError('not_open');
    if (old?.kind === data.kind && row.zoomMeetingId === data.number)
      throw new EventError('nothing_new');
    if (await tx.$count(event, and(eq(event.zoomMeetingId, data.number), ne(event.id, row.id))))
      throw new EventError('session_used');
    const values = { kind: data.kind, updatedBy: actor.userId, updatedAt: new Date() };
    await tx
      .insert(eventSession)
      .values({ eventId: row.id, ...values })
      .onConflictDoUpdate({ target: eventSession.eventId, set: values });
    await tx.update(event).set({ zoomMeetingId: data.number }).where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'zoom.session_set', { metadata: { kind: data.kind } });
  });
}

/** Everything that Zoom has not caught up with, the failures first. */
export async function listZoomTasks(db: Database, actor: Actor) {
  authorise(actor, 'zoom:manage');
  return db
    .select({
      id: zoomSync.id,
      eventId: zoomSync.eventId,
      title: event.title,
      person: registration.fullName,
      placeStatus: registration.status,
      status: zoomSync.status,
      error: zoomSync.lastError,
      attempts: zoomSync.attempts,
      updatedAt: zoomSync.updatedAt,
    })
    .from(zoomSync)
    .innerJoin(event, eq(event.id, zoomSync.eventId))
    .leftJoin(registration, eq(registration.id, zoomSync.registrationId))
    .where(ne(zoomSync.status, 'done'))
    .orderBy(sql`${zoomSync.status} <> 'failed'`, asc(zoomSync.updatedAt))
    .limit(200);
}
export type ZoomTask = Awaited<ReturnType<typeof listZoomTasks>>[number];

export async function countZoomFailures(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'zoom:manage');
  return db.$count(zoomSync, eq(zoomSync.status, 'failed'));
}

export async function retryZoomTask(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'zoom:manage');
  const data = parse(z.object({ task: z.uuid() }), input);
  if (!zoomReady()) throw new EventError('zoom_off');
  await db.transaction(async (tx) => {
    const [task] = await tx.select().from(zoomSync).where(eq(zoomSync.id, data.task)).for('update');
    if (task?.status !== 'failed') throw new EventError('not_open');
    await followInZoom(tx, task.eventId, task.registrationId);
    await audit(tx, actor.userId, task.eventId, 'zoom.retried', {
      metadata: { task: task.id, error: task.lastError },
    });
  });
}

/** The session of one event, with how far Zoom has followed. */
export async function getSession(db: Executor, actor: Actor, eventId: string) {
  authorise(actor, 'zoom:manage');
  const [row] = await db
    .select({
      kind: eventSession.kind,
      managed: eventSession.managed,
      number: event.zoomMeetingId,
      status: zoomSync.status,
      behind: sql<number>`(select count(*)::int from zoom_sync z where z.event_id = "event"."id" and z.registration_id is not null and z.status <> 'done')`,
    })
    .from(eventSession)
    .innerJoin(event, eq(event.id, eventSession.eventId))
    .leftJoin(
      zoomSync,
      and(eq(zoomSync.eventId, eventSession.eventId), sql`${zoomSync.registrationId} is null`),
    )
    .where(eq(eventSession.eventId, eventId));
  return row ?? null;
}

/** Development and tests only: how the pretend Zoom behaves from now on. */
export async function getPracticeAnswer(actor: Actor) {
  authorise(actor, 'zoom:manage');
  return createPracticeZoom().answer();
}
export async function setPracticeAnswer(_db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'zoom:manage');
  const data = parse(z.object({ answer: z.enum(practiceAnswers) }), input);
  if (!zoomReady()) throw new EventError('zoom_off');
  await createPracticeZoom().setAnswer(data.answer);
}
