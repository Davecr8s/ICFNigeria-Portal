import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalRequest,
  attendanceRule,
  event,
  eventChange,
  eventGuest,
  eventJoining,
  member,
  registration,
  storedFile,
  user,
} from '@/platform/database/schema';
import { removeFile } from '@/platform/files/retention';
import { queueMessage } from '@/platform/messages/queue';
import { decide, type Actor } from '@/platform/permissions/policy';
import { EventError } from './errors';
import { askApproval, editorsOf } from './requests';
import {
  audit,
  authorise,
  fromLagosInput,
  joiningLink,
  lagos,
  lockEvent,
  mentionsCredit,
  mentionsHostAccess,
  mostPlaces,
  parse,
  reason,
  type EventRow,
} from './shared';

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' || value === undefined ? null : value), schema.nullable());
const places = z.coerce.number().int().min(1).max(mostPlaces);
const description = z.string().trim().min(10).max(5000);
const hostName = z.string().trim().min(2).max(120);
const picture = { imageAlt: z.string().trim().min(3).max(250) };

const draft = z.object({
  event: z.union([z.literal(''), z.uuid()]).default(''),
  title: z.string().trim().min(3).max(150),
  startsAt: z.string(),
  endsAt: z.string(),
  description: optional(description),
  hostName: optional(hostName),
  capacity: optional(places),
  // Undecided until someone chooses. "Invited" exists in the records, but nobody has asked for it.
  audience: optional(z.enum(['members', 'public', 'public_and_guests'])),
  rule: optional(z.uuid()),
});

function period(starts: string, ends: string) {
  const startsAt = fromLagosInput(starts);
  const endsAt = fromLagosInput(ends);
  if (!startsAt || !endsAt || endsAt <= startsAt) throw new EventError('invalid_time');
  return { startsAt, endsAt };
}

/** Starts a draft, or changes one that was not sent. */
export async function saveEvent(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'event:draft');
  const { event: id, audience, rule, startsAt, endsAt, ...text } = parse(draft, input);
  const values = {
    ...text,
    ...period(startsAt, endsAt),
    visibility: audience && (audience === 'members' ? ('members' as const) : ('public' as const)),
    guestsAllowed: audience === 'public_and_guests',
  };
  return db.transaction(async (tx) => {
    const [chosen] = rule
      ? await tx.select().from(attendanceRule).where(eq(attendanceRule.id, rule))
      : [];
    if (rule && !chosen) throw new EventError('invalid_input');
    const details = {
      ...values,
      attendanceRuleId: chosen?.id ?? null,
      attendanceMinimumMinutes: chosen?.minimumMinutes ?? null,
    };
    if (id) {
      requireDraft(await lockEvent(tx, id));
      await tx
        .update(event)
        .set({ ...details, updatedAt: new Date() })
        .where(eq(event.id, id));
      await audit(tx, actor.userId, id, 'event.changed');
      return id;
    }
    const [row] = await tx
      .insert(event)
      .values({ ...details, timeZone: lagos, createdBy: actor.userId })
      .returning({ id: event.id });
    await audit(tx, actor.userId, row!.id, 'event.drafted');
    return row!.id;
  });
}

function requireDraft(row: EventRow) {
  if (row.status !== 'draft' || row.approvalRequestId) throw new EventError('not_open');
}

/** A picture that this person added and that was not refused. Its check may still be running. */
async function ownPicture(tx: Transaction, actor: Actor, file: string) {
  const [row] = await tx
    .select({ id: storedFile.id })
    .from(storedFile)
    .where(
      and(
        eq(storedFile.id, file),
        eq(storedFile.kind, 'event_image'),
        eq(storedFile.uploadedBy, actor.userId),
        ne(storedFile.scanStatus, 'rejected'),
        isNull(storedFile.removedAt),
      ),
    );
  if (!row) throw new EventError('invalid_input');
}

