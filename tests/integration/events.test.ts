import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, desc, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  askGuestPlace,
  cancelEvent,
  cancelGuestPlace,
  cancelOwnPlace,
  confirmGuestPlace,
  decideEvent,
  discardEvent,
  getEvent,
  getMemberEvent,
  getPublicEvent,
  listAttendees,
  listEvents,
  listMemberEvents,
  listPublicEvents,
  listWaitingEvents,
  openGuestPlace,
  proposeChange,
  readPicture,
  registerMember,
  removePicture,
  saveEvent,
  saveJoining,
  setPicture,
  submitEvent,
  toLagosInput,
  withdrawChange,
  withdrawEvent,
} from '@/modules/education';
import { createGuestToken } from '@/platform/auth/links';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  approvalDecision,
  auditEvent,
  chapterStatusChange,
  event,
  eventChange,
  eventGuest,
  member,
  membershipTerm,
  notification,
  storedFile,
} from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { createFileCheck } from '@/platform/files/check';
import { decideFile } from '@/platform/files/access';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { png } from '../sample-files';
import { createPerson } from './people';

// Every event, host and person here is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
let folder: string;
let storage: ReturnType<typeof createStorage>;
let team: Actor;
let education: Actor;
let director: Actor;
let finance: Actor;
let admin: Actor;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-events-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  [team, education, director, finance, admin] = (await Promise.all([
    as('education_team'),
    as('education_director'),
    as('membership_director'),
    as('finance_director'),
    as('it_admin'),
  ])) as [Actor, Actor, Actor, Actor, Actor];
});
beforeEach(() => {
  settings.current = { EVENTS_MODE: 'open' };
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const why = 'A good reason';
const hour = 3_600_000;
const lagos = (hours: number) => toLagosInput(new Date(Date.now() + hours * hour));
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );
const details = (more: object = {}) => ({
  title: `Invented event ${randomUUID().slice(0, 8)}`,
  description: 'An invented event about listening.',
  hostName: 'Host Example',
  startsAt: lagos(48),
  endsAt: lagos(50),
  capacity: '3',
  audience: 'public_and_guests',
  ...more,
});
const draft = (more: object = {}, by = team) => saveEvent(db, by, details(more));
const requestOf = async (id: string) => {
  const view = (await getEvent(db, director, id))!;
  return (view.change ?? view).request!.id;
};
const decide = async (id: string, by = director, more: object = {}) =>
  decideEvent(db, by, {
    event: id,
    request: await requestOf(id),
    decision: 'approved',
    reason: why,
    ...more,
  });
async function published(more: object = {}) {
  const id = await draft(more);
  await submitEvent(db, team, { event: id, reason: why });
  await decide(id);
  return id;
}
const change = (more: object = {}) => ({
  description: 'An invented event about listening.',
  hostName: 'Host Example',
  startsAt: lagos(72),
  endsAt: lagos(74),
  capacity: '3',
  reason: why,
  ...more,
});
async function memberWith(status: 'active' | 'suspended' | 'no_term' = 'active') {
  const actor = await as('member');
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(member)
      .values({
        fullName: 'Attendee Example',
        userId: actor.userId,
        chapterId: `T-${randomUUID().slice(0, 8)}`,
      })
      .returning();
    await tx.insert(chapterStatusChange).values({
      memberId: row!.id,
      toStatus: status === 'suspended' ? 'suspended' : 'active',
      reason: why,
    });
    if (status !== 'no_term')
      await tx.insert(membershipTerm).values({
        memberId: row!.id,
        tierCode: 'T',
        startsOn: lagos(-240).slice(0, 10),
        endsOn: lagos(2400).slice(0, 10),
      });
  });
  return actor;
}
const address = () => `${randomUUID()}@example.test`;
const network = () => randomUUID();
/** Asks as a guest and returns the token that the email would carry. */
async function asked(id: string, email = address()) {
  await askGuestPlace(db, { event: id, name: 'Guest Example', email }, network());
  const [row] = await db
    .select()
    .from(eventGuest)
    .where(and(eq(eventGuest.eventId, id), eq(eventGuest.email, email)))
    .orderBy(desc(eventGuest.askedAt));
  return { email, id: row!.id, token: createGuestToken(row!.id) };
}
const messagesAbout = async (id: string) =>
  (
    await db
      .select()
      .from(notification)
      .where(and(eq(notification.targetType, 'event'), eq(notification.targetId, id)))
      .orderBy(notification.createdAt)
  ).map((row) => ({ ...row, to: row.recipientUserId ?? row.recipientGuestId }));
