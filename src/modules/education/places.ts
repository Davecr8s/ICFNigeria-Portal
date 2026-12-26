import { and, asc, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { withinLimit } from '@/platform/auth/limits';
import { readGuestToken } from '@/platform/auth/links';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  event,
  eventGuest,
  eventJoining,
  member,
  registration,
  storedFile,
  user,
} from '@/platform/database/schema';
import { wideCopy } from '@/platform/files/inspect';
import { sha256 } from '@/platform/files/upload';
import { queueMessage } from '@/platform/messages/queue';
import { decide, type Actor } from '@/platform/permissions/policy';
import { decideOwnInStanding, getStanding } from '@/platform/permissions/standing';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { EventError } from './errors';
import { placesTaken, waitingChange } from './events';
import { followInZoom } from './zoom-sync';
import { authorise, eventsOpen, lockEvent, parse, requireOpen, type EventRow } from './shared';

/** How long the link in a guest's first email can turn the request into a place. */
export const guestHours = 24;

/** What people outside the team may know about an event. Nothing here says how to join or who comes. */
const shown = {
  id: event.id,
  title: event.title,
  description: event.description,
  hostName: event.hostName,
  startsAt: event.startsAt,
  endsAt: event.endsAt,
  visibility: event.visibility,
  guestsAllowed: event.guestsAllowed,
  capacity: event.capacity,
  status: event.status,
  imageAlt: event.imageAlt,
  taken: sql<number>`(select count(*)::int from registration r where r.event_id = "event"."id" and r.status = 'registered')`,
};
type Row = Awaited<ReturnType<typeof findShown>>[number];
/** Published, or cancelled after it was published. A draft is never found here. */
const wasPublished = and(
  isNotNull(event.publishedAt),
  inArray(event.status, ['published', 'cancelled', 'completed']),
);
const findShown = (db: Executor, audience: 'public' | 'members', id?: string) =>
  db
    .select(shown)
    .from(event)
    .where(
      and(
        wasPublished,
        inArray(event.visibility, audience === 'public' ? ['public'] : ['public', 'members']),
        id ? eq(event.id, id) : gt(event.endsAt, sql`now()`),
      ),
    )
    .orderBy(asc(event.startsAt))
    .limit(id ? 1 : 200);

function present({ taken, capacity, status, ...row }: Row, now = new Date()) {
  const left = Math.max(0, (capacity ?? 0) - taken);
  const state =
    status === 'cancelled'
      ? ('cancelled' as const)
      : row.endsAt <= now
        ? ('ended' as const)
        : row.startsAt <= now
          ? ('started' as const)
          : left === 0
            ? ('full' as const)
            : ('open' as const);
  return { ...row, left, state };
}
export type PublicEvent = ReturnType<typeof present>;

/** For anyone. Only events that were approved as public. */
export async function listPublicEvents(db: Database): Promise<PublicEvent[]> {
  if (!eventsOpen()) return [];
  return (await findShown(db, 'public')).map((row) => present(row));
}
export async function getPublicEvent(db: Database, id: string): Promise<PublicEvent | null> {
  if (!eventsOpen() || !z.uuid().safeParse(id).success) return null;
  const [row] = await findShown(db, 'public', id);
  return row ? present(row) : null;
}

/** The member's own open place on each event. */
const ownPlace = (db: Executor, userId: string, eventId?: string) =>
  db
    .select({ id: registration.id, eventId: registration.eventId })
    .from(registration)
    .innerJoin(member, eq(member.id, registration.memberId))
    .where(
      and(
        eq(member.userId, userId),
        eq(registration.status, 'registered'),
        eventId ? eq(registration.eventId, eventId) : undefined,
      ),
    );

async function requireCurrent(
  db: Executor,
  actor: Actor,
  permission: 'own_registration:view' | 'own_registration:change',
) {
  if ((await decideOwnInStanding(db, actor, permission, actor.userId)) !== 'allowed')
    throw new EventError('not_allowed');
}