export async function setPicture(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid(), file: z.uuid(), ...picture }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    requireDraft(row);
    await ownPicture(tx, actor, data.file);
    await tx
      .update(event)
      .set({ imageFileId: data.file, imageAlt: data.imageAlt, updatedAt: new Date() })
      .where(eq(event.id, row.id));
    if (row.imageFileId && row.imageFileId !== data.file)
      await removeFile(tx, actor.userId, row.imageFileId, 'Replaced in a draft');
    await audit(tx, actor.userId, row.id, 'event.changed', { metadata: { picture: data.file } });
  });
}
export async function removePicture(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    requireDraft(row);
    if (!row.imageFileId) throw new EventError('not_open');
    await tx
      .update(event)
      .set({ imageFileId: null, imageAlt: null, updatedAt: new Date() })
      .where(eq(event.id, row.id));
    await removeFile(tx, actor.userId, row.imageFileId, 'Taken out of a draft');
    await audit(tx, actor.userId, row.id, 'event.changed', { metadata: { picture: null } });
  });
}

export async function pictureReady(db: Executor, file: string | null): Promise<boolean> {
  if (!file) return true;
  const [row] = await db
    .select({ status: storedFile.scanStatus, removedAt: storedFile.removedAt })
    .from(storedFile)
    .where(eq(storedFile.id, file));
  return row?.status === 'clean' && !row.removedAt;
}

/** Sends the exact draft for approval. It cannot change while it waits. */
export async function submitEvent(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    requireDraft(row);
    const missing = [
      !row.description && 'description',
      !row.hostName && 'host',
      !row.capacity && 'number of places',
      !row.visibility && 'who can see it',
    ].filter(Boolean);
    if (missing.length) throw new EventError('incomplete', missing.join(', '));
    if (row.startsAt <= new Date()) throw new EventError('in_past');
    if (mentionsCredit(row.title, row.description, row.hostName, row.imageAlt))
      throw new EventError('credit_words');
    if (!(await pictureReady(tx, row.imageFileId))) throw new EventError('file_not_ready');
    const request = await askApproval(tx, actor, row.id, 'event_publication', data.reason);
    await tx
      .update(event)
      .set({ approvalRequestId: request, updatedAt: new Date() })
      .where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'event.sent', { reason: data.reason });
  });
}

export async function withdrawEvent(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    if (row.status !== 'draft' || !row.approvalRequestId) throw new EventError('not_open');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, row.approvalRequestId));
    await tx
      .update(event)
      .set({ approvalRequestId: null, updatedAt: new Date() })
      .where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'event.withdrawn');
  });
}

/** For a draft that nobody will use. Published events are cancelled by an approver instead. */
export async function discardEvent(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    requireDraft(row);
    const now = new Date();
    await tx
      .update(event)
      .set({ status: 'cancelled', cancelledAt: now, cancelReason: data.reason, updatedAt: now })
      .where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'event.discarded', { reason: data.reason });
  });
}

/** How to join. Education may correct it at any time, and people with a place are told. */
export async function saveJoining(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(
    z.object({
      event: z.uuid(),
      link: z.string().trim(),
      note: optional(z.string().trim().max(1000)),
    }),
    input,
  );
  const link = joiningLink(data.link);
  if (!link || (data.note && mentionsHostAccess(data.note))) throw new EventError('invalid_link');
  if (mentionsCredit(data.note)) throw new EventError('credit_words');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    if (!['draft', 'published'].includes(row.status) || row.endsAt <= new Date())
      throw new EventError('not_open');
    const [old] = await tx.select().from(eventJoining).where(eq(eventJoining.eventId, row.id));
    if (old?.link === link && old.note === data.note) throw new EventError('nothing_new');
    const values = { link, note: data.note, updatedBy: actor.userId, updatedAt: new Date() };
    await tx
      .insert(eventJoining)
      .values({ eventId: row.id, ...values })
      .onConflictDoUpdate({ target: eventJoining.eventId, set: values });
    // Never the link itself: many people may read the history.
    await audit(tx, actor.userId, row.id, 'event.joining_changed');
    if (row.status === 'published')
      await tellEveryone(tx, row.id, 'event.joining_changed', String(values.updatedAt.getTime()));
  });
}

