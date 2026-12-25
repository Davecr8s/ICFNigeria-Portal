import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  describeReport,
  guessColumns,
  readMoment,
  readReport,
  templateHeadings,
  type AttendanceColumns,
} from '@/modules/education/attendance-rows';
import { createPracticeZoom, createZoom, PracticeZoom, zoomReady } from '@/modules/education/zoom';

// Every name and address here is invented.
const columns: AttendanceColumns = {
  headingRow: 1,
  name: 'Name',
  email: 'Email',
  registrant: null,
  joined: 'Join time',
  left: 'Leave time',
  dayOrder: 'year',
  timeZone: 'Africa/Lagos',
};
const file = (...rows: string[]) => ['Name,Email,Join time,Leave time', ...rows].join('\r\n');
const read = (text: string, more: Partial<AttendanceColumns> = {}) => {
  const result = readReport(text, { ...columns, ...more });
  if (!result.ok) throw new Error(result.problem);
  return result.report;
};
const problemOf = (row: string) => read(file(row)).broken[0]?.problem;
const at = (text: string) => new Date(text);

describe('a time in a file', () => {
  it('is read in the order and the zone that were chosen', () => {
    const lagos = (text: string, order: 'year' | 'day' | 'month') =>
      readMoment(text, order, 'Africa/Lagos');
    const moment = at('2026-03-04T17:05:00Z');
    expect(lagos('2026-03-04 18:05:00', 'year')).toEqual(moment);
    expect(lagos('2026-03-04T18:05', 'year')).toEqual(moment);
    expect(lagos('04/03/2026 18:05', 'day')).toEqual(moment);
    expect(lagos('4.3.2026 18:05', 'day')).toEqual(moment);
    expect(lagos('03/04/2026 06:05:00 PM', 'month')).toEqual(moment);
    expect(lagos('03/04/2026 6:05 pm', 'month')).toEqual(moment);
    expect(readMoment('03/04/2026 12:05 AM', 'month', 'UTC')).toEqual(at('2026-03-04T00:05:00Z'));
    expect(readMoment('2026-07-01 13:00', 'year', 'America/New_York')).toEqual(
      at('2026-07-01T17:00:00Z'),
    );
  });

  it('is refused when it is not a real time or not in the chosen order', () => {
    for (const text of [
      '',
      '2026-03-04',
      '18:05',
      '2026-02-30 10:00',
      '2026-13-01 10:00',
      '2026-03-04 24:00',
      '2026-03-04 10:60',
      '2026-03-04 13:00 PM',
      '2026-03-04 00:10 AM',
      '2026-03/04 10:00',
      '04/03/2026 10:00',
      '26-03-04 10:00',
      '=NOW()',
    ])
      expect(readMoment(text, 'year', 'Africa/Lagos'), text).toBe('time');
    expect(readMoment('03/14/2026 10:00', 'day', 'UTC')).toBe('time');
  });

  it('is refused when the clocks changed then, because it could be an hour wrong', () => {
    const london = (text: string) => readMoment(text, 'year', 'Europe/London');
    expect(london('2026-10-25 01:30')).toBe('clock_change');
    expect(london('2026-03-29 01:30')).toBe('clock_change');
    expect(london('2026-10-25 00:59')).toEqual(at('2026-10-24T23:59:00Z'));
    expect(london('2026-10-25 02:00')).toEqual(at('2026-10-25T02:00:00Z'));
    expect(london('2026-03-29 02:00')).toEqual(at('2026-03-29T01:00:00Z'));
  });
});

