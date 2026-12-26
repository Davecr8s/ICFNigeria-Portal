import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelEvent,
  cancelOwnPlace,
  countZoomFailures,
  createZoomSync,
  decideEvent,
  getEvent,
  getMemberEvent,
  getSession,
  listZoomTasks,
  proposeChange,
  registerMember,
  requestSession,
  retryZoomTask,
  saveEvent,
  setPracticeAnswer,
  setSession,
  submitEvent,
  toLagosInput,
} from '@/modules/education';
import { PracticeZoom } from '@/modules/education/zoom';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  chapterStatusChange,
  event,
  member,
  membershipTerm,
  registration,
  zoomSync,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { keepHouse } from '@/worker/housekeeping';
import { actorWith } from '../actor';
import { checkDatabase } from '../../scripts/checks';
import { createPerson } from './people';

// No test here reaches Zoom. Every event and person is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
let folder: string;
let zoom: PracticeZoom;
let run: (task: { syncId: string }) => Promise<string>;
let team: Actor;
let director: Actor;
beforeAll(async () => {
  [team, director] = (await Promise.all([as('education_team'), as('membership_director')])) as [
    Actor,
    Actor,
  ];
});
beforeEach(async () => {
  settings.current = { EVENTS_MODE: 'open', ZOOM_MODE: 'mock' };
  folder = await mkdtemp(path.join(tmpdir(), 'icf-zoom-'));
  zoom = new PracticeZoom(folder);
  run = createZoomSync(db, zoom);
});
afterEach(() => rm(folder, { recursive: true, force: true }));
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

const why = 'A good reason';
const hour = 3_600_000;
const lagos = (hours: number) => toLagosInput(new Date(Date.now() + hours * hour));
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; message: string }) => error.code ?? error.message,
  );
const plan = (hours = 48) => ({
  description: 'An invented event about listening.',
  hostName: 'Host Example',
  startsAt: lagos(hours),
  endsAt: lagos(hours + 2),
  capacity: '5',
});
async function decide(id: string) {
  const view = (await getEvent(db, director, id))!;
  await decideEvent(db, director, {
    event: id,
    request: (view.change ?? view).request!.id,
    decision: 'approved',
    reason: why,
  });
}
async function published() {
  const id = await saveEvent(db, team, {
    title: `Invented event ${randomUUID().slice(0, 8)}`,
    audience: 'members',
    ...plan(),
  });
  await submitEvent(db, team, { event: id, reason: why });
  await decide(id);
  return id;
}
async function newMember() {
  const actor = await as('member');
  const [row] = await db
    .insert(member)
    .values({
      fullName: 'Attendee Example',
      userId: actor.userId,
      chapterId: `T-${randomUUID().slice(0, 8)}`,
    })
    .returning();
  await db
    .insert(chapterStatusChange)
    .values({ memberId: row!.id, toStatus: 'active', reason: why });
  await db.insert(membershipTerm).values({
    memberId: row!.id,
    tierCode: 'T',
    startsOn: lagos(-240).slice(0, 10),
    endsOn: lagos(2400).slice(0, 10),
  });
  return actor;
}
async function place(id: string, person?: Actor) {
  const who = person ?? (await newMember());
  await registerMember(db, who, { event: id });
  const [row] = await db
    .select()
    .from(registration)
    .where(and(eq(registration.eventId, id), eq(registration.status, 'registered')))
    .orderBy(sql`${registration.createdAt} desc`)
    .limit(1);
  return { person: who, id: row!.id, email: row!.email };
}
const taskOf = async (eventId: string, registrationId: string | null = null) =>
  (
    await db
      .select()
      .from(zoomSync)
      .where(
        and(
          eq(zoomSync.eventId, eventId),
          registrationId
            ? eq(zoomSync.registrationId, registrationId)
            : isNull(zoomSync.registrationId),
        ),
      )
  )[0]!;
const work = async (eventId: string, registrationId: string | null = null) =>
  run({ syncId: (await taskOf(eventId, registrationId)).id });
