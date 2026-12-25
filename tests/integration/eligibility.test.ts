import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  askException,
  countWaitingApprovals,
  decideList,
  decideRule,
  getEligibility,
  getMatching,
  importReport,
  listAllRules,
  listWaitingLists,
  listWaitingRules,
  matchReport,
  proposeRule,
  reviewRows,
  sendList,
  setEventRule,
  withdrawException,
  withdrawList,
  withdrawRule,
} from '@/modules/education';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  attendanceEntry,
  attendanceImport,
  attendanceReview,
  auditEvent,
  certificate,
  certificateBatchItem,
  eligibilityDecision,
  member,
  notification,
  registration,
} from '@/platform/database/schema';
import { createFileCheck } from '@/platform/files/check';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { approvedEvent } from '../approved-event';
import { approvedRule } from '../approved-rule';
import { createPerson } from './people';

// Every event, name, address and rule here is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
let folder: string;
let storage: ReturnType<typeof createStorage>;
let team: Actor;
let colleague: Actor;
let director: Actor;
let president: Actor;
let rule: string;
const open = {
  ATTENDANCE_MODE: 'open',
  ELIGIBILITY_MODE: 'open',
  CERTIFICATES_MODE: 'closed',
  ZOOM_MODE: 'disabled',
} as const;
beforeAll(async () => {
  settings.current = open;
  folder = await mkdtemp(path.join(tmpdir(), 'icf-eligibility-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  [team, colleague, director, president] = (await Promise.all([
    as('education_team'),
    as('education_director'),
    as('membership_director'),
    as('president'),
  ])) as [Actor, Actor, Actor, Actor];
  rule = await approvedRule(db, team, director);
});
beforeEach(() => {
  settings.current = open;
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const why = 'A good reason';
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );

/** The event runs from 18:00 to 19:30 in Lagos. */
const newEvent = async (withRule = true) => {
  const title = `Invented webinar ${randomUUID().slice(0, 8)}`;
  const id = await approvedEvent(db, title, team.userId, director.userId);
  if (withRule) await setEventRule(db, team, { event: id, rule, reason: why });
  return id;
};
const emailOf = (name: string) => `${name.toLowerCase()}@example.test`;
const place = async (eventId: string, name: string, more = {}) =>
  (
    await db
      .insert(registration)
      .values({ eventId, fullName: `${name} Example`, email: emailOf(name), ...more })
      .returning()
  )[0]!.id;
const row = (name: string, from: string, to: string, email = emailOf(name), number = '') =>
  `${name} Example,${email},2026-03-14 ${from},2026-03-14 ${to},${number}`;
async function add(eventId: string, rows: string[], replaceReason = '') {
  // The first column keeps every file different: the same file is refused.
  const heading = `Name,Email,Join time,Leave time,Registrant,${randomUUID()}`;
  const bytes = Buffer.from([heading, ...rows].join('\r\n'));
  const file = { kind: 'attendance_report', name: 'report.csv', bytes } as const;
  const sent = await receiveUpload(db, team, file, storage);
  if (!sent.ok) throw new Error(sent.problem);
  await createFileCheck(
    db,
    storage,
    createScanner({ SCAN_MODE: 'local' }),
  )({ fileId: sent.fileId });
  return importReport(
    db,
    team,
    {
      event: eventId,
      file: sent.fileId,
      headingRow: '1',
      name: 'Name',
      email: 'Email',
      registrant: 'Registrant',
      joined: 'Join time',
      left: 'Leave time',
      dayOrder: 'year',
      timeZone: 'Africa/Lagos',
      replaceReason,
    },
    storage,
  );
}
const matching = async (eventId: string) => (await getMatching(db, team, eventId))!;
const group = async (eventId: string, name: string, isOpen = true) =>
  (await matching(eventId)).find((one) => one.name === `${name} Example` && one.open === isOpen)!;
async function answer(eventId: string, name: string, owner: string, by = team, isOpen = true) {
  const { rows, seen } = await group(eventId, name, isOpen);
  return reviewRows(db, by, { event: eventId, rows, seen, owner, reason: why });
}
const results = async (eventId: string) =>
  Object.fromEntries(
    (await getEligibility(db, team, eventId))!.people.map((one) => [
      one.name.replace(' Example', ''),
      one,
    ]),
  );
const send = async (eventId: string, by = team) =>
  sendList(db, by, {
    event: eventId,
    seen: (await getEligibility(db, team, eventId))!.seen,
    reason: why,
  });
const waitingFor = async (eventId: string, by = director) =>
  (await listWaitingLists(db, by)).find((one) => one.eventId === eventId)!;
const decide = async (eventId: string, by = director, more = {}) =>
  decideList(db, by, {
    request: (await waitingFor(eventId)).request.id,
    decision: 'approved',
    reason: why,
    ...more,
  });
/** One person who qualifies, ready to be sent. */
async function simple() {
  const id = await newEvent();
  await place(id, 'Ada');
  await add(id, [row('Ada', '18:00', '19:00')]);
  return id;
}

describe('a realistic webinar', () => {
  it('goes from a mixed report to an approved list, and registration alone never qualifies', async () => {
    const id = await newEvent();
    const [ada] = await db
      .insert(member)
      .values({ fullName: `Webinar ${randomUUID()}` }) // Other tests look for Ada by name.
      .returning({ id: member.id });
    await place(id, 'Ada', { memberId: ada!.id });
    for (const name of ['Bayo', 'Dayo', 'Femi', 'Gozi', 'Halima']) await place(id, name);
    const chika = await place(id, 'Chika');
    const kemi = await place(id, 'Kemi', { providerRegistrantId: 'z-kemi' });
    const membersBefore = await db.$count(member);
    await add(id, [
      row('Ada', '17:50', '18:20'),
      row('Ada', '18:15', '18:50'), // Overlaps the first: 50 minutes, not 55 or 65.
      row('Bayo', '18:46', '19:40'), // Late: 44 minutes before the end.
      row('Chika', '18:00', '18:50', 'chika.phone@example.test'), // Another address.
      row('Efe', '18:00', '19:30'), // Never registered.
      row('Femi', '18:00:00', '18:44:59'), // One second short.
      row('Gozi', '18:00:00', '18:45:00'), // Exactly enough.
      row('Gozi', '18:00:00', '18:45:00'), // The same row again.
      row('Halima', '18:00', '18:20'),
      row('Halima', '18:50', '19:10'), // A gap: 40 minutes, not 70.
      row('Notetaker', '18:00', '19:30', ''),
      row('Kemi', '18:00', '19:00', '', 'z-kemi'),
    ]);
    const problems = Object.fromEntries(
      (await matching(id)).filter((one) => one.open).map((one) => [one.name, one.problem]),
    );
    expect(problems).toEqual({
      'Chika Example': 'other_email',
      'Efe Example': 'other_email',
      'Gozi Example': 'repeat',
      'Notetaker Example': 'no_email',
    });
    // While rows are open nobody is called absent or too short, and the list cannot go out.
    expect(await results(id)).toMatchObject({
      Ada: { result: 'eligible', seconds: 3000, joins: 2, lateMinutes: 0, isMember: true },
      Bayo: { result: 'unknown', lateMinutes: 46 },
      Dayo: { result: 'unknown', joins: 0 },
      Gozi: { result: 'eligible', seconds: 2700 },
    });
    expect(await refusal(send(id))).toBe('rows_open');

    expect((await group(id, 'Chika')).suggestions[0]).toBe(chika);
    await answer(id, 'Chika', `place:${chika}`);
    await answer(id, 'Efe', 'not_registered');
    await answer(id, 'Gozi', 'repeat');
    await answer(id, 'Notetaker', 'not_a_person');
    const after = await results(id);
    expect(after).toMatchObject({
      Ada: { result: 'eligible' },
      Bayo: { result: 'too_short', seconds: 44 * 60 },
      Chika: { result: 'eligible', seconds: 50 * 60, isMember: false },
      Dayo: { result: 'absent', seconds: 0 },
      Femi: { result: 'too_short', seconds: 2699 },
      Gozi: { result: 'eligible', seconds: 2700 },
      Halima: { result: 'too_short', seconds: 40 * 60 },
      Kemi: { id: kemi, result: 'eligible' },
    });
    expect(Object.keys(after)).not.toContain('Efe');
    // Nobody became a member by attending.
    expect(await db.$count(member)).toBe(membersBefore);

    const except = (name: string) =>
      askException(db, team, { event: id, place: after[name]!.id, reason: 'Power cut' });
    expect(await refusal(except('Dayo'))).toBe('no_attendance');
    expect(await refusal(except('Gozi'))).toBe('not_open');
    await except('Bayo');
    expect((await results(id)).Bayo).toMatchObject({ result: 'exception' });

    expect(await send(id)).toBe(5);
    const list = await waitingFor(id);
    expect(
      Object.fromEntries(
        list.people.map((one) => [one.name.replace(' Example', ''), [one.outcome, one.reason]]),
      ),
    ).toEqual({
      Ada: ['eligible', 'Attended 50 min 0 s of the 45 min needed.'],
      Bayo: ['exception', 'Attended 44 min 0 s of the 45 min needed. Exception: Power cut'],
      Chika: ['eligible', 'Attended 50 min 0 s of the 45 min needed.'],
      Dayo: ['not_eligible', 'Registered, but no attendance was found.'],
      Femi: ['not_eligible', 'Attended 44 min 59 s of the 45 min needed.'],
      Gozi: ['eligible', 'Attended 45 min 0 s of the 45 min needed.'],
      Halima: ['not_eligible', 'Attended 40 min 0 s of the 45 min needed.'],
      Kemi: ['eligible', 'Attended 60 min 0 s of the 45 min needed.'],
    });
    expect(await decide(id)).toEqual({ decision: 'approved', issued: 0 });
    const listed = await db
      .select({ name: registration.fullName })
      .from(certificateBatchItem)
      .innerJoin(registration, eq(registration.id, certificateBatchItem.registrationId))
      .where(eq(certificateBatchItem.batchId, list.id));
    expect(listed.map((one) => one.name.split(' ')[0]).sort()).toEqual([
      'Ada',
      'Bayo',
      'Chika',
      'Gozi',
      'Kemi',
    ]);
    // Without a design, an approval issues nothing.
    expect(
      await db
        .select()
        .from(certificate)
        .innerJoin(registration, eq(registration.id, certificate.registrationId))
        .where(eq(registration.eventId, id)),
    ).toEqual([]);
    // The report still says what it said.
    const [kept] = await db
      .select()
      .from(attendanceEntry)
      .innerJoin(attendanceImport, eq(attendanceImport.id, attendanceEntry.importId))
      .where(
        and(eq(attendanceEntry.eventId, id), eq(attendanceEntry.reportedName, 'Chika Example')),
      );
    expect(kept!.attendance_entry.reportedEmail).toBe('chika.phone@example.test');
    // The trace names nobody.
    const trace = await db.select().from(auditEvent).where(eq(auditEvent.targetId, id));
    expect(trace.map((one) => one.action)).toEqual(
      expect.arrayContaining([
        'attendance.matched',
        'attendance.reviewed',
        'eligibility.exception_asked',
        'eligibility.sent',
        'eligibility.approved',
      ]),
    );
    expect(JSON.stringify(trace.map((one) => ({ ...one, id: null })))).not.toMatch(
      /Example|example\.test/,
    );
  });
});

describe('who a row belongs to', () => {
  it('can be corrected, and every answer stays', async () => {
    const id = await newEvent();
    const [ada, bayo] = [await place(id, 'Ada'), await place(id, 'Bayo')];
    await add(id, [row('Someone', '18:00', '19:00', 'x@example.test')]);
    await answer(id, 'Someone', `place:${ada}`);
    expect((await results(id)).Ada!.result).toBe('eligible');
    await answer(id, 'Someone', `place:${bayo}`, colleague, false);
    expect(await results(id)).toMatchObject({
      Ada: { result: 'absent' },
      Bayo: { result: 'eligible' },
    });
    const { history } = await group(id, 'Someone', false);
    expect(history.map((one) => one.place)).toEqual(['Ada Example', 'Bayo Example']);
    expect(await db.$count(attendanceReview, eq(attendanceReview.eventId, id))).toBe(2);
  });

  it('is answered once when two people answer at the same moment', async () => {
    const id = await newEvent();
    const ada = await place(id, 'Ada');
    await add(id, [row('Someone', '18:00', '19:00', 'x@example.test')]);
    const { rows, seen } = await group(id, 'Someone');
    const say = (by: Actor, owner: string) =>
      reviewRows(db, by, { event: id, rows, seen, owner, reason: why });
    const answers = await Promise.all([
      refusal(say(team, `place:${ada}`)),
      refusal(say(colleague, 'not_registered')),
    ]);
    expect(answers.sort()).toEqual(['accepted', 'changed']);
  });

  it('cannot be oneself, a cancelled place or a place at another event', async () => {
    const id = await newEvent();
    const [mine] = await db
      .insert(member)
      .values({ fullName: 'Team Example', userId: team.userId })
      .returning();
    const own = await place(id, 'Team', { memberId: mine!.id });
    const gone = await place(id, 'Gone', { status: 'cancelled', cancelledAt: new Date() });
    const elsewhere = await place(await newEvent(), 'Ada');
    await add(id, [row('Someone', '18:00', '19:00', 'x@example.test')]);
    expect(await refusal(answer(id, 'Someone', `place:${own}`))).toBe('own_attendance');
    expect(await refusal(answer(id, 'Someone', `place:${gone}`))).toBe('invalid_input');
    expect(await refusal(answer(id, 'Someone', `place:${elsewhere}`))).toBe('invalid_input');
    expect(await refusal(answer(id, 'Someone', 'someone'))).toBe('invalid_input');
    expect(await answer(id, 'Someone', `place:${own}`, colleague)).toBe(1);
  });

  it('can be looked for again when a place came later', async () => {
    const id = await newEvent();
    await add(id, [row('Ada', '18:00', '19:00')]);
    expect((await group(id, 'Ada')).problem).toBe('other_email');
    await place(id, 'Ada');
    expect(await matchReport(db, team, { event: id })).toBe(1);
    expect(await matchReport(db, team, { event: id })).toBe(0);
    expect((await results(id)).Ada!.result).toBe('eligible');
  });
});

describe('a rule', () => {
  it('counts only after a second person approved it, and gets versions', async () => {
    const name = `Rule ${randomUUID().slice(0, 8)}`;
    const ask = (minutes: number, by = team) =>
      proposeRule(db, by, { name, minutes, counts: 'all', reason: why });
    const first = await ask(30);
    const id = await newEvent(false);
    const use = (chosen: string) =>
      setEventRule(db, team, { event: id, rule: chosen, reason: why });
    expect(await refusal(use(first))).toBe('invalid_input');
    expect(await refusal(ask(40))).toBe('change_open');
    const request = (await listWaitingRules(db, director)).find(
      (one) => one.id === first,
    )!.request!;
    const approve = (by: Actor, more = {}) =>
      decideRule(db, by, { request, decision: 'approved', reason: why, ...more });
    expect(await refusal(approve(team))).toBe('not_allowed');
    expect(await refusal(approve({ ...director, userId: team.userId }))).toBe('own_request');
    expect(await refusal(approve({ ...director, confirmedAt: null }))).toBe('confirmation_needed');
    expect(await refusal(approve(president))).toBe('reason_away');
    await approve(president, { away: 'On leave this week' });
    expect(await refusal(approve(director))).toBe('not_open');
    expect(
      await db.$count(
        notification,
        and(
          eq(notification.kind, 'eligibility.stand_in'),
          eq(notification.targetId, first),
          eq(notification.recipientUserId, director.userId),
        ),
      ),
    ).toBe(1);

    await use(first);
    expect(await refusal(ask(30))).toBe('nothing_new');
    const second = await ask(60);
    expect((await listAllRules(db, team)).find((one) => one.id === second)!.version).toBe(2);
    // The event keeps the version that it has.
    expect(await refusal(use(rule))).toBe('not_open');
    expect((await getEligibility(db, team, id))!.rule).toMatchObject({ version: 1, minutes: 30 });
    await withdrawRule(db, team, { rule: second });
    expect(await refusal(withdrawRule(db, team, { rule: second }))).toBe('not_open');
  });

  it('is decided once when two people decide at the same moment, or it is withdrawn', async () => {
    for (const other of ['decide', 'withdraw']) {
      const name = `Rule ${randomUUID().slice(0, 8)}`;
      const id = await proposeRule(db, team, { name, minutes: 30, counts: 'all', reason: why });
      const { request } = (await listWaitingRules(db, director)).find((one) => one.id === id)!;
      const outcomes = await Promise.all([
        refusal(decideRule(db, director, { request, decision: 'approved', reason: why })),
        refusal(
          other === 'withdraw'
            ? withdrawRule(db, team, { rule: id })
            : decideRule(db, president, { request, decision: 'returned', reason: why, away: why }),
        ),
      ]);
      expect(outcomes.sort(), other).toEqual(['accepted', 'not_open']);
    }
  });

  it('is missing: nobody qualifies', async () => {
    const id = await newEvent(false);
    await place(id, 'Ada');
    await add(id, [row('Ada', '18:00', '19:30')]);
    expect((await results(id)).Ada).toMatchObject({ result: 'no_rule', seconds: 5400 });
    expect(await refusal(send(id))).toBe('no_rule');
  });
});

describe('a list', () => {
  it('is only for Education to prepare and for the approvers to decide', async () => {
    const id = await simple();
    const place = (await results(id)).Ada!.id;
    for (const role of roles) {
      const actor = actorWith([role], { userId: randomUUID() });
      if (!role.startsWith('education'))
        for (const work of [
          () => getEligibility(db, actor, id),
          () => getMatching(db, actor, id),
          () => matchReport(db, actor, { event: id }),
          () => reviewRows(db, actor, {}),
          () => askException(db, actor, { event: id, place, reason: why }),
          () => withdrawException(db, actor, {}),
          () => sendList(db, actor, {}),
          () => withdrawList(db, actor, {}),
          () => proposeRule(db, actor, {}),
          () => withdrawRule(db, actor, {}),
          () => setEventRule(db, actor, {}),
          () => listAllRules(db, actor),
        ])
          expect(await refusal(work()), role).toBe('not_allowed');
      if (role !== 'membership_director' && role !== 'president')
        for (const work of [
          () => listWaitingLists(db, actor),
          () => listWaitingRules(db, actor),
          () => countWaitingApprovals(db, actor),
          () => decideList(db, actor, {}),
          () => decideRule(db, actor, {}),
        ])
          expect(await refusal(work()), role).toBe('not_allowed');
    }
  });

  it('freezes everything under it until it is withdrawn or returned', async () => {
    const id = await simple();
    const file = [row('Ada', '18:00', '18:10')];
    await send(id);
    expect(await refusal(send(id))).toBe('already_judged');
    expect(await refusal(answer(id, 'Ada', 'repeat', team, false))).toBe('already_judged');
    expect(await refusal(add(id, file, why))).toBe('already_judged');
    const { id: list, request } = await waitingFor(id);
    await withdrawList(db, colleague, { list });
    expect(await refusal(withdrawList(db, team, { list }))).toBe('not_open');
    expect(
      await refusal(
        decideList(db, director, { request: request.id, decision: 'approved', reason: why }),
      ),
    ).toBe('not_open');

    await send(id);
    expect(await decide(id, director, { decision: 'returned' })).toEqual({
      decision: 'returned',
      issued: 0,
    });
    // A corrected report takes over, and what was judged by the first one stays readable.
    await add(id, file, why);
    expect((await results(id)).Ada).toMatchObject({ result: 'too_short', seconds: 600 });
    const lists = (await getEligibility(db, team, id))!.lists;
    expect(lists.map((one) => [one.state, one.people])).toEqual([
      ['returned', 1],
      ['withdrawn', 1],
    ]);
    const judged = await db
      .select()
      .from(eligibilityDecision)
      .innerJoin(registration, eq(registration.id, eligibilityDecision.registrationId))
      .where(eq(registration.eventId, id));
    expect(judged.map((one) => one.eligibility_decision.secondsAttended)).toEqual([3600, 3600]);
    expect(await refusal(send(id))).toBe('nobody');
  });

  it('drops an exception together with the report that it was about', async () => {
    const id = await newEvent();
    const ada = await place(id, 'Ada');
    await add(id, [row('Ada', '18:00', '18:20')]);
    await askException(db, team, { event: id, place: ada, reason: why });
    const { exception } = (await results(id)).Ada!;
    await withdrawException(db, team, { event: id, exception: exception!.id });
    expect((await results(id)).Ada!.result).toBe('too_short');
    await askException(db, team, { event: id, place: ada, reason: why });
    await add(id, [row('Ada', '18:00', '18:30')], why);
    expect((await results(id)).Ada).toMatchObject({ result: 'too_short', exception: null });
  });

  it('is refused when it changed after it was read', async () => {
    const id = await newEvent();
    await place(id, 'Ada');
    const bayo = await place(id, 'Bayo');
    await add(id, [row('Ada', '18:00', '19:00'), row('Bayo', '18:00', '18:10')]);
    const { seen } = (await getEligibility(db, team, id))!;
    await askException(db, colleague, { event: id, place: bayo, reason: why });
    expect(await refusal(sendList(db, team, { event: id, seen, reason: why }))).toBe('changed');
  });

  it('is not decided by anyone who had a hand in it or is on it', async () => {
    const id = await newEvent();
    const [person, guest] = [await as('membership_director'), await createPerson('president')];
    const [own] = await db
      .insert(member)
      .values({ fullName: 'Director Example', userId: person.userId })
      .returning();
    await place(id, 'Ada');
    await place(id, 'Director', { memberId: own!.id });
    // This one registered as a guest, with the address of their account.
    await place(id, 'Guest', { email: guest.email });
    await add(id, [row('Ada', '18:00', '19:00')]);
    await send(id);
    expect((await waitingFor(id, person)).involved).toBe(true);
    expect((await waitingFor(id)).involved).toBe(false);
    expect(await refusal(decide(id, person))).toBe('own_request');
    const stand = actorWith(['president'], { userId: guest.id });
    expect(await refusal(decide(id, stand, { away: why }))).toBe('own_request');
    // Someone in both roles who added the report cannot approve it either.
    const both = { ...director, userId: team.userId };
    expect(await refusal(decide(id, both))).toBe('own_request');
    expect(await decide(id)).toEqual({ decision: 'approved', issued: 0 });
  });

  it('is decided once when two people decide at the same moment', async () => {
    const id = await simple();
    await send(id);
    const outcomes = await Promise.all([
      refusal(decide(id)),
      refusal(decide(id, president, { decision: 'returned', away: why })),
    ]);
    expect(outcomes.sort()).toEqual(['accepted', 'not_open']);
  });

  it('goes out once when two people send it, or not beside a new report', async () => {
    const twice = await simple();
    const { seen } = (await getEligibility(db, team, twice))!;
    const sendIt = (by: Actor) => sendList(db, by, { event: twice, seen, reason: why });
    const sent = await Promise.all([refusal(sendIt(team)), refusal(sendIt(colleague))]);
    expect(sent.sort()).toEqual(['accepted', 'already_judged']);

    const id = await simple();
    const race = await Promise.all([
      refusal(send(id)),
      refusal(add(id, [row('Ada', '18:00', '18:05')], why)),
    ]);
    expect(race.filter((one) => one === 'accepted')).toHaveLength(1);
  });

  it('can be closed, while everything stays readable', async () => {
    const id = await simple();
    await send(id);
    settings.current = { ...open, ELIGIBILITY_MODE: 'closed' };
    expect(await refusal(decide(id))).toBe('eligibility_closed');
    expect(await refusal(send(id))).toBe('eligibility_closed');
    expect(
      await refusal(
        proposeRule(db, team, { name: 'Closed rule', minutes: 5, counts: 'all', reason: why }),
      ),
    ).toBe('eligibility_closed');
    expect((await getEligibility(db, team, id))!.live).toBe(true);
  });

  it('counts what waits for the approver', async () => {
    const before = await countWaitingApprovals(db, director);
    const id = await simple();
    await send(id);
    expect(await countWaitingApprovals(db, director)).toBe(before + 1);
    await decide(id);
    expect(await countWaitingApprovals(db, director)).toBe(before);
  });
});
