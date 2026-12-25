import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  askChange,
  askException,
  askGuestPlace,
  cancelEvent,
  cancelOwnPlace,
  confirmGuestPlace,
  countGroup,
  createCertificateMaker,
  decideCertificateChange,
  decideEvent,
  decideList,
  exportEducationReport,
  getEducationMeasures,
  getEducationReport,
  getEducationTotals,
  getEligibility,
  getEvent,
  getEventReport,
  getMatching,
  importReport,
  listCertificates,
  listEducationTasks,
  listOwnPastEvents,
  listWaitingChanges,
  listWaitingLists,
  outcomeOf,
  registerMember,
  reportGroupNames,
  reviewRows,
  saveEvent,
  sendList,
  setEventRule,
  submitEvent,
  toLagosInput,
  type ReportEvent,
} from '@/modules/education';
import { figures, readMeasures } from '@/modules/reporting';
import { createGuestToken } from '@/platform/auth/links';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  chapterStatusChange,
  eventGuest,
  member,
  membershipTerm,
} from '@/platform/database/schema';
import { createFileCheck } from '@/platform/files/check';
import { readCsv } from '@/platform/files/csv';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { approvedDesign } from '../approved-design';
import { approvedRule } from '../approved-rule';
import { createPerson } from './people';

// One invented webinar from the first draft to a corrected certificate (EDU-10, UAT-E2E-09). Every person, address, rule
// and word on it is invented. It lies in May 2003, when nothing else in the test database happened.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});
const open = {
  EVENTS_MODE: 'open',
  ATTENDANCE_MODE: 'open',
  ELIGIBILITY_MODE: 'open',
  CERTIFICATES_MODE: 'open',
  ZOOM_MODE: 'disabled',
} as const;

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const why = 'A good reason';
const may = { from: '2003-05-01', to: '2003-05-31' };
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
let folder: string;
let storage: PrivateStorage;
let team: Actor;
let head: Actor;
let director: Actor;
let board: Actor;
let rule: string;
let design: string;
beforeAll(async () => {
  settings.current = open;
  await owner.connect();
  folder = await mkdtemp(path.join(tmpdir(), 'icf-webinar-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  [team, head, director, board] = (await Promise.all([
    as('education_team'),
    as('education_director'),
    as('membership_director'),
    as('board_member'),
  ])) as [Actor, Actor, Actor, Actor];
  rule = await approvedRule(db, team, director, 45, 'scheduled', 'TEST RULE: 45 minutes, invented');
  design = await approvedDesign(db, team, director);
});
beforeEach(() => {
  settings.current = open;
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await owner.end();
  await stopSender();
  await db.$client.end();
});

const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; message: string }) => error.code ?? error.message,
  );