const jobsOf = async (syncId: string) =>
  (
    await db.execute(
      sql`select 1 from pgboss.job where name = 'zoom.sync' and data->>'syncId' = ${syncId}`,
    )
  ).rows.length;
const numberOf = async (id: string) =>
  (await db.select().from(event).where(eq(event.id, id)))[0]!.zoomMeetingId!;
const registrantOf = async (id: string) =>
  (await db.select().from(registration).where(eq(registration.id, id)))[0]!.providerRegistrantId;
/** An event whose session exists in the practice Zoom. */
async function withSession() {
  const id = await published();
  await requestSession(db, team, { event: id, kind: 'meeting' });
  expect(await work(id)).toBe('created');
  return id;
}

describe('the session of an event', () => {
  it('is only for Education', async () => {
    const id = await published();
    for (const role of roles.filter((one) => !one.startsWith('education'))) {
      const actor = actorWith([role], { userId: team.userId });
      for (const attempt of [
        () => requestSession(db, actor, { event: id, kind: 'meeting' }),
        () => setSession(db, actor, { event: id, kind: 'meeting', number: '812345678' }),
        () => getSession(db, actor, id),
        () => listZoomTasks(db, actor),
        () => countZoomFailures(db, actor),
        () => retryZoomTask(db, actor, { task: id }),
        () => setPracticeAnswer(db, actor, { answer: 'works' }),
      ])
        expect(await refusal(attempt()), role).toBe('not_allowed');
    }
  });

  it('is made once, however often the job runs', async () => {
    const id = await withSession();
    const number = await numberOf(id);
    expect(await work(id)).toBe('nothing_to_do');
    await db.update(zoomSync).set({ status: 'waiting' }).where(eq(zoomSync.eventId, id));
    expect(await work(id)).toBe('updated');
    expect(await numberOf(id)).toBe(number);
    expect(await refusal(requestSession(db, team, { event: id, kind: 'meeting' }))).toBe(
      'not_open',
    );
  });

  it('is found again when the answer was lost', async () => {
    const id = await published();
    await requestSession(db, team, { event: id, kind: 'webinar' });
    await zoom.setAnswer('lost');
    expect(await refusal(work(id))).toBe('zoom_unavailable');
    const made = await zoom.findSession(id);
    expect(made).not.toBeNull();
    await zoom.setAnswer('works');
    expect(await work(id)).toBe('created');
    expect(await numberOf(id)).toBe(made);
  });

  it('gets the new time after an approved change, and is cancelled with the event', async () => {
    const id = await withSession();
    await proposeChange(db, team, { event: id, ...plan(72), reason: why });
    expect((await taskOf(id)).status).toBe('done');
    await decide(id);
    expect(await work(id)).toBe('updated');
    const [row] = await db.select().from(event).where(eq(event.id, id));
    const number = await numberOf(id);
    expect((await zoom.inspect(number)).startsAt).toBe(row!.startsAt.toISOString());
    await cancelEvent(db, director, { event: id, reason: why });
    expect(await work(id)).toBe('cancelled');
    expect((await zoom.inspect(number)).cancelled).toBe(true);
  });

  it('that was made by hand is left alone', async () => {
    const id = await published();
    const number = String(700_000_000 + Math.floor(Math.random() * 99_999_999));
    const spaced = number.replace(/(\d{3})(?=\d)/g, '$1 ');
    await setSession(db, team, { event: id, kind: 'meeting', number: spaced });
    expect(await getSession(db, team, id)).toMatchObject({ number, managed: false, status: null });
    await place(id);
    expect(await db.$count(zoomSync, eq(zoomSync.eventId, id))).toBe(0);
    const other = await published();
    for (const [value, answer] of [
      [number, 'session_used'],
      ['12345', 'invalid_input'],
      ['https://zoom.example.test/j/812345678?pwd=x', 'invalid_input'],
    ])
      expect(
        await refusal(setSession(db, team, { event: other, kind: 'meeting', number: value })),
      ).toBe(answer);
    const managed = await withSession();
    expect(
      await refusal(setSession(db, team, { event: managed, kind: 'meeting', number: '812345678' })),
    ).toBe('not_open');
  });

  it('is not asked for while Zoom is off, for a draft or without a kind', async () => {
    const id = await published();
    const draft = await saveEvent(db, team, { title: 'Invented draft', ...plan() });
    expect(await refusal(requestSession(db, team, { event: draft, kind: 'meeting' }))).toBe(
      'not_open',
    );
    expect(await refusal(requestSession(db, team, { event: id }))).toBe('invalid_input');
    settings.current = { EVENTS_MODE: 'open', ZOOM_MODE: 'disabled' };
    expect(await refusal(requestSession(db, team, { event: id, kind: 'meeting' }))).toBe(
      'zoom_off',
    );
  });
});