const toldOf = async (id: string, kind: string) =>
  (await messagesAbout(id)).filter((row) => row.kind === kind).map((row) => row.to);
const history = async (id: string) =>
  db
    .select()
    .from(auditEvent)
    .where(and(eq(auditEvent.targetType, 'event'), eq(auditEvent.targetId, id)))
    .orderBy(auditEvent.id);
async function picture(by = team, body?: Uint8Array) {
  const added = await receiveUpload(
    db,
    by,
    { kind: 'event_image', name: 'a.png', bytes: body ?? (await png()) },
    storage,
  );
  if (!added.ok) throw new Error(added.problem);
  return added.fileId;
}
const check = (fileId: string) =>
  createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))({ fileId });

describe('preparing an event', () => {
  it('is only for Education', async () => {
    const id = await draft();
    for (const role of roles.filter((one) => !one.startsWith('education'))) {
      const actor = actorWith([role], { userId: director.userId });
      for (const work of [
        () => saveEvent(db, actor, details()),
        () => submitEvent(db, actor, { event: id, reason: why }),
        () => withdrawEvent(db, actor, { event: id }),
        () => discardEvent(db, actor, { event: id, reason: why }),
        () => saveJoining(db, actor, { event: id, link: 'https://x.example.test/j/1' }),
        () => proposeChange(db, actor, { event: id, ...change() }),
        () => withdrawChange(db, actor, { event: id }),
        () => setPicture(db, actor, { event: id, file: id, imageAlt: 'A picture' }),
        () => removePicture(db, actor, { event: id }),
        () => listAttendees(db, actor, id),
      ])
        expect(await refusal(work()), role).toBe('not_allowed');
    }
  });

  it('keeps the Lagos time as the right moment in UTC', async () => {
    const id = await draft({ startsAt: '2035-07-01T18:00', endsAt: '2035-07-01T19:30' });
    const [row] = await db.select().from(event).where(eq(event.id, id));
    expect(row).toMatchObject({
      startsAt: new Date('2035-07-01T17:00Z'),
      endsAt: new Date('2035-07-01T18:30Z'),
      timeZone: 'Africa/Lagos',
      status: 'draft',
      creditStatement: null,
      attendanceMinimumMinutes: null,
    });
  });

  it('refuses times that make no sense, and numbers of places that are not possible', async () => {
    expect(await refusal(draft({ endsAt: lagos(47) }))).toBe('invalid_time');
    expect(await refusal(draft({ startsAt: '2027-02-30T10:00' }))).toBe('invalid_time');
    for (const capacity of ['0', '-1', '1.5', '1001', 'many'])
      expect(await refusal(draft({ capacity })), capacity).toBe('invalid_input');
    expect(await refusal(draft({ audience: 'invited' }))).toBe('invalid_input');
    expect(await refusal(draft({ rule: randomUUID() }))).toBe('invalid_input');
  });

  it('can stay unfinished, but is sent only when it is whole, ahead and free of credit claims', async () => {
    const send = (id: string) => refusal(submitEvent(db, team, { event: id, reason: why }));
    const bare = await draft({ description: '', hostName: '', capacity: '', audience: '' });
    expect(await send(bare)).toBe('incomplete');
    expect(await send(await draft({ startsAt: lagos(-2), endsAt: lagos(2) }))).toBe('in_past');
    expect(await send(await draft({ description: 'This webinar gives 2 CCE points.' }))).toBe(
      'credit_words',
    );
    expect(await send(await draft({ title: 'Earn CCEs with us' }))).toBe('credit_words');
  });

  it('cannot change while it waits, and tells the Membership Director', async () => {
    const id = await draft();
    await submitEvent(db, team, { event: id, reason: why });
    expect(await refusal(saveEvent(db, team, { event: id, ...details() }))).toBe('not_open');
    expect(await refusal(submitEvent(db, team, { event: id, reason: why }))).toBe('not_open');
    expect(await toldOf(id, 'event.approval_waiting')).toContain(director.userId);
    expect(await toldOf(id, 'event.approval_waiting')).not.toContain(finance.userId);
    const old = await requestOf(id);
    await withdrawEvent(db, team, { event: id });
    await saveEvent(db, team, { event: id, ...details({ title: 'Changed since' }) });
    await submitEvent(db, team, { event: id, reason: why });
    // A decision made on the page of the first version does not count for the second.
    expect(await refusal(decide(id, director, { request: old }))).toBe('changed');
  });

  it('can be thrown away, and is never shown', async () => {
    const id = await draft();
    await discardEvent(db, team, { event: id, reason: why });
    expect(await getPublicEvent(db, id)).toBeNull();
    expect((await listPublicEvents(db)).map((row) => row.id)).not.toContain(id);
    expect(await refusal(submitEvent(db, team, { event: id, reason: why }))).toBe('not_open');
  });
});