/** The last name is Webinar, because other tests look for Ada Example as the only one. */
async function newMember(name: string) {
  const actor = await as('member');
  const [row] = await db
    .insert(member)
    .values({
      fullName: name,
      userId: actor.userId,
      chapterId: `T-${randomUUID().slice(0, 8)}`,
    })
    .returning();
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  await db
    .insert(chapterStatusChange)
    .values({ memberId: row!.id, toStatus: 'active', reason: why });
  await db
    .insert(membershipTerm)
    .values({ memberId: row!.id, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
  return { ...actor, name, memberId: row!.id };
}
/** Drafted, sent, approved by someone else and published, two days ahead. */
async function published(title: string) {
  const at = (hours: number) => toLagosInput(new Date(Date.now() + hours * 3_600_000));
  const id = await saveEvent(db, team, {
    title,
    description: 'An invented evening about listening.',
    hostName: 'Host Example',
    startsAt: at(48),
    endsAt: at(49.5),
    capacity: '50',
    audience: 'public_and_guests',
  });
  await submitEvent(db, team, { event: id, reason: why });
  const request = (await getEvent(db, director, id))!.request!.id;
  await decideEvent(db, director, { event: id, request, decision: 'approved', reason: why });
  return id;
}
/**
 * Lets the days pass. The portal never moves a published event into the past, so the owner of the test database does it
 * here. This is the only step that a real webinar would not have.
 */
async function letItPass(id: string, startsAt: string) {
  await owner.query('begin');
  await owner.query('alter table event disable trigger user');
  await owner.query(
    `update event set starts_at = $2::timestamptz, ends_at = $2::timestamptz + interval '90 minutes' where id = $1`,
    [id, startsAt],
  );
  await owner.query('alter table event enable trigger user');
  await owner.query('commit');
}
async function addReport(eventId: string, rows: string[]) {
  const heading = `Name,Email,Join time,Leave time,${randomUUID()}`;
  const bytes = Buffer.from([heading, ...rows].join('\r\n'));
  const file = { kind: 'attendance_report', name: 'report.csv', bytes } as const;
  const sent = await receiveUpload(db, team, file, storage);
  if (!sent.ok) throw new Error(sent.problem);
  const scanner = createScanner({ SCAN_MODE: 'local' });
  await createFileCheck(db, storage, scanner)({ fileId: sent.fileId });
  await importReport(
    db,
    team,
    {
      event: eventId,
      file: sent.fileId,
      headingRow: '1',
      name: 'Name',
      email: 'Email',
      joined: 'Join time',
      left: 'Leave time',
      dayOrder: 'year',
      timeZone: 'Africa/Lagos',
    },
    storage,
  );
}
async function answer(eventId: string, name: string, who: string) {
  const group = (await getMatching(db, team, eventId))!.find(
    (one) => one.open && one.name === name,
  )!;
  await reviewRows(db, team, {
    event: eventId,
    rows: group.rows,
    seen: group.seen,
    owner: who,
    reason: why,
  });
}
const countsOf = (event: ReportEvent) =>
  Object.fromEntries(reportGroupNames.map((group) => [group, countGroup(event, group)]));
const make = async (eventId: string) => {
  for (const one of await listCertificates(db, team, eventId))
    if (one.status === 'waiting') await createCertificateMaker(db, storage)({ documentId: one.id });
};
const settle = async (change: string) =>
  decideCertificateChange(db, director, {
    request: (await listWaitingChanges(db, director)).find((one) => one.id === change)!.request,
    decision: 'approved',
    reason: why,
  });
const tasksOf = async (eventId: string) =>
  (await listEducationTasks(db, team))
    .filter((one) => one.eventId === eventId)
    .map((one) => [one.kind, one.count]);
/** What the tables themselves say, without any code of the reports. */
async function raw(eventId: string) {
  const { rows } = await owner.query(
    `with report as (
       select i.id from attendance_import i where i.event_id = $1
         and not exists (select 1 from attendance_import n where n.replaces_id = i.id)),
     place as (select r.* from registration r where r.event_id = $1),
     came as (
       select distinct e.registration_id id from attendance_entry e join event v on v.id = e.event_id
       where e.import_id in (select id from report) and e.registration_id is not null
         and least(e.left_at, v.ends_at) > greatest(e.joined_at, v.starts_at)),
     decided as (
       select d.* from eligibility_decision d join certificate_batch b on b.id = d.batch_id
         join approval_decision a on a.request_id = b.approval_request_id and a.decision = 'approved'
       where b.event_id = $1),
     paper as (select c.*, f.created_at ready_at from certificate c join place on place.id = c.registration_id
       left join stored_file f on f.id = c.file_id)
     select
       (select count(*)::int from place where status = 'registered') held,
       (select count(*)::int from place where status = 'cancelled') cancelled,
       (select count(*)::int from place where status = 'registered' and member_id is not null) member,
       (select count(*)::int from came) attended,
       (select count(*)::int from decided where outcome in ('eligible', 'exception')) qualifies,
       (select count(*)::int from paper where revoked_at is null and status = 'ready') certified,
       (select count(*)::int from paper p where revoked_at is not null
         and not exists (select 1 from paper n where n.replaces_certificate_id = p.id)) withdrawn,
       (select count(*)::int from paper where replaces_certificate_id is not null) replaced,
       (select count(distinct lower(reported_email))::int from attendance_entry
         where import_id in (select id from report) and set_aside = 'not_registered') came_without,
       (select percentile_cont(0.5) within group (order by extract(epoch from first.at - v.ends_at) / 86400)
         from (select registration_id, min(ready_at) at from paper group by 1) first, event v
         where v.id = $1) days`,
    [eventId],
  );
  return rows[0] as Record<string, number>;
}

describe('one realistic webinar, from the first draft to a corrected certificate', () => {
  it('gives reports that match the raw records at every step', async () => {
    const title = `TEST webinar ${randomUUID().slice(0, 8)}`;
    const id = await published(title);
    const [ada, chika, dayo, efe, femi, gozi, halima] = [
      await newMember('Ada Webinar'),
      await newMember('Chika Webinar'),
      await newMember('Dayo Webinar'),
      await newMember('Efe Webinar'),
      await newMember('Femi Webinar'),
      await newMember('Gozi Webinar'),
      await newMember('Halima Webinar'),
    ];
    for (const one of [ada, ada, chika, dayo, efe, femi, gozi, halima])
      await registerMember(db, one, { event: id }); // Ada asks twice and still has one place.
    const guest = `bayo-${randomUUID()}@example.test`;
    await askGuestPlace(db, { event: id, name: 'Bayo Webinar', email: guest }, randomUUID());
    const [asked] = await db
      .select()
      .from(eventGuest)
      .where(and(eq(eventGuest.eventId, id), eq(eventGuest.email, guest)));
    await confirmGuestPlace(db, createGuestToken(asked!.id));
    await cancelOwnPlace(db, efe, { event: id });

    const before = (await getEventReport(db, team, id))!;
    expect(before.state).toBe('upcoming');
    expect(countsOf(before)).toMatchObject({ held: 7, cancelled: 1, attended: null });
    expect(await tasksOf(id)).toEqual([]);

    // Half past midnight on 1 May in Lagos is still April in UTC. It belongs to May.
    await letItPass(id, '2003-04-30T23:30:00Z');
    expect(await tasksOf(id)).toEqual([['no_report', 1]]);
    const { totals: early } = await getEducationReport(db, team, may);
    expect(early).toMatchObject({ over: 1, notKnown: 1, attendance: { part: 0, whole: 0 } });
    const april = await getEducationReport(db, team, { from: '2003-04-01', to: '2003-04-30' });
    expect(april.events).toEqual([]);

    const places = await owner.query(
      'select id, full_name, email from registration where event_id = $1',
      [id],
    );
    const place = (name: string) =>
      places.rows.find((one: { full_name: string }) => one.full_name === `${name} Webinar`) as {
        id: string;
        email: string;
      };
    const row = (name: string, from: string, to: string, email = place(name).email) =>
      `${name} Webinar,${email},2003-05-01 ${from},2003-05-01 ${to}`;
    await addReport(id, [
      row('Ada', '00:30', '01:00'),
      row('Ada', '00:50', '01:30'), // Comes back, and the two overlap: one person, 60 minutes.
      row('Ada', '00:50', '01:30'), // The same row again.
      row('Bayo', '01:00', '02:00'), // Half an hour late, and long enough.
      row('Dayo', '00:30', '02:00', 'dayo.phone@example.test'), // Another address.
      row('Femi', '00:30', '00:50'),
      row('Gozi', '00:30', '01:14'), // One minute short.
      row('Halima', '00:30', '02:00'),
      row('Ife', '00:30', '01:00', 'ife@example.test'), // Never registered, joined twice.
      row('Ife', '01:10', '02:00', 'ife@example.test'),
      row('Recorder', '00:30', '02:00', ''),
    ]);

    // Five rows are open. Nothing is called zero, and nobody absent.
    const unclear = (await getEventReport(db, team, id))!;
    expect(unclear).toMatchObject({ state: 'rows_open', rows: { total: 11, matched: 6, open: 5 } });
    expect(countsOf(unclear)).toMatchObject({ held: 7, attended: null, absent: null });
    expect(unclear.people.map((one) => outcomeOf(unclear, one))).not.toContain(
      'No attendance found',
    );
    expect(await tasksOf(id)).toEqual([['rows_open', 5]]);
    expect(await listOwnPastEvents(db, chika)).toMatchObject([
      { state: 'not_known', minutes: null },
    ]);
    expect((await getEducationMeasures(db, board, may)).rows).toEqual({ part: 5, whole: 11 });

    await answer(id, 'Ada Webinar', 'repeat');
    await answer(id, 'Dayo Webinar', `place:${place('Dayo').id}`);
    await answer(id, 'Ife Webinar', 'not_registered');
    await answer(id, 'Recorder Webinar', 'not_a_person');
    expect(countsOf((await getEventReport(db, team, id))!)).toMatchObject({
      attended: 6,
      absent: 1,
      qualifies: null, // Attendance is known, but there is no rule to judge it by.
    });
    expect(await tasksOf(id)).toEqual([['no_rule', 1]]);
    await setEventRule(db, team, { event: id, rule, reason: why });
    await askException(db, team, { event: id, place: place('Gozi').id, reason: 'Power cut' });
    // An exception that was only asked for does not qualify anyone.
    expect(countsOf((await getEventReport(db, team, id))!)).toMatchObject({
      qualifies: 4,
      exception: 1,
      too_short: 1,
      listed: 0,
    });
    expect(await tasksOf(id)).toEqual([['not_sent', 1]]);

    const send = async () =>
      sendList(db, team, {
        event: id,
        seen: (await getEligibility(db, team, id))!.seen,
        design,
        reason: why,
      });
    const judge = async (decision: string) =>
      decideList(db, director, {
        request: (await listWaitingLists(db, director)).find((one) => one.eventId === id)!.request
          .id,
        decision,
        reason: why,
      });
    await send();
    expect(await tasksOf(id)).toEqual([['list_waiting', 1]]);
    await judge('returned');
    expect(await tasksOf(id)).toEqual([['returned', 1]]);
    await send();
    expect(await judge('approved')).toEqual({ decision: 'approved', issued: 5 });
    const { totals: making } = await getEducationReport(db, team, may);
    expect(making).toMatchObject({ waiting: 5, completion: { part: 0, whole: 5 } });
    expect(making.issuing).toEqual({ n: 0, days: null });
    expect(await tasksOf(id)).toEqual([]);
    await make(id);

    const certificates = await listCertificates(db, team, id);
    const paper = (name: string) => certificates.find((one) => one.name === `${name} Webinar`)!.id;
    const first = await getEducationReport(db, team, may);
    const correction = await askChange(db, team, {
      kind: 'correct',
      certificate: paper('Ada'),
      name: 'Ada N. Webinar',
      design,
      reason: why,
    });
    expect(await tasksOf(id)).toEqual([['change_waiting', 1]]);
    await settle(correction);
    const withdrawal = { kind: 'withdraw', certificate: paper('Halima'), reason: why };
    await settle(await askChange(db, team, withdrawal));
    await make(id);
    expect(await tasksOf(id)).toEqual([]);

    // Worked out by hand, read from the tables, and reported: all three agree.
    const done = (await getEventReport(db, team, id))!;
    const byHand = {
      held: 7,
      member: 6,
      guest: 1,
      cancelled: 1,
      attended: 6,
      absent: 1,
      qualifies: 5,
      too_short: 1,
      exception: 0,
      listed: 5,
      certified: 4,
      making: 0,
      failed: 0,
      withdrawn: 1,
      no_design: 0,
    };
    expect(countsOf(done)).toEqual(byHand);
    expect(done).toMatchObject({ state: 'settled', list: 'approved', replaced: 1, cameWithout: 1 });
    expect(done.rows).toEqual({
      total: 11,
      matched: 7,
      open: 0,
      notRegistered: 2,
      notAPerson: 1,
      repeat: 1,
      leftOut: 0,
      earlier: 0,
    });
    const tables = await raw(id);
    for (const [name, value] of Object.entries(countsOf(done)))
      if (name in tables) expect(tables[name], name).toBe(value);
    expect([tables.replaced, tables.came_without]).toEqual([1, 1]);
    const people = Object.fromEntries(
      done.people.map((one) => [one.name.split(' ')[0], [outcomeOf(done, one), one.lateMinutes]]),
    );
    expect(people).toMatchObject({
      Ada: ['Qualifies', 0],
      Bayo: ['Qualifies', 30],
      Chika: ['No attendance found', 0],
      Efe: ['Places given up', 0],
      Femi: ['Too short', 0],
      Gozi: ['Qualifies', 0],
    });

    // Another event of the month whose rows are open, and a cancelled one. Neither may change a rate.
    const other = await published(`TEST open ${randomUUID().slice(0, 8)}`);
    await registerMember(db, chika, { event: other });
    await letItPass(other, '2003-05-31T20:00:00Z');
    await addReport(other, ['Someone,x@example.test,2003-05-31 21:00,2003-05-31 22:30']);
    const off = await published(`TEST cancelled ${randomUUID().slice(0, 8)}`);
    await registerMember(db, ada, { event: off });
    await cancelEvent(db, director, { event: off, reason: why });
    await letItPass(off, '2003-05-20T17:00:00Z');

    const { events, totals } = await getEducationReport(db, team, may);
    expect(events.map((one) => one.state)).toEqual(['settled', 'cancelled', 'rows_open']);
    expect(totals).toMatchObject({
      over: 2,
      upcoming: 0,
      cancelled: 1,
      held: 8,
      givenUp: 1,
      cameWithout: 1,
      attendance: { part: 6, whole: 7 },
      notKnown: 1,
      qualifying: { part: 5, whole: 6 },
      notJudged: 1,
      completion: { part: 4, whole: 5 },
      waiting: 0,
      rows: { part: 1, whole: 12 },
    });
    // The correction and the withdrawal did not change how long the first certificates took.
    expect(totals.issuing).toEqual(first.totals.issuing);
    expect(totals.issuing.n).toBe(5);
    expect(totals.issuing.days).toBeCloseTo(tables.days!, 3);

    // The Board, the measures and the files say the same.
    expect(await getEducationTotals(db, board, may)).toEqual(totals);
    const factsOf = async (key: string) =>
      Object.fromEntries(
        (await figures.find((one) => one.key === key)!.load(db, board, may)).facts!.map((one) => [
          one.label,
          one.value,
        ]),
      );
    expect(await factsOf('board_participation')).toEqual({
      'Events that are over': 2,
      'Of which attendance not known yet': 1,
      'Events still to come': 0,
      'Places held': 8,
      'Attendance rate': { part: 6, whole: 7 },
    });
    expect(await factsOf('board_certificates')).toEqual({
      'On approved lists': 5,
      'Waiting for a first certificate': 0,
      Completion: { part: 4, whole: 5 },
    });
    expect(JSON.stringify([totals, await factsOf('board_participation')])).not.toMatch(
      /Webinar|TEST|@|T-/,
    );
    const measured = await readMeasures(db, board, may);
    expect(measured.attendance).toEqual({ kind: 'share', part: 1, whole: 12 });
    expect(measured.certificates).toMatchObject({ kind: 'days', of: 5 });

    const read = (body: string) => {
      const file = readCsv(body);
      if (!file.ok) throw new Error(file.problem);
      return file.rows.map(({ cells }) =>
        Object.fromEntries(file.headings.map((name, at) => [name, cells[at] ?? ''])),
      );
    };
    const eventFile = await exportEducationReport(db, head, {
      report: 'events',
      ...may,
      reason: 'For the yearly summary',
    });
    expect(eventFile.name).toBe('events-2003-05-01-to-2003-05-31.csv');
    const lines = read(eventFile.body);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({
      Event: title,
      'Starts (Lagos time)': '2003-05-01 00:30',
      'Places held': '7',
      Attended: '6',
      Qualifies: '5',
      'Certificate ready': '4',
    });
    expect(lines[2]).toMatchObject({ Attended: 'Not known yet', 'Rows that need an answer': '1' });
    const peopleFile = await exportEducationReport(db, head, {
      report: 'people',
      event: id,
      reason: 'To check the names',
    });
    const names = read(peopleFile.body);
    expect(names).toHaveLength(8);
    expect(names.filter((one) => one.Result === 'Qualifies')).toHaveLength(byHand.qualifies);
    expect(names.filter((one) => one.Certificate === 'Ready')).toHaveLength(byHand.certified);
    expect(names.find((one) => one.Name === 'Ada Webinar')).toMatchObject({
      'Whole minutes attended': '60',
      Membership: 'Member',
    });
    // No address, and nothing about someone who never registered.
    expect(eventFile.body + peopleFile.body).not.toMatch(/@|Ife|Recorder/);

    // Members read their own history and nobody else's.
    expect(await listOwnPastEvents(db, ada)).toMatchObject([
      { state: 'cancelled', hasCertificate: false },
      { title, state: 'attended', minutes: 60, hasCertificate: true },
    ]);
    expect(await listOwnPastEvents(db, chika)).toMatchObject([
      { state: 'not_known', minutes: null },
      { state: 'absent', minutes: null, hasCertificate: false },
    ]);
    expect(await listOwnPastEvents(db, halima)).toMatchObject([
      { state: 'attended', hasCertificate: false },
    ]);
    expect(await listOwnPastEvents(db, efe)).toMatchObject([{ state: 'given_up' }]);
    expect(JSON.stringify(await listOwnPastEvents(db, ada))).not.toMatch(/Webinar/);
    expect(await listOwnPastEvents(db, await newMember('Zainab Webinar'))).toEqual([]);
  }, 120_000);
});

describe('who may read and take the reports', () => {
  it('refuses every other role, and every export without the right person, reason and confirmation', async () => {
    const event = randomUUID();
    const ask = { report: 'events', ...may, reason: why };
    for (const role of roles) {
      const actor = actorWith([role], { userId: team.userId });
      const isEducation = role === 'education_director' || role === 'education_team';
      const seesTotals = ['president', 'vice_president', 'board_member'].includes(role);
      expect(decide(actor, 'education_report:view') === 'allowed', role).toBe(isEducation);
      for (const work of [
        () => getEducationReport(db, actor, may),
        () => getEventReport(db, actor, event),
        () => listEducationTasks(db, actor),
      ])
        expect(await refusal(work()), role).toBe(isEducation ? 'accepted' : 'not_allowed');
      expect(await refusal(getEducationTotals(db, actor, may)), role).toBe(
        seesTotals ? 'accepted' : 'not_allowed',
      );
      expect(await refusal(exportEducationReport(db, actor, ask)), role).toBe(
        role === 'education_director' ? 'accepted' : 'not_allowed',
      );
      if (role !== 'member')
        expect(await refusal(listOwnPastEvents(db, actor)), role).toBe('not_allowed');
    }
    // A member whose membership does not cover today.
    expect(await refusal(listOwnPastEvents(db, await as('member')))).toBe('not_allowed');
  }, 60_000);

  it('records who took which file and why, and refuses a careless request', async () => {
    const actor = await as('education_director');
    const ask = { report: 'events', ...may, reason: 'For the yearly summary' };
    const wrong: [object, string][] = [
      [{ ...ask, reason: ' ' }, 'invalid_input'],
      [{ ...ask, from: '2003-05-31', to: '2003-05-01' }, 'invalid_input'],
      [{ ...ask, from: '2001-01-01' }, 'invalid_input'],
      [{ ...ask, report: 'everyone' }, 'invalid_input'],
      [{ report: 'people', event: 'x', reason: why }, 'invalid_input'],
      [{ report: 'people', event: randomUUID(), reason: why }, 'not_found'],
    ];
    for (const [input, code] of wrong)
      expect(await refusal(exportEducationReport(db, actor, input))).toBe(code);
    const old = { ...actor, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    expect(await refusal(exportEducationReport(db, old, ask))).toBe('confirmation_needed');
    const mine = () => db.select().from(auditEvent).where(eq(auditEvent.actorId, actor.userId));
    expect(await mine()).toEqual([]);
    await exportEducationReport(db, actor, ask);
    expect(await mine()).toMatchObject([
      {
        action: 'export.created',
        targetId: 'education_events',
        reason: 'For the yearly summary',
        metadata: { ...may, rows: expect.any(Number) as number },
      },
    ]);
  });

  it('makes text from a name that a spreadsheet would run', async () => {
    const id = await published('=HYPERLINK("x")');
    await letItPass(id, '2003-07-10T17:00:00Z');
    const { body } = await exportEducationReport(db, head, {
      report: 'events',
      from: '2003-07-01',
      to: '2003-07-31',
      reason: why,
    });
    expect(body).toContain(`"'=HYPERLINK(""x"")"`);
    // Nobody registered, so there is nothing to wait for.
    expect(await tasksOf(id)).toEqual([]);
  });
});