/** For a current member: public events and those for members, with their own place. */
export async function listMemberEvents(db: Database, actor: Actor) {
  await requireCurrent(db, actor, 'own_registration:view');
  if (!eventsOpen()) return [];
  const own = new Set((await ownPlace(db, actor.userId)).map((row) => row.eventId));
  return (await findShown(db, 'members')).map((row) => ({
    ...present(row),
    hasPlace: own.has(row.id),
  }));
}

/** How to join, for someone whose place was checked just before. Gone once the event is cancelled or over. */
async function joiningFor(db: Executor, row: PublicEvent) {
  if (row.state === 'cancelled' || row.state === 'ended') return null;
  const [joining] = await db
    .select({ link: eventJoining.link, note: eventJoining.note })
    .from(eventJoining)
    .where(eq(eventJoining.eventId, row.id));
  return joining ?? null;
}

export async function getMemberEvent(db: Database, actor: Actor, id: string) {
  await requireCurrent(db, actor, 'own_registration:view');
  if (!eventsOpen() || !z.uuid().safeParse(id).success) return null;
  const [row] = await findShown(db, 'members', id);
  if (!row) return null;
  const view = present(row);
  const hasPlace = (await ownPlace(db, actor.userId, id)).length > 0;
  return { ...view, hasPlace, joining: hasPlace ? await joiningFor(db, view) : null };
}

/** Refuses unless someone could take a place now. The event must be locked. */
async function requirePlace(tx: Transaction, row: EventRow, audience: 'members' | 'guests') {
  const seen =
    audience === 'guests'
      ? row.visibility === 'public'
      : row.visibility === 'public' || row.visibility === 'members';
  if (row.status !== 'published' || !seen) throw new EventError('not_found');
  if (audience === 'guests' && !row.guestsAllowed) throw new EventError('members_only');
  if (row.startsAt <= new Date()) throw new EventError('started');
  if ((await placesTaken(tx, row.id)) >= (row.capacity ?? 0)) throw new EventError('full');
}

const auditPlace = (
  tx: Transaction,
  actorId: string | null,
  id: string,
  action: 'place.taken' | 'place.cancelled',
  metadata: { event: string; guest: boolean },
) => recordAudit(tx, { actorId, action, targetType: 'registration', targetId: id, metadata });

const which = z.object({ event: z.uuid() });

/** Takes a place, once. Asking again changes nothing. */
export async function registerMember(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<'taken' | 'had_place'> {
  authorise(actor, 'own_registration:change');
  const data = parse(which, input);
  requireOpen();
  await requireCurrent(db, actor, 'own_registration:change');
  if (!(await withinLimit(db, 'eventPlace', actor.userId))) throw new EventError('too_many');
  return db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    if ((await ownPlace(tx, actor.userId, row.id)).length) return 'had_place';
    await requirePlace(tx, row, 'members');
    const [person] = await tx
      .select({
        id: member.id,
        name: member.fullName,
        email: user.email,
        verified: user.emailVerified,
      })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.userId, actor.userId));
    if (!person?.verified) throw new EventError('not_allowed');
    if (await hasAddress(tx, row.id, person.email)) throw new EventError('already_guest');
    const [place] = await tx
      .insert(registration)
      .values({ eventId: row.id, memberId: person.id, fullName: person.name, email: person.email })
      .returning({ id: registration.id });
    await auditPlace(tx, actor.userId, place!.id, 'place.taken', { event: row.id, guest: false });
    await followInZoom(tx, row.id, place!.id);
    await queueMessage(tx, {
      kind: 'event.registered',
      to: actor.userId,
      about: ['event', row.id],
      key: place!.id,
    });
    return 'taken';
  });
}