describe('approval', () => {
  it('is closed to everyone but the Membership Director and those who step in', async () => {
    const id = await draft();
    await submitEvent(db, team, { event: id, reason: why });
    const request = await requestOf(id);
    const may = ['membership_director', 'finance_director', 'education_director', 'it_admin'];
    for (const role of roles.filter((one) => !may.includes(one))) {
      const actor = await as(role);
      const input = { event: id, request, decision: 'approved', reason: why, away: why };
      expect(await refusal(decideEvent(db, actor, input)), role).toBe('not_allowed');
      expect(await refusal(cancelEvent(db, actor, input)), role).toBe('not_allowed');
      expect(await refusal(listWaitingEvents(db, actor)), role).toBe('not_allowed');
    }
  });

  it('by the Membership Director publishes the event as it was sent', async () => {
    const id = await draft();
    expect(await getPublicEvent(db, id)).toBeNull();
    await submitEvent(db, team, { event: id, reason: why });
    expect(await getPublicEvent(db, id)).toBeNull();
    await decide(id);
    expect(await getPublicEvent(db, id)).toMatchObject({ state: 'open', left: 3 });
    expect(await toldOf(id, 'event.approval_decided')).toEqual([team.userId]);
    expect(await toldOf(id, 'event.stand_in')).toEqual([]);
    expect((await history(id)).map((row) => row.action)).toEqual([
      'event.drafted',
      'event.sent',
      'event.approved',
    ]);
    expect(
      await refusal(
        decideEvent(db, director, { event: id, request: id, decision: 'approved', reason: why }),
      ),
    ).toBe('not_open');
  });

  it('can return it, and the next version needs a new decision', async () => {
    const id = await draft();
    await submitEvent(db, team, { event: id, reason: why });
    await decide(id, director, { decision: 'returned' });
    expect(await getPublicEvent(db, id)).toBeNull();
    await saveEvent(db, team, { event: id, ...details() });
    await submitEvent(db, team, { event: id, reason: why });
    await decide(id);
    expect(await getPublicEvent(db, id)).not.toBeNull();
  });

  it('by someone who steps in needs a reason, which is kept, and tells the Membership Director', async () => {
    for (const [actor, role] of [
      [finance, 'finance_director'],
      [education, 'education_director'],
      [admin, 'it_admin'],
    ] as const) {
      const id = await draft();
      await submitEvent(db, team, { event: id, reason: why });
      const request = await requestOf(id);
      expect(await refusal(decide(id, actor)), role).toBe('reason_away');
      await decide(id, actor, { away: 'On leave this week' });
      const [decision] = await db
        .select()
        .from(approvalDecision)
        .where(eq(approvalDecision.requestId, request));
      expect(decision).toMatchObject({ actingRole: role, decidedBy: actor.userId });
      expect(decision!.reason).toContain('On leave this week');
      expect(await toldOf(id, 'event.stand_in')).toContain(director.userId);
      expect((await history(id)).at(-1)!.metadata).toMatchObject({ role, standIn: true });
    }
  });

  it('is refused to anyone who had a hand in the event, also through another role', async () => {
    const id = await draft({}, education);
    await submitEvent(db, team, { event: id, reason: why });
    expect(await refusal(decide(id, education, { away: why }))).toBe('own_request');
    const both = await as('education_team', 'membership_director');
    const second = await draft();
    await saveEvent(db, both, { event: second, ...details() });
    await submitEvent(db, team, { event: second, reason: why });
    expect(await refusal(decide(second, both))).toBe('own_request');
    // Nor may they end it afterwards.
    await decide(second);
    expect(await refusal(cancelEvent(db, both, { event: second, reason: why }))).toBe(
      'own_request',
    );
  });

  it('needs a recent confirmation, and the role at that moment', async () => {
    const id = await draft();
    await submitEvent(db, team, { event: id, reason: why });
    expect(await refusal(decide(id, { ...director, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    const former = actorWith(['membership_director'], { userId: (await createPerson()).id });
    expect(await refusal(decide(id, former))).toBe('not_allowed');
  });

  it('cannot be passed over in the database', async () => {
    const id = await draft();
    const publish = () =>
      refusal(
        db
          .update(event)
          .set({ status: 'published', publishedAt: new Date() })
          .where(eq(event.id, id)),
      );
    expect(await publish()).toContain('approval is not complete');
    const live = await published();
    expect(
      await refusal(db.update(event).set({ startsAt: new Date() }).where(eq(event.id, live))),
    ).toContain('without an approved change');
    expect(
      await refusal(db.update(event).set({ visibility: 'members' }).where(eq(event.id, live))),
    ).toMatch(/approved event details|event_guests/);
  });
});

describe('who sees an event', () => {
  it('follows its approved audience', async () => {
    const open = await published();
    const closed = await published({ audience: 'members' });
    const current = await memberWith();
    const ids = async (work: Promise<{ id: string }[]>) => (await work).map((row) => row.id);
    expect(await ids(listPublicEvents(db))).toContain(open);
    expect(await ids(listPublicEvents(db))).not.toContain(closed);
    expect(await getPublicEvent(db, closed)).toBeNull();
    expect(await ids(listMemberEvents(db, current))).toEqual(
      expect.arrayContaining([open, closed]),
    );
    for (const person of [await memberWith('suspended'), await memberWith('no_term')]) {
      expect(await refusal(listMemberEvents(db, person))).toBe('not_allowed');
      expect(await refusal(getMemberEvent(db, person, closed))).toBe('not_allowed');
      expect(await refusal(registerMember(db, person, { event: closed }))).toBe('not_allowed');
    }
    for (const role of ['applicant', 'finance_support', 'president'] as const)
      expect(await refusal(listMemberEvents(db, await as(role))), role).toBe('not_allowed');
  });

  it('is nobody while events are closed', async () => {
    const id = await published();
    const person = await memberWith();
    settings.current = { EVENTS_MODE: 'closed' };
    expect(await listPublicEvents(db)).toEqual([]);
    expect(await getPublicEvent(db, id)).toBeNull();
    expect(await listMemberEvents(db, person)).toEqual([]);
    expect(await getMemberEvent(db, person, id)).toBeNull();
    expect(await refusal(registerMember(db, person, { event: id }))).toBe('closed');
    expect(
      await refusal(askGuestPlace(db, { event: id, name: 'Guest', email: address() }, network())),
    ).toBe('closed');
  });

  it('never gives away how to join or who comes', async () => {
    const id = await published();
    const link = `https://meeting.example.test/j/${randomUUID()}`;
    await saveJoining(db, team, { event: id, link, note: 'Bring a notebook' });
    const [comes, other] = [await memberWith(), await memberWith()];
    await registerMember(db, comes, { event: id });
    const seen = JSON.stringify(
      [
        await getPublicEvent(db, id),
        await listPublicEvents(db),
        await listMemberEvents(db, comes),
        await getMemberEvent(db, other, id),
        await getEvent(db, director, id),
        await listWaitingEvents(db, director),
        await listEvents(db, director),
        await history(id),
        await messagesAbout(id),
      ],
      (_, value: unknown) => (typeof value === 'bigint' ? String(value) : value),
    );
    expect(seen).not.toContain(link);
    expect(seen).not.toContain('notebook');
    expect(seen).not.toContain('Attendee Example');
    expect((await getMemberEvent(db, comes, id))!.joining).toEqual({
      link,
      note: 'Bring a notebook',
    });
    expect((await getEvent(db, team, id))!.joining!.link).toBe(link);
  });
});

describe('a place for a member', () => {
  it('is given once, with a confirmation, and can be given up and taken again', async () => {
    const id = await published();
    const person = await memberWith();
    const [first, second] = await Promise.all([
      registerMember(db, person, { event: id }),
      registerMember(db, person, { event: id }),
    ]);
    expect([first, second].sort()).toEqual(['had_place', 'taken']);
    expect(await registerMember(db, person, { event: id })).toBe('had_place');
    expect((await listAttendees(db, team, id)).map((row) => row.isMember)).toEqual([true]);
    expect(await toldOf(id, 'event.registered')).toEqual([person.userId]);
    await cancelOwnPlace(db, person, { event: id });
    expect(await listAttendees(db, team, id)).toEqual([]);
    expect((await getMemberEvent(db, person, id))!.joining).toBeNull();
    expect(await refusal(cancelOwnPlace(db, person, { event: id }))).toBe('not_open');
    await registerMember(db, person, { event: id });
    expect(await toldOf(id, 'event.registered')).toHaveLength(2);
  });

  it('goes to one person when two ask for the last one', async () => {
    const id = await published({ capacity: '1' });
    const people = await Promise.all([memberWith(), memberWith(), memberWith()]);
    const results = await Promise.all(
      people.map((person) => refusal(registerMember(db, person, { event: id }))),
    );
    expect(results.sort()).toEqual(['accepted', 'full', 'full']);
    expect(await getPublicEvent(db, id)).toMatchObject({ state: 'full', left: 0 });
    const holders = await Promise.all(
      people.map(async (person) => (await getMemberEvent(db, person, id))!.hasPlace),
    );
    expect(holders.filter(Boolean)).toHaveLength(1);
  });

  it('is not possible on a draft, for another person, or once the event has started', async () => {
    const person = await memberWith();
    expect(await refusal(registerMember(db, person, { event: await draft() }))).toBe('not_found');
    const id = await published();
    await registerMember(db, person, { event: id });
    expect(await refusal(cancelOwnPlace(db, await memberWith(), { event: id }))).toBe('not_open');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 49 * hour });
    try {
      expect(await refusal(registerMember(db, await memberWith(), { event: id }))).toBe('started');
      expect(await refusal(cancelOwnPlace(db, person, { event: id }))).toBe('started');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a place for a guest', () => {
  it('counts only after the emailed link, and makes no member record', async () => {
    const id = await published();
    const before = await db.$count(member);
    const guest = await asked(id);
    expect(await getPublicEvent(db, id)).toMatchObject({ left: 3 });
    expect(await openGuestPlace(db, guest.token)).toMatchObject({ step: 'confirm', joining: null });
    await Promise.all([confirmGuestPlace(db, guest.token), confirmGuestPlace(db, guest.token)]);
    expect(await getPublicEvent(db, id)).toMatchObject({ left: 2 });
    expect(await openGuestPlace(db, guest.token)).toMatchObject({ step: 'registered' });
    expect(await db.$count(member)).toBe(before);
    expect(await toldOf(id, 'event.registered')).toEqual([guest.id]);
    expect(await listAttendees(db, team, id)).toMatchObject([
      { email: guest.email, isMember: false, chapterId: null },
    ]);
    await cancelGuestPlace(db, guest.token);
    expect(await openGuestPlace(db, guest.token)).toMatchObject({
      step: 'cancelled',
      joining: null,
    });
    expect(await refusal(confirmGuestPlace(db, guest.token))).toBe('link_expired');
    expect(await getPublicEvent(db, id)).toMatchObject({ left: 3 });
    // Asking again starts over with a new link.
    const again = await asked(id, guest.email);
    expect(again.id).not.toBe(guest.id);
    await confirmGuestPlace(db, again.token);
  });

  it('answers the same whether or not the address is known', async () => {
    const id = await published();
    const guest = await asked(id);
    await confirmGuestPlace(db, guest.token);
    const person = await memberWith();
    await registerMember(db, person, { event: id });
    const [{ email }] = (
      await db.execute<{ email: string }>(sql`select email from "user" where id = ${person.userId}`)
    ).rows as [{ email: string }];
    for (const known of [guest.email.toUpperCase(), email])
      expect(
        await askGuestPlace(db, { event: id, name: 'X Example', email: known }, network()),
      ).toBeUndefined();
    expect((await toldOf(id, 'event.place_reminder')).sort()).toEqual(
      [guest.id, person.userId].sort(),
    );
    expect(await listAttendees(db, team, id)).toHaveLength(2);
  });

  it('is refused where only members may register, and when full, late or repeated', async () => {
    const ask = (id: string, email = address(), from = network()) =>
      refusal(askGuestPlace(db, { event: id, name: 'Guest Example', email }, from));
    expect(await ask(await published({ audience: 'public' }))).toBe('members_only');
    expect(await ask(await published({ audience: 'members' }))).toBe('not_found');
    expect(await ask(await draft())).toBe('not_found');
    const small = await published({ capacity: '1' });
    const [first, second] = [await asked(small), await asked(small)];
    await confirmGuestPlace(db, first.token);
    expect(await refusal(confirmGuestPlace(db, second.token))).toBe('full');
    // The same answer for someone who has a place, or a stranger could learn who comes.
    for (const email of [address(), first.email]) expect(await ask(small, email)).toBe('full');
    // The same link works once a place is free again.
    await cancelGuestPlace(db, first.token);
    await confirmGuestPlace(db, second.token);

    const id = await published();
    const late = await asked(id);
    await db
      .update(eventGuest)
      .set({ askedAt: new Date(Date.now() - 25 * hour) })
      .where(eq(eventGuest.id, late.id));
    expect(await refusal(confirmGuestPlace(db, late.token))).toBe('link_expired');
    expect(await openGuestPlace(db, late.token)).toMatchObject({ step: 'expired' });

    const email = address();
    const answers = [];
    for (let time = 0; time < 4; time += 1) answers.push(await ask(id, email));
    expect(answers).toEqual(['accepted', 'accepted', 'accepted', 'too_many']);
    // One request stays open, however often someone asks.
    expect(await db.$count(eventGuest, eq(eventGuest.email, email))).toBe(1);
  });

  it('refuses a made-up link, and one address for two places', async () => {
    const id = await published();
    for (const token of ['', 'x', `${randomUUID()}.${'A'.repeat(43)}`, null, undefined]) {
      expect(await openGuestPlace(db, token)).toBeNull();
      expect(await refusal(confirmGuestPlace(db, token))).toBe('link_expired');
      expect(await refusal(cancelGuestPlace(db, token))).toBe('link_expired');
    }
    const person = await memberWith();
    const { rows } = await db.execute<{ email: string }>(
      sql`select email from "user" where id = ${person.userId}`,
    );
    const guest = await asked(id, rows[0]!.email);
    await registerMember(db, person, { event: id });
    expect(await refusal(confirmGuestPlace(db, guest.token))).toBe('already_guest');
    const other = await published();
    const first = await asked(other, rows[0]!.email);
    await confirmGuestPlace(db, first.token);
    expect(await refusal(registerMember(db, person, { event: other }))).toBe('already_guest');
  });

  it('gets the link by email only, with neutral words', async () => {
    const id = await published();
    const guest = await asked(id);
    const [row] = await db
      .select()
      .from(notification)
      .where(eq(notification.recipientGuestId, guest.id));
    expect(row).toMatchObject({ inPortal: false, byEmail: true, kind: 'event.guest_confirm' });
    expect(JSON.stringify(row)).not.toContain(guest.email);
    const sent: EmailMessage[] = [];
    const deliver = createDelivery(db, { send: async (mail) => void sent.push(mail) });
    await deliver({ notificationId: row!.id });
    expect(await deliver({ notificationId: row!.id })).toBe('nothing_to_send');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: guest.email });
    expect(sent[0]!.text).toContain(`/events/place?token=${guest.token}`);
    expect(sent[0]!.text).not.toMatch(/Invented event|Guest Example|your account/);
  });
});

describe('a change after publishing', () => {
  it('stays hidden until it is approved, then tells each person once', async () => {
    const id = await published();
    const person = await memberWith();
    await registerMember(db, person, { event: id });
    const guest = await asked(id);
    await confirmGuestPlace(db, guest.token);
    const before = (await getPublicEvent(db, id))!;
    // Counted from the event itself. The clock may have moved on to the next minute since it was made.
    const later = (moment: Date) => toLagosInput(new Date(+moment + 24 * hour));
    const moved = change({ startsAt: later(before.startsAt), endsAt: later(before.endsAt) });
    await proposeChange(db, team, { event: id, ...moved });
    expect(await getPublicEvent(db, id)).toEqual(before);
    expect(await refusal(proposeChange(db, team, { event: id, ...change() }))).toBe('change_open');
    expect(await toldOf(id, 'event.rescheduled')).toEqual([]);
    expect((await listWaitingEvents(db, director)).map((row) => row.id)).toContain(id);
    await decide(id);
    const after = (await getPublicEvent(db, id))!;
    expect(+after.startsAt - +before.startsAt).toBe(24 * hour);
    expect((await toldOf(id, 'event.rescheduled')).sort()).toEqual(
      [guest.id, person.userId].sort(),
    );
    expect(after.left).toBe(1);
  });

  it('of the words alone tells nobody, and a returned one leaves the event as it was', async () => {
    const id = await published();
    await registerMember(db, await memberWith(), { event: id });
    const [row] = await db.select().from(event).where(eq(event.id, id));
    const same = { startsAt: toLagosInput(row!.startsAt), endsAt: toLagosInput(row!.endsAt) };
    // The form knows minutes, so the draft was saved in whole minutes too.
    expect(await refusal(proposeChange(db, team, { event: id, ...change(same) }))).toBe(
      'nothing_new',
    );
    await proposeChange(db, team, { event: id, ...change({ ...same, hostName: 'Other Example' }) });
    await decide(id, director, { decision: 'returned' });
    expect(await getPublicEvent(db, id)).toMatchObject({ hostName: 'Host Example' });
    await proposeChange(db, team, { event: id, ...change({ ...same, hostName: 'Other Example' }) });
    await decide(id);
    expect(await getPublicEvent(db, id)).toMatchObject({ hostName: 'Other Example' });
    expect(await toldOf(id, 'event.rescheduled')).toEqual([]);
    expect(
      (await db.select().from(eventChange).where(eq(eventChange.eventId, id)))
        .map((one) => one.status)
        .sort(),
    ).toEqual(['applied', 'returned']);
  });

  it('cannot promise credit, drop below the places taken, or be decided by who asked', async () => {
    const id = await published({ capacity: '2' });
    for (let count = 0; count < 2; count += 1)
      await registerMember(db, await memberWith(), { event: id });
    const ask = (more: object, by = team) =>
      refusal(proposeChange(db, by, { event: id, ...change(more) }));
    expect(await ask({ description: 'Now with CCE points for all.' })).toBe('credit_words');
    expect(await ask({ capacity: '1' })).toBe('too_few_places');
    expect(await ask({ startsAt: lagos(-3) })).toBe('in_past');
    expect(await ask({}, education)).toBe('accepted');
    expect(await refusal(decide(id, education, { away: why }))).toBe('own_request');
    await withdrawChange(db, team, { event: id });
    expect(await refusal(withdrawChange(db, team, { event: id }))).toBe('not_open');
  });

  it('of the joining details needs no approval, and tells people with a place', async () => {
    const id = await published();
    const person = await memberWith();
    await registerMember(db, person, { event: id });
    const save = (link: string, note = '') =>
      refusal(saveJoining(db, team, { event: id, link, note }));
    expect(await save('https://meeting.example.test/s/1?zak=secret')).toBe('invalid_link');
    expect(await save('https://meeting.example.test/j/1', 'Host key 123456')).toBe('invalid_link');
    expect(await save('https://meeting.example.test/j/1')).toBe('accepted');
    expect(await save('https://meeting.example.test/j/1')).toBe('nothing_new');
    expect(await toldOf(id, 'event.joining_changed')).toEqual([person.userId]);
  });
});

describe('cancelling an event', () => {
  it('tells everyone once, hides how to join and withdraws a waiting change', async () => {
    const id = await published();
    const person = await memberWith();
    await registerMember(db, person, { event: id });
    const guest = await asked(id);
    await confirmGuestPlace(db, guest.token);
    await saveJoining(db, team, { event: id, link: 'https://meeting.example.test/j/1' });
    await proposeChange(db, team, { event: id, ...change() });
    expect(await refusal(cancelEvent(db, finance, { event: id, reason: why }))).toBe('reason_away');
    await cancelEvent(db, director, { event: id, reason: 'The host is ill, in confidence' });
    expect((await toldOf(id, 'event.cancelled')).sort()).toEqual([guest.id, person.userId].sort());
    expect(await getPublicEvent(db, id)).toMatchObject({ state: 'cancelled' });
    expect(JSON.stringify(await getPublicEvent(db, id))).not.toContain('confidence');
    expect(await getMemberEvent(db, person, id)).toMatchObject({
      state: 'cancelled',
      joining: null,
    });
    expect(await openGuestPlace(db, guest.token)).toMatchObject({ joining: null });
    expect(await refusal(registerMember(db, await memberWith(), { event: id }))).toBe('not_found');
    expect(await refusal(cancelEvent(db, director, { event: id, reason: why }))).toBe('not_open');
    const [last] = await db.select().from(eventChange).where(eq(eventChange.eventId, id));
    expect(last!.status).toBe('withdrawn');
  });
});

describe('the picture', () => {
  it('is checked, approved with the event, and shown only to those who may see it', async () => {
    const id = await draft({ audience: 'members' });
    const file = await picture();
    await setPicture(db, team, { event: id, file, imageAlt: 'Two people talking' });
    expect(await refusal(submitEvent(db, team, { event: id, reason: why }))).toBe('file_not_ready');
    expect(await check(file)).toBe('released');
    await submitEvent(db, team, { event: id, reason: why });
    const current = await memberWith();
    const read = async (actor: Actor | null, change = false) =>
      Boolean(await readPicture(db, actor, id, { change }, storage));
    expect(await read(null)).toBe(false);
    expect(await read(current)).toBe(false);
    expect(await read(director)).toBe(true);
    await decide(id);
    expect(await read(current)).toBe(true);
    expect(await read(null)).toBe(false);
    expect(await read(await memberWith('suspended'))).toBe(false);
    expect(await read(current, true)).toBe(false);
    settings.current = { EVENTS_MODE: 'closed' };
    expect(await read(current)).toBe(false);
    settings.current = { EVENTS_MODE: 'open' };
    // The stored file itself opens only for those who prepare or approve events.
    expect((await decideFile(db, director, file)).decision).toBe('allowed');
    expect((await decideFile(db, current, file)).decision).toBe('denied');

    const next = await picture();
    const words = { file: next, imageAlt: 'Three people talking' };
    await proposeChange(db, team, { event: id, ...change(words) });
    expect(await refusal(decide(id))).toBe('file_not_ready');
    await check(next);
    expect(await read(director, true)).toBe(true);
    expect(await getMemberEvent(db, current, id)).toMatchObject({ imageAlt: 'Two people talking' });
    await decide(id);
    expect(await getMemberEvent(db, current, id)).toMatchObject({ imageAlt: words.imageAlt });
  });

  it('must be the own file of who adds it, and goes when it is replaced', async () => {
    const id = await draft();
    const set = (file: string, by = team) =>
      refusal(setPicture(db, by, { event: id, file, imageAlt: 'A picture' }));
    const [first, second] = [await picture(), await picture()];
    expect(await set(first, education)).toBe('invalid_input');
    expect(await set(first)).toBe('accepted');
    expect(await set(second)).toBe('accepted');
    const removed = async (file: string) =>
      (await db.select().from(storedFile).where(eq(storedFile.id, file)))[0]!.removedAt !== null;
    expect([await removed(first), await removed(second)]).toEqual([true, false]);
    await removePicture(db, team, { event: id });
    expect(await removed(second)).toBe(true);
    expect((await getEvent(db, team, id))!.imageFileId).toBeNull();
  });
});