describe('an attendance file', () => {
  it('keeps each join as its own row, and an empty address as unknown', () => {
    const { rows, broken } = read(
      file(
        'Ada Example,ada@example.test,2026-03-14 18:00:00,2026-03-14 18:20:00',
        'Ada Example,ada@example.test,2026-03-14 18:25:00,2026-03-14 19:30:00',
        'Late Example,,2026-03-14 19:10:00,2026-03-14 19:30:00',
      ),
    );
    expect(broken).toEqual([]);
    expect(rows.map((row) => [row.row, row.displayName, row.email])).toEqual([
      [2, 'Ada Example', 'ada@example.test'],
      [3, 'Ada Example', 'ada@example.test'],
      [4, 'Late Example', null],
    ]);
    expect(rows[0]).toMatchObject({
      joinedAt: at('2026-03-14T17:00:00Z'),
      leftAt: at('2026-03-14T17:20:00Z'),
    });
  });

  it('names each broken row and still reads the others', () => {
    const good = '2026-03-14 18:00,2026-03-14 19:00';
    expect(problemOf(`Ada,a@example.test,${good}`)).toBeUndefined();
    expect(problemOf(`,,${good}`)).toBe('nobody');
    expect(problemOf('Ada,,soon,2026-03-14 19:00')).toBe('time');
    expect(problemOf('Ada,,2026-03-14 18:00,')).toBe('time');
    expect(problemOf('Ada,,2026-03-14 19:00,2026-03-14 18:00')).toBe('order');
    expect(problemOf('Ada,,2026-03-14 19:00,2026-03-15 19:01')).toBe('too_long_here');
    expect(problemOf(`${'a'.repeat(301)},,${good}`)).toBe('too_long');
    expect(problemOf(`Example, Ada,,${good}`)).toBe('extra_cells');
    const mixed = read(file('Ada,,soon,later', `Bayo,,${good}`));
    expect(mixed.broken).toEqual([{ row: 2, problem: 'time' }]);
    expect(mixed.rows.map((row) => row.row)).toEqual([3]);
  });

  it('can have a summary above its headings', () => {
    const text = [
      'Meeting ID,Topic,Start Time,End Time',
      '80000000001,Invented evening,03/14/2026 06:00:00 PM,03/14/2026 07:30:00 PM',
      '',
      'Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Guest',
      'Ada Example,,03/14/2026 06:01:00 PM,03/14/2026 07:29:00 PM,88,Yes',
    ].join('\n');
    const { rows } = read(text, {
      headingRow: 4,
      name: 'Name (Original Name)',
      email: 'User Email',
      joined: 'Join Time',
      left: 'Leave Time',
      dayOrder: 'month',
    });
    expect(rows).toEqual([
      {
        row: 5,
        displayName: 'Ada Example',
        email: null,
        registrantId: null,
        joinedAt: at('2026-03-14T17:01:00Z'),
        leftAt: at('2026-03-14T18:29:00Z'),
      },
    ]);
  });

  it('is refused when a chosen column is not there', () => {
    expect(readReport(file('Ada,,x,y'), { ...columns, joined: 'Arrived' })).toEqual({
      ok: false,
      problem: 'columns',
    });
  });

  it('warns about repeats, missing addresses and times that do not fit the event', () => {
    const event = { startsAt: at('2026-03-14T17:00:00Z'), endsAt: at('2026-03-14T18:30:00Z') };
    const text = file(
      'Ada,ada@example.test,2026-03-14 18:00,2026-03-14 19:00',
      'ADA,Ada@Example.test,2026-03-14 18:00,2026-03-14 19:00',
      'Bayo,not an address,2026-03-14 18:00,2026-03-14 19:00',
    );
    expect(describeReport(read(text).rows, event)).toMatchObject({
      withoutEmail: 1,
      repeated: 1,
      outside: 0,
      timesFit: true,
      first: at('2026-03-14T17:00:00Z'),
      last: at('2026-03-14T18:00:00Z'),
    });
    const wrong = describeReport(read(text, { timeZone: 'America/Los_Angeles' }).rows, event);
    expect(wrong).toMatchObject({ outside: 3, timesFit: false });
    expect(describeReport([], event)).toMatchObject({ timesFit: false, first: null });
  });

  it('gets a first guess for its columns', () => {
    expect(guessColumns(templateHeadings)).toEqual({
      name: 'Name',
      email: 'Email',
      registrant: 'Registrant ID',
      joined: 'Join time',
      left: 'Leave time',
    });
    expect(guessColumns(['User Email', 'Name (Original Name)', 'Join Time'])).toMatchObject({
      name: 'Name (Original Name)',
      email: 'User Email',
      left: '',
    });
  });
});

describe('the practice Zoom', () => {
  let folder: string;
  let zoom: PracticeZoom;
  const details = {
    kind: 'meeting' as const,
    title: 'Invented evening',
    startsAt: at('2027-03-14T17:00:00Z'),
    endsAt: at('2027-03-14T18:00:00Z'),
  };
  const reference = '00000000-0000-4000-8000-000000000001';
  const person = { name: 'Ada Example', email: 'Ada@example.test' };
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'icf-zoom-'));
    zoom = new PracticeZoom(folder);
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  it('exists only when it is switched on', () => {
    expect(zoomReady({ ZOOM_MODE: 'disabled', APP_ENV: 'test' })).toBe(false);
    expect(() => createZoom({ ZOOM_MODE: 'disabled', APP_ENV: 'test' })).toThrow('switched off');
    expect(() => createPracticeZoom({ ZOOM_MODE: 'mock', APP_ENV: 'test' })).not.toThrow();
  });

  it('keeps the promises that the portal relies on', async () => {
    expect(await zoom.findSession(reference)).toBeNull();
    const id = await zoom.createSession(reference, details);
    expect(await zoom.findSession(reference)).toBe(id);
    expect(await zoom.findRegistrant(id, person.email)).toBeNull();
    const registrant = await zoom.register(id, person);
    expect(await zoom.findRegistrant(id, 'ada@EXAMPLE.test')).toBe(registrant);
    await zoom.cancelRegistrant(id, registrant);
    expect(await zoom.findRegistrant(id, person.email)).toBeNull();
    await zoom.updateSession(id, { ...details, title: 'Moved' });
    await zoom.cancelSession(id);
    expect(await zoom.inspect(id)).toMatchObject({ title: 'Moved', cancelled: true });
    await expect(zoom.register('80000000009', person)).rejects.toMatchObject({ code: 'refused' });
  });

  it('can fail, refuse, or do the work and lose the answer', async () => {
    const id = await zoom.createSession(reference, details);
    for (const answer of ['unavailable', 'refused'] as const) {
      await zoom.setAnswer(answer);
      await expect(zoom.register(id, person)).rejects.toMatchObject({ code: answer });
    }
    await zoom.setAnswer('lost');
    await expect(zoom.register(id, person)).rejects.toMatchObject({ code: 'unavailable' });
    expect((await zoom.inspect(id)).registrants).toHaveLength(1);
  });

  it('keeps no name, passcode or link', async () => {
    const id = await zoom.createSession(reference, details);
    await zoom.register(id, person);
    const kept = await Promise.all(
      (await readdir(folder)).map((name) => readFile(path.join(folder, name), 'utf8')),
    );
    expect(kept.join()).not.toMatch(/Ada Example|passcode|password|https?:|zak/i);
  });
});