describe('a registration', () => {
  it('reaches Zoom once, also when the job runs twice at the same moment', async () => {
    const id = await withSession();
    const seat = await place(id);
    const results = await Promise.all([
      refusal(work(id, seat.id)),
      refusal(work(id, seat.id)),
      refusal(work(id, seat.id)),
    ]);
    expect(results.filter((one) => one === 'accepted').length).toBeGreaterThan(0);
    expect(results.filter((one) => one !== 'accepted' && one !== 'busy')).toEqual([]);
    const { registrants } = await zoom.inspect(await numberOf(id));
    expect(registrants).toHaveLength(1);
    expect(await registrantOf(seat.id)).toBe(registrants[0]!.id);
  });

  it('that was made before the session waits for it', async () => {
    const id = await published();
    await requestSession(db, team, { event: id, kind: 'meeting' });
    const seat = await place(id);
    expect(await work(id, seat.id)).toBe('waiting_for_session');
    await work(id);
    expect(await work(id, seat.id)).toBe('registered');
    // One from before the session was even asked for is sent too.
    const later = await published();
    const early = await place(later);
    await requestSession(db, team, { event: later, kind: 'meeting' });
    await work(later);
    expect(await work(later, early.id)).toBe('registered');
  });

  it('is not sent twice when the answer was lost', async () => {
    const id = await withSession();
    const seat = await place(id);
    await zoom.setAnswer('lost');
    expect(await refusal(work(id, seat.id))).toBe('zoom_unavailable');
    expect(await registrantOf(seat.id)).toBeNull();
    await zoom.setAnswer('works');
    expect(await work(id, seat.id)).toBe('found_again');
    expect((await zoom.inspect(await numberOf(id))).registrants).toHaveLength(1);
  });

  it('is taken out after a cancellation, and a new place gets a new registration', async () => {
    const id = await withSession();
    const first = await place(id);
    await work(id, first.id);
    await cancelOwnPlace(db, first.person, { event: id });
    const second = await place(id, first.person);
    expect(second.id).not.toBe(first.id);
    // The new place comes first: it must wait until Zoom has forgotten the old one.
    expect(await refusal(work(id, second.id))).toBe('zoom_unavailable');
    expect(await work(id, first.id)).toBe('cancelled');
    expect(await work(id, second.id)).toBe('registered');
    const { registrants } = await zoom.inspect(await numberOf(id));
    expect(registrants.map((one) => one.cancelled)).toEqual([true, false]);
    expect(await registrantOf(second.id)).toBe(registrants[1]!.id);
  });

  it('never depends on Zoom, and fails in sight after three tries', async () => {
    const id = await withSession();
    await zoom.setAnswer('unavailable');
    const seat = await place(id);
    expect(await getMemberEvent(db, seat.person, id)).toMatchObject({ hasPlace: true });
    expect(await refusal(work(id, seat.id))).toBe('zoom_unavailable');
    expect(await refusal(work(id, seat.id))).toBe('zoom_unavailable');
    const told = async () => (await checkDatabase(db))['zoom.failed']!;
    const before = await told();
    expect(await work(id, seat.id)).toBe('failed');
    // The monitor tells Education (P37).
    expect(await told()).toBe(before + 1);
    const task = await taskOf(id, seat.id);
    expect(task).toMatchObject({ status: 'failed', attempts: 3, lastError: 'unavailable' });
    expect((await listZoomTasks(db, team)).find((row) => row.id === task.id)).toMatchObject({
      status: 'failed',
      person: 'Attendee Example',
      error: 'unavailable',
    });
    expect(await countZoomFailures(db, team)).toBeGreaterThan(0);
    expect(await getMemberEvent(db, seat.person, id)).toMatchObject({ hasPlace: true });

    await zoom.setAnswer('works');
    await retryZoomTask(db, team, { task: task.id });
    expect(await refusal(retryZoomTask(db, team, { task: task.id }))).toBe('not_open');
    expect(await work(id, seat.id)).toBe('registered');
    expect(await taskOf(id, seat.id)).toMatchObject({ status: 'done', lastError: null });
  });

  it('fails at once when Zoom refuses, and after three requests in a day', async () => {
    const id = await withSession();
    const seat = await place(id);
    const again = async () => retryZoomTask(db, team, { task: (await taskOf(id, seat.id)).id });
    await zoom.setAnswer('refused');
    for (let request = 1; request <= 3; request++) {
      expect(await work(id, seat.id)).toBe('failed');
      expect((await taskOf(id, seat.id)).lastError).toBe('refused');
      await again();
    }
    await zoom.setAnswer('works');
    expect(await work(id, seat.id)).toBe('failed');
    expect((await taskOf(id, seat.id)).lastError).toBe('daily_limit');
    expect((await zoom.inspect(await numberOf(id))).registrants).toHaveLength(0);
  });

  it('that changes while Zoom works is looked at again', async () => {
    const id = await withSession();
    const seat = await place(id);
    const task = await taskOf(id, seat.id);
    const slow = new Proxy(zoom, {
      get(target, name: keyof PracticeZoom) {
        if (name !== 'register') return Reflect.get(target, name).bind?.(target);
        return async (...input: Parameters<PracticeZoom['register']>) => {
          await cancelOwnPlace(db, seat.person, { event: id });
          return target.register(...input);
        };
      },
    });
    // The cancellation arrives in the middle. The newer wish stays, whatever the first job says.
    await refusal(createZoomSync(db, slow)({ syncId: task.id }));
    expect((await taskOf(id, seat.id)).status).toBe('waiting');
    await work(id, seat.id);
    const { registrants } = await zoom.inspect(await numberOf(id));
    expect(registrants.filter((one) => !one.cancelled)).toEqual([]);
  });
});

