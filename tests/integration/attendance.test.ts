import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attendanceTemplate,
  discardReport,
  getAttendance,
  getEligibility,
  importReport,
  listPastEvents,
  previewReport,
  saveEvent,
  sendList,
  setEventRule,
} from '@/modules/education';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  attendanceEntry,
  attendanceImport,
  auditEvent,
  event,
  registration,
  storedFile,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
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

// Every event, name and address here is invented.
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
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-attendance-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  [team, colleague, director] = (await Promise.all([
    as('education_team'),
    as('education_director'),
    as('membership_director'),
  ])) as [Actor, Actor, Actor];
});
beforeEach(() => {
  // Everything here must work with Zoom switched off.
  settings.current = {
    ATTENDANCE_MODE: 'open',
    ELIGIBILITY_MODE: 'open',
    CERTIFICATES_MODE: 'closed',
    ZOOM_MODE: 'disabled',
  };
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
const past = () =>
  approvedEvent(db, `Invented past ${randomUUID().slice(0, 8)}`, team.userId, director.userId);
const headings = 'Name,Email,Join time,Leave time';
const rowOf = (name: string = randomUUID(), from = '18:00', to = '19:00') =>
  `${name},${name}@example.test,2026-03-14 ${from},2026-03-14 ${to}`;
async function send(rows: string[], by = team, check = true) {
  const bytes = Buffer.from([headings, ...rows].join('\r\n'));
  const added = await receiveUpload(
    db,
    by,
    { kind: 'attendance_report', name: 'report.csv', bytes },
    storage,
  );
  if (!added.ok) throw new Error(added.problem);
  if (check)
    await createFileCheck(
      db,
      storage,
      createScanner({ SCAN_MODE: 'local' }),
    )({ fileId: added.fileId });
  return added.fileId;
}
const choices = {
  headingRow: '1',
  name: 'Name',
  email: 'Email',
  registrant: '',
  joined: 'Join time',
  left: 'Leave time',
  dayOrder: 'year',
  timeZone: 'Africa/Lagos',
};
const add = (id: string, file: string, more: object = {}, by = team) =>
  importReport(db, by, { event: id, file, ...choices, ...more }, storage);
const importsOf = (id: string) =>
  db.select().from(attendanceImport).where(eq(attendanceImport.eventId, id));

describe('attendance from a file', () => {
  it('is only for Education', async () => {
    const id = await past();
    const file = await send([rowOf()]);
    for (const role of roles.filter((one) => !one.startsWith('education'))) {
      const actor = actorWith([role], { userId: team.userId });
      for (const work of [
        () => listPastEvents(db, actor),
        () => getAttendance(db, actor, id),
        () => previewReport(db, actor, { event: id, file }, storage),
        () => add(id, file, {}, actor),
        () => discardReport(db, actor, { file }),
      ])
        expect(await refusal(work()), role).toBe('not_allowed');
    }
    expect(await importsOf(id)).toEqual([]);
  });

  it('is shown first, and saves nothing until it is added', async () => {
    const id = await past();
    const file = await send([rowOf('ada'), 'Bayo,,soon,later']);
    const first = await previewReport(db, team, { event: id, file }, storage);
    expect(first).toMatchObject({
      headings: ['Name', 'Email', 'Join time', 'Leave time'],
      guess: { name: 'Name', joined: 'Join time' },
      columns: null,
      report: null,
    });
    const tried = await previewReport(db, team, { event: id, file, ...choices }, storage);
    expect(tried.report).toMatchObject({
      rows: [{ row: 2, displayName: 'ada' }],
      broken: [{ row: 3, problem: 'time' }],
    });
    expect(tried.facts).toMatchObject({ outside: 0, timesFit: true });
    expect(await importsOf(id)).toEqual([]);

    expect(await refusal(add(id, file))).toBe('reason_left_out');
    expect(await add(id, file, { leftOutReason: why })).toEqual({ rows: 1, leftOut: 1 });
    const [kept] = await importsOf(id);
    expect(kept).toMatchObject({
      source: 'csv',
      fileId: file,
      importedBy: team.userId,
      headingRow: 1,
      joinedColumn: 'Join time',
      registrantColumn: null,
      dayOrder: 'year',
      timeZone: 'Africa/Lagos',
      leftOut: 1,
      leftOutReason: why,
    });
    const [stored] = await db.select().from(storedFile).where(eq(storedFile.id, file));
    expect(kept!.contentSha256).toBe(stored!.sha256);
    const entries = await db
      .select()
      .from(attendanceEntry)
      .where(eq(attendanceEntry.importId, kept!.id));
    expect(entries).toMatchObject([
      {
        rowNumber: 2,
        reportedName: 'ada',
        reportedEmail: 'ada@example.test',
        joinedAt: new Date('2026-03-14T17:00:00Z'),
        leftAt: new Date('2026-03-14T18:00:00Z'),
        registrationId: null,
      },
    ]);
  });

  it('leaves a trace without names or addresses', async () => {
    const id = await past();
    await add(id, await send([rowOf('secret-name')]));
    const trace = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'attendance.added')));
    expect(trace).toMatchObject([
      { actorId: team.userId, metadata: { rows: 1, leftOut: 0, replaces: null } },
    ]);
    expect(JSON.stringify(trace.map((row) => ({ ...row, id: null })))).not.toContain('secret-name');
  });

  it('cannot be added twice, not even at the same moment or to another event', async () => {
    const [one, two] = [await past(), await past()];
    const rows = [rowOf()];
    const files = [await send(rows), await send(rows), await send(rows)];
    const results = await Promise.all([
      refusal(add(one, files[0]!)),
      refusal(add(one, files[1]!, { replaceReason: why })),
      refusal(add(two, files[2]!)),
    ]);
    expect(results.sort()).toEqual(['accepted', 'same_file', 'same_file']);
    expect((await importsOf(one)).length + (await importsOf(two)).length).toBe(1);
  });

  it('makes a corrected file the next version, and keeps the earlier one', async () => {
    const id = await past();
    await add(id, await send([rowOf('first')]));
    const file = await send([rowOf('second'), rowOf('third')]);
    expect(await refusal(add(id, file))).toBe('reason_replace');
    await add(id, file, { replaceReason: why }, team);
    const view = (await getAttendance(db, colleague, id))!;
    expect(view.versions).toMatchObject([
      { isCurrent: true, rows: 2, replaceReason: why },
      { isCurrent: false, rows: 1, replaceReason: null },
    ]);
    expect(view.entries.map((entry) => entry.name)).toEqual(['second', 'third']);
    expect((await listPastEvents(db, team)).find((row) => row.id === id)).toMatchObject({
      rows: 2,
    });
    const [old] = (await importsOf(id)).filter((row) => row.replacesId === null);
    expect(
      await refusal(
        db
          .update(attendanceImport)
          .set({ timeZone: 'UTC' })
          .where(eq(attendanceImport.id, old!.id)),
      ),
    ).not.toBe('accepted');
    // The database itself refuses a second first report.
    expect(
      await refusal(
        db.insert(attendanceImport).values({
          eventId: id,
          source: 'csv',
          contentSha256: 'a'.repeat(64),
          importedBy: team.userId,
        }),
      ),
    ).toContain('replaces the current one');
  });

  it('asks for a clear yes when the times are not those of the event', async () => {
    const id = await past();
    const file = await send([rowOf()]);
    const wrong = { timeZone: 'America/Los_Angeles' };
    expect(await refusal(add(id, file, wrong))).toBe('times_unsure');
    expect(await refusal(add(id, file, { ...wrong, sure: 'on' }))).toBe('accepted');
  });

  it('is refused for an event that has not begun, is a draft, or was cancelled', async () => {
    const file = await send([rowOf()]);
    const draft = await saveEvent(db, team, {
      title: 'Invented draft',
      startsAt: '2026-01-01T10:00',
      endsAt: '2026-01-01T11:00',
    });
    const cancelled = await past();
    await db
      .update(event)
      .set({ status: 'cancelled', cancelledAt: new Date(), cancelReason: why })
      .where(eq(event.id, cancelled));
    for (const id of [draft, cancelled, randomUUID()]) {
      expect(await refusal(add(id, file))).toMatch(/not_started|not_found/);
      expect(await getAttendance(db, team, id)).toBeNull();
    }
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-14T16:59:00Z') });
    try {
      expect(await refusal(add(await past(), file))).toBe('not_started');
    } finally {
      vi.useRealTimers();
    }
    expect(await getAttendance(db, team, 'not-an-id')).toBeNull();
  });

  it('is refused while the file is unchecked, belongs to a colleague, or has no usable row', async () => {
    const id = await past();
    expect(await refusal(add(id, await send([rowOf()], team, false)))).toBe('file_not_ready');
    expect(await refusal(add(id, await send([rowOf()], colleague)))).toBe('invalid_input');
    expect(await refusal(add(id, await send(['Ada,,soon,later'])))).toBe('no_rows');
    const file = await send([rowOf()]);
    expect(await refusal(add(id, file, { name: '', email: '' }))).toBe('columns');
    expect(await refusal(add(id, file, { left: 'Join time' }))).toBe('columns');
    expect(await refusal(add(id, file, { joined: 'Arrived' }))).toBe('columns');
    expect(await refusal(add(id, file, { timeZone: 'Lagos' }))).toBe('columns');
    expect(await refusal(add(id, file, { headingRow: '40' }))).toMatch(/unreadable_file|columns/);
    expect(await importsOf(id)).toEqual([]);
  });

  it('cannot be replaced once people were judged by it', async () => {
    const id = await past();
    await db
      .insert(registration)
      .values({ eventId: id, fullName: 'Attendee Example', email: 'attendee@example.test' });
    await add(id, await send([rowOf('attendee')]));
    const rule = await approvedRule(db, team, director);
    await setEventRule(db, team, { event: id, rule, reason: why });
    const { seen } = (await getEligibility(db, team, id))!;
    expect((await getAttendance(db, team, id))!.judged).toBe(false);
    expect(await sendList(db, team, { event: id, seen, reason: why })).toBe(1);
    expect((await getAttendance(db, team, id))!.judged).toBe(true);
    const file = await send([rowOf()]);
    expect(await refusal(add(id, file, { replaceReason: why }))).toBe('already_judged');
  });

  it('can be closed, while what was added stays readable', async () => {
    const id = await past();
    await add(id, await send([rowOf()]));
    const file = await send([rowOf()]);
    settings.current = { ATTENDANCE_MODE: 'closed', ZOOM_MODE: 'disabled' };
    expect(await refusal(add(id, file, { replaceReason: why }))).toBe('attendance_closed');
    expect((await getAttendance(db, team, id))!.versions).toHaveLength(1);
  });

  it('keeps a used file, and lets its owner throw away one that was not used', async () => {
    const id = await past();
    const [used, spare] = [await send([rowOf()]), await send([rowOf()])];
    await add(id, used);
    expect((await getAttendance(db, team, id))!.files.map((file) => file.id)).toContain(spare);
    expect(await refusal(discardReport(db, colleague, { file: spare }))).toBe('invalid_input');
    expect(await refusal(discardReport(db, team, { file: used }))).toBe('invalid_input');
    await discardReport(db, team, { file: spare });
    expect(await refusal(add(id, spare, { replaceReason: why }))).toBe('invalid_input');
  });

  it('lets only Education open the original', async () => {
    const id = await past();
    const file = await send([rowOf()]);
    await add(id, file);
    for (const role of roles)
      expect((await decideFile(db, await as(role), file)).decision, role).toBe(
        role.startsWith('education') ? 'allowed' : 'denied',
      );
    expect((await decideFile(db, null, file)).decision).toBe('unauthenticated');
  });

  it('has an empty template that the portal reads at once', () => {
    expect(attendanceTemplate().replace('\uFEFF', '').trim()).toBe(
      'Name,Email,Registrant ID,Join time,Leave time',
    );
  });
});