/** One message to each person with a place. The key makes a repeat harmless. */
export async function tellEveryone(
  tx: Transaction,
  eventId: string,
  kind: 'event.rescheduled' | 'event.cancelled' | 'event.joining_changed',
  key: string,
) {
  const people = await tx
    .select({ userId: member.userId, guestId: registration.guestId })
    .from(registration)
    .leftJoin(member, eq(member.id, registration.memberId))
    .where(and(eq(registration.eventId, eventId), eq(registration.status, 'registered')));
  for (const { userId, guestId } of people) {
    const to = userId ?? (guestId && { guest: guestId });
    if (to)
      await queueMessage(tx, { kind, to, about: ['event', eventId], key: `${eventId}:${key}` });
  }
}

const change = z.object({
  event: z.uuid(),
  startsAt: z.string(),
  endsAt: z.string(),
  description,
  hostName,
  capacity: places,
  file: optional(z.uuid()),
  imageAlt: optional(picture.imageAlt),
  reason,
});

/** Asks for new details of a published event. People keep seeing the approved ones until it is approved. */
export async function proposeChange(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const { event: id, reason: why, file, startsAt, endsAt, ...rest } = parse(change, input);
  const times = period(startsAt, endsAt);
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, id);
    if (row.status !== 'published' || row.startsAt <= new Date()) throw new EventError('not_open');
    if (await waitingChange(tx, id)) throw new EventError('change_open');
    const imageFileId = file ?? row.imageFileId;
    if (file) await ownPicture(tx, actor, file);
    if (imageFileId && !rest.imageAlt) throw new EventError('incomplete', 'what the picture shows');
    const next = { ...rest, ...times, imageFileId, imageAlt: imageFileId ? rest.imageAlt : null };
    if (times.startsAt <= new Date()) throw new EventError('in_past');
    if (mentionsCredit(next.description, next.hostName, next.imageAlt))
      throw new EventError('credit_words');
    if (next.capacity < (await placesTaken(tx, id))) throw new EventError('too_few_places');
    const same = (Object.keys(next) as (keyof typeof next)[]).every(
      (name) => String(next[name]) === String(row[name]),
    );
    if (same) throw new EventError('nothing_new');
    const request = await askApproval(tx, actor, id, 'event_change', why);
    await tx.insert(eventChange).values({ eventId: id, ...next, approvalRequestId: request });
    await audit(tx, actor.userId, id, 'event.change_sent', { reason: why });
  });
}

export async function waitingChange(db: Executor, eventId: string) {
  const [row] = await db
    .select()
    .from(eventChange)
    .where(and(eq(eventChange.eventId, eventId), eq(eventChange.status, 'waiting')));
  return row;
}
export async function placesTaken(db: Executor, eventId: string): Promise<number> {
  return db.$count(
    registration,
    and(eq(registration.eventId, eventId), eq(registration.status, 'registered')),
  );
}