describe('around Zoom', () => {
  it('waits quietly while Zoom is off, and is queued again once it is on', async () => {
    const id = await withSession();
    settings.current = { EVENTS_MODE: 'open', ZOOM_MODE: 'disabled' };
    const seat = await place(id);
    const task = await taskOf(id, seat.id);
    expect(task.status).toBe('waiting');
    expect(await jobsOf(task.id)).toBe(0);
    await db
      .update(zoomSync)
      .set({ updatedAt: new Date(Date.now() - hour) })
      .where(eq(zoomSync.id, task.id));
    await keepHouse(db, { email: false, files: false });
    expect(await jobsOf(task.id)).toBe(0);
    settings.current = { EVENTS_MODE: 'open', ZOOM_MODE: 'mock' };
    await keepHouse(db, { email: false, files: false, zoom: true });
    await keepHouse(db, { email: false, files: false, zoom: true });
    expect(await jobsOf(task.id)).toBe(1);
  });

  it('leaves a trace with internal numbers only', async () => {
    const id = await withSession();
    const seat = await place(id);
    await zoom.setAnswer('refused');
    await work(id, seat.id);
    await retryZoomTask(db, team, { task: (await taskOf(id, seat.id)).id });
    const trace = await db.select().from(auditEvent).where(eq(auditEvent.targetId, id));
    expect(trace.map((row) => row.action)).toEqual(
      expect.arrayContaining(['zoom.session_requested', 'zoom.session_created', 'zoom.retried']),
    );
    expect(JSON.stringify(trace.map((row) => ({ ...row, id: null })))).not.toContain(seat.email);
  });
});