export async function cancelOwnPlace(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'own_registration:change');
  const data = parse(which, input);
  requireOpen();
  await requireCurrent(db, actor, 'own_registration:change');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    const [place] = await ownPlace(tx, actor.userId, row.id);
    if (!place) throw new EventError('not_open');
    await giveUp(tx, row, place.id);
    await auditPlace(tx, actor.userId, place.id, 'place.cancelled', {
      event: row.id,
      guest: false,
    });
    await queueMessage(tx, {
      kind: 'event.place_cancelled',
      to: actor.userId,
      about: ['event', row.id],
      key: place.id,
    });
  });
}
async function giveUp(tx: Transaction, row: EventRow, placeId: string) {
  if (row.status !== 'published') throw new EventError('not_open');
  if (row.startsAt <= new Date()) throw new EventError('started');
  await tx
    .update(registration)
    .set({ status: 'cancelled', cancelledAt: new Date() })
    .where(eq(registration.id, placeId));
  await followInZoom(tx, row.id, placeId);
}

const findAddress = (tx: Executor, eventId: string, email: string) =>
  tx
    .select({
      memberId: registration.memberId,
      guestId: registration.guestId,
      userId: member.userId,
    })
    .from(registration)
    .leftJoin(member, eq(member.id, registration.memberId))
    .where(
      and(
        eq(registration.eventId, eventId),
        eq(registration.status, 'registered'),
        sql`lower(${registration.email}) = lower(${email})`,
      ),
    );
const hasAddress = async (tx: Executor, eventId: string, email: string) =>
  (await findAddress(tx, eventId, email)).length > 0;

const guest = z.object({
  event: z.uuid(),
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

/**
 * Someone without a membership asks for a place. The answer is the same whether or not the address is known, and
 * nothing is held until the emailed link is used.
 */
export async function askGuestPlace(db: Database, input: unknown, network: string): Promise<void> {
  requireOpen();
  const data = parse(guest, input);
  if (
    !(await withinLimit(db, 'guestNetwork', network)) ||
    !(await withinLimit(db, 'guestEmail', data.email))
  )
    throw new EventError('too_many');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    // First, so that a full event does not answer differently for someone who has a place.
    await requirePlace(tx, row, 'guests');
    const [known] = await findAddress(tx, row.id, data.email);
    if (known) {
      const to = known.userId ?? (known.guestId && { guest: known.guestId });
      if (to)
        await queueMessage(tx, {
          kind: 'event.place_reminder',
          to,
          about: ['event', row.id],
          key: `${row.id}:${Date.now()}`,
        });
      return;
    }
    const values = {
      fullName: data.name,
      askedAt: new Date(),
      privacyVersion: getEnv().PRIVACY_NOTICE_VERSION ?? null,
    };
    // The event is locked, so two requests for one address cannot cross.
    const [again] = await tx
      .update(eventGuest)
      .set(values)
      .where(
        and(
          eq(eventGuest.eventId, row.id),
          sql`lower(${eventGuest.email}) = ${data.email}`,
          isNull(eventGuest.confirmedAt),
        ),
      )
      .returning({ id: eventGuest.id });
    const [asked] = again
      ? [again]
      : await tx
          .insert(eventGuest)
          .values({ eventId: row.id, email: data.email, ...values })
          .returning({ id: eventGuest.id });
    await queueMessage(tx, {
      kind: 'event.guest_confirm',
      to: { guest: asked!.id },
      about: ['event', row.id],
      key: `${asked!.id}:${values.askedAt.getTime()}`,
    });
  });
}

/** What the private link opens: a request to confirm, a place, or nothing. */
export async function openGuestPlace(db: Database, token: unknown) {
  const id = readGuestToken(token);
  if (!id || !eventsOpen()) return null;
  const [asked] = await db.select().from(eventGuest).where(eq(eventGuest.id, id));
  if (!asked) return null;
  const [row] = await findShown(db, 'public', asked.eventId);
  if (!row) return null;
  const view = present(row);
  const [place] = await db
    .select({ status: registration.status })
    .from(registration)
    .where(eq(registration.guestId, id));
  const step = place
    ? place.status
    : askedTooLongAgo(asked.askedAt)
      ? ('expired' as const)
      : ('confirm' as const);
  return {
    step,
    name: asked.fullName,
    event: view,
    joining: step === 'registered' ? await joiningFor(db, view) : null,
  };
}
const askedTooLongAgo = (at: Date) => at.getTime() < Date.now() - guestHours * 3_600_000;