export async function withdrawChange(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:draft');
  const data = parse(z.object({ event: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockEvent(tx, data.event);
    if (!(await endWaitingChange(tx, data.event))) throw new EventError('not_open');
    await audit(tx, actor.userId, data.event, 'event.change_withdrawn');
  });
}
/** Takes back a change that nobody decided. */
export async function endWaitingChange(tx: Transaction, eventId: string): Promise<boolean> {
  const open = await waitingChange(tx, eventId);
  if (!open) return false;
  const now = new Date();
  await tx
    .update(approvalRequest)
    .set({ withdrawnAt: now })
    .where(eq(approvalRequest.id, open.approvalRequestId));
  await tx
    .update(eventChange)
    .set({ status: 'withdrawn', settledAt: now })
    .where(eq(eventChange.id, open.id));
  return true;
}

export const listRules = async (db: Database, actor: Actor) => {
  authorise(actor, 'event:draft');
  return db
    .select({
      id: attendanceRule.id,
      name: attendanceRule.name,
      minutes: attendanceRule.minimumMinutes,
    })
    .from(attendanceRule)
    .orderBy(asc(attendanceRule.name));
};

export type EventState = 'draft' | 'waiting' | 'published' | 'ended' | 'cancelled';
export const stateOf = (row: EventRow, now = new Date()): EventState =>
  row.status === 'completed' || (row.status === 'published' && row.endsAt <= now)
    ? 'ended'
    : row.status === 'draft' && row.approvalRequestId
      ? 'waiting'
      : row.status;

/** Every event for the people who prepare or approve them, the latest first. No joining link. */
export async function listEvents(db: Database, actor: Actor) {
  authorise(actor, 'event:view');
  const rows = await db
    .select({
      row: event,
      taken: sql<number>`(select count(*)::int from registration r where r.event_id = "event"."id" and r.status = 'registered')`,
      changeWaits: sql<boolean>`exists (select 1 from event_change c where c.event_id = "event"."id" and c.status = 'waiting')`,
    })
    .from(event)
    .orderBy(desc(event.startsAt))
    .limit(300);
  return rows.map(({ row, ...more }) => ({ ...row, ...more, state: stateOf(row) }));
}
export type EventListRow = Awaited<ReturnType<typeof listEvents>>[number];

const requester = async (db: Executor, id: string) => {
  const [row] = await db
    .select({
      id: approvalRequest.id,
      reason: approvalRequest.reason,
      by: user.name,
      askedAt: approvalRequest.createdAt,
    })
    .from(approvalRequest)
    .innerJoin(user, eq(user.id, approvalRequest.requestedBy))
    .where(eq(approvalRequest.id, id));
  return row!;
};

/** One event in full, for the people who prepare or approve it. Only those who prepare it get the joining link. */
export async function getEvent(db: Database, actor: Actor, id: string) {
  authorise(actor, 'event:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db.select().from(event).where(eq(event.id, id));
  if (!row) return null;
  const waiting = await waitingChange(db, id);
  const [joining] = await db.select().from(eventJoining).where(eq(eventJoining.eventId, id));
  const [rule] = row.attendanceRuleId
    ? await db.select().from(attendanceRule).where(eq(attendanceRule.id, row.attendanceRuleId))
    : [];
  return {
    ...row,
    state: stateOf(row),
    taken: await placesTaken(db, id),
    pictureReady: await pictureReady(db, row.imageFileId),
    rule: rule ? { name: rule.name, minutes: rule.minimumMinutes } : null,
    request: row.approvalRequestId ? await requester(db, row.approvalRequestId) : null,
    change: waiting && {
      ...waiting,
      pictureReady: await pictureReady(db, waiting.imageFileId),
      request: await requester(db, waiting.approvalRequestId),
    },
    joiningReady: Boolean(joining),
    joining:
      joining && decide(actor, 'event:draft') === 'allowed'
        ? { link: joining.link, note: joining.note }
        : null,
    /** Nobody decides about an event that they had a hand in. */
    hadAHand: (await editorsOf(db, row)).has(actor.userId),
  };
}
export type EventView = NonNullable<Awaited<ReturnType<typeof getEvent>>>;

/** Everything on the approvals page that nobody has decided. */
export async function listWaitingEvents(db: Database, actor: Actor): Promise<EventView[]> {
  authorise(actor, 'event:approve');
  const rows = await db
    .select({ id: event.id })
    .from(event)
    .where(
      or(
        and(eq(event.status, 'draft'), sql`${event.approvalRequestId} is not null`),
        inArray(
          event.id,
          db
            .select({ id: eventChange.eventId })
            .from(eventChange)
            .where(eq(eventChange.status, 'waiting')),
        ),
      ),
    )
    .orderBy(asc(event.startsAt));
  const views = await Promise.all(rows.map(({ id }) => getEvent(db, actor, id)));
  return views.filter((view) => view !== null);
}

/** Who has a place. Only for Education, which owns the event. */
export async function listAttendees(db: Database, actor: Actor, eventId: string) {
  authorise(actor, 'event_attendee:view');
  return db
    .select({
      id: registration.id,
      name: registration.fullName,
      email: registration.email,
      chapterId: member.chapterId,
      isMember: sql<boolean>`${registration.memberId} is not null`,
      registeredAt: registration.createdAt,
    })
    .from(registration)
    .leftJoin(member, eq(member.id, registration.memberId))
    .leftJoin(eventGuest, eq(eventGuest.id, registration.guestId))
    .where(and(eq(registration.eventId, eventId), eq(registration.status, 'registered')))
    .orderBy(asc(registration.createdAt));
}