async function lockGuest(tx: Transaction, id: string) {
  const [found] = await tx.select().from(eventGuest).where(eq(eventGuest.id, id));
  if (!found) throw new EventError('link_expired');
  const row = await lockEvent(tx, found.eventId);
  // Read again behind the lock, because the same link may have been pressed twice.
  const [asked] = await tx.select().from(eventGuest).where(eq(eventGuest.id, id)).for('update');
  const [place] = await tx.select().from(registration).where(eq(registration.guestId, id));
  return { row, asked: asked!, place };
}

/** Pressing the button proves the address, because only its owner has the link. */
export async function confirmGuestPlace(db: Database, token: unknown): Promise<void> {
  requireOpen();
  const id = readGuestToken(token);
  if (!id) throw new EventError('link_expired');
  await db.transaction(async (tx) => {
    const { row, asked, place } = await lockGuest(tx, id);
    if (place?.status === 'registered') return;
    if (place || askedTooLongAgo(asked.askedAt)) throw new EventError('link_expired');
    await requirePlace(tx, row, 'guests');
    if (await hasAddress(tx, row.id, asked.email)) throw new EventError('already_guest');
    await tx.update(eventGuest).set({ confirmedAt: new Date() }).where(eq(eventGuest.id, id));
    const [added] = await tx
      .insert(registration)
      .values({ eventId: row.id, guestId: id, fullName: asked.fullName, email: asked.email })
      .returning({ id: registration.id });
    await auditPlace(tx, null, added!.id, 'place.taken', { event: row.id, guest: true });
    await followInZoom(tx, row.id, added!.id);
    await queueMessage(tx, {
      kind: 'event.registered',
      to: { guest: id },
      about: ['event', row.id],
      key: added!.id,
    });
  });
}
export async function cancelGuestPlace(db: Database, token: unknown): Promise<void> {
  requireOpen();
  const id = readGuestToken(token);
  if (!id) throw new EventError('link_expired');
  await db.transaction(async (tx) => {
    const { row, place } = await lockGuest(tx, id);
    if (place?.status !== 'registered') throw new EventError('not_open');
    await giveUp(tx, row, place.id);
    await auditPlace(tx, null, place.id, 'place.cancelled', { event: row.id, guest: true });
    await queueMessage(tx, {
      kind: 'event.place_cancelled',
      to: { guest: id },
      about: ['event', row.id],
      key: place.id,
    });
  });
}

/**
 * A smaller copy of the approved picture, for whoever may see the event. Someone who prepares or approves events also
 * gets it before it is approved, and the one of a waiting change.
 */
export async function readPicture(
  db: Database,
  actor: Actor | null,
  id: string,
  { change = false, small = false }: { change?: boolean; small?: boolean } = {},
  storage: PrivateStorage = createStorage(getEnv()),
): Promise<Uint8Array | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const staff = decide(actor, 'event:view') === 'allowed';
  let file: string | null | undefined;
  if (staff) {
    const [row] = await db.select({ file: event.imageFileId }).from(event).where(eq(event.id, id));
    file = change ? (await waitingChange(db, id))?.imageFileId : row?.file;
  } else if (eventsOpen() && !change) {
    const current =
      actor &&
      decide(actor, 'own_registration:view') === 'allowed' &&
      (await getStanding(db, actor.userId)) === 'current';
    const [row] = await db
      .select({ file: event.imageFileId })
      .from(event)
      .where(
        and(
          eq(event.id, id),
          wasPublished,
          or(eq(event.visibility, 'public'), current ? eq(event.visibility, 'members') : undefined),
        ),
      );
    file = row?.file;
  }
  if (!file) return null;
  const [stored] = await db.select().from(storedFile).where(eq(storedFile.id, file));
  if (stored?.scanStatus !== 'clean' || stored.removedAt) return null;
  const body = await storage.get(stored.storageKey);
  return body && sha256(body) === stored.releasedSha256 ? wideCopy(body, small ? 800 : 1200) : null;
}
