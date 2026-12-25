import { describe, expect, it } from 'vitest';
import {
  countSeconds,
  judge,
  matchRow,
  suggestPlaces,
  type Join,
  type Place,
} from '@/modules/education/attendance-count';

// Every person and time here is invented.
const time = (text: string) => new Date(`2026-03-14T${text.padEnd(8, ':00')}Z`);
const join = (from: string, to: string): Join => ({ joinedAt: time(from), leftAt: time(to) });
const session = { startsAt: time('18:00'), endsAt: time('19:30') };
const minutes = (...joins: Join[]) => countSeconds(joins, session) / 60;

describe('counting time in a session', () => {
  it('counts an overlap once', () => {
    expect(minutes(join('18:00', '18:30'), join('18:20', '19:00'))).toBe(60);
    expect(minutes(join('18:00', '19:00'), join('18:10', '18:20'))).toBe(60);
    expect(minutes(join('18:00', '18:30'), join('18:00', '18:30'))).toBe(30);
    expect(minutes(join('18:20', '19:00'), join('18:00', '18:30'))).toBe(60);
  });
  it('does not count the time between two joins', () => {
    expect(minutes(join('18:00', '18:20'), join('18:50', '19:10'))).toBe(40);
    expect(minutes(join('18:00', '18:20'), join('18:20', '18:40'))).toBe(40);
  });
  it('counts only the planned time, unless the rule says otherwise', () => {
    const long = join('17:30', '20:00');
    expect(minutes(long)).toBe(90);
    expect(countSeconds([long], null) / 60).toBe(150);
    expect(minutes(join('17:00', '18:00'), join('19:30', '20:00'))).toBe(0);
  });
  it('never rounds up, not even many small parts', () => {
    expect(countSeconds([join('18:00', '18:44:59')], session)).toBe(2699);
    const almost = { joinedAt: time('18:00'), leftAt: new Date(+time('18:45') - 1) };
    expect(countSeconds([almost], session)).toBe(2699);
    expect(countSeconds([], session)).toBe(0);
  });
});

describe('judging', () => {
  const base = {
    seconds: 2700,
    joins: 1,
    minimumMinutes: 45,
    hasReport: true,
    openRows: 0,
    hasException: false,
  };
  it('puts the boundary exactly on the minimum', () => {
    expect(judge({ ...base, seconds: 2699 })).toBe('too_short');
    expect(judge(base)).toBe('eligible');
    expect(judge({ ...base, seconds: 2701 })).toBe('eligible');
  });
  it('never lets a registration alone qualify, also not by exception', () => {
    const absent = { ...base, seconds: 0, joins: 0 };
    expect(judge(absent)).toBe('absent');
    expect(judge({ ...absent, hasException: true })).toBe('absent');
  });
  it('says not known while a row could still be theirs', () => {
    expect(judge({ ...base, seconds: 0, joins: 0, openRows: 1 })).toBe('unknown');
    expect(judge({ ...base, seconds: 60, openRows: 1 })).toBe('unknown');
    expect(judge({ ...base, openRows: 1 })).toBe('eligible');
  });
  it('qualifies nobody without a rule or a report', () => {
    expect(judge({ ...base, minimumMinutes: null })).toBe('no_rule');
    expect(judge({ ...base, hasReport: false })).toBe('no_report');
  });
  it('uses an exception only for someone who attended too short', () => {
    expect(judge({ ...base, seconds: 60, hasException: true })).toBe('exception');
    expect(judge({ ...base, hasException: true })).toBe('eligible');
  });
});

describe('matching a row', () => {
  const place = (id: string, more: Partial<Place> = {}): Place => ({
    id,
    name: `${id} Example`,
    email: `${id.toLowerCase()}@example.test`,
    status: 'registered',
    registrantId: null,
    otherEmails: [],
    ...more,
  });
  const places = [
    place('Ada', { registrantId: 'z-ada' }),
    place('Bayo', { otherEmails: ['bayo.work@example.test'] }),
    place('Chika', { status: 'cancelled' }),
  ];
  const row = (more: object) => ({ name: null, email: null, registrantId: null, ...more });
  it.each([
    ['the number of Zoom', { registrantId: 'z-ada' }, { placeId: 'Ada', basis: 'registrant' }],
    ['the same address', { email: ' BAYO@example.test' }, { placeId: 'Bayo', basis: 'email' }],
    ['another address', { name: 'Bayo Example', email: 'x@example.test' }, 'other_email'],
    ['a known work address', { email: 'bayo.work@example.test' }, 'other_email'],
    ['no address', { name: 'Ada Example' }, 'no_email'],
    ['a cancelled place', { email: 'chika@example.test' }, 'cancelled_place'],
    [
      'a number and another address',
      { registrantId: 'z-ada', email: 'bayo@example.test' },
      'disagree',
    ],
    [
      'an address with another number',
      { registrantId: 'z-9', email: 'ada@example.test' },
      'disagree',
    ],
  ])('with %s', (_, reported, expected) => {
    expect(matchRow(row(reported), places, false)).toEqual(
      typeof expected === 'string' ? { placeId: null, problem: expected } : expected,
    );
  });
  it('leaves an exact repeat to a person', () => {
    expect(matchRow(row({ registrantId: 'z-ada' }), places, true)).toEqual({
      placeId: null,
      problem: 'repeat',
    });
  });
  it('only suggests by name or another address, and never a cancelled place', () => {
    const names = (more: object) => suggestPlaces(row(more), places).map((one) => one.id);
    expect(names({ name: 'EXAMPLE, Bayó' })[0]).toBe('Bayo');
    expect(names({ email: 'bayo.work@example.test' })).toEqual(['Bayo']);
    expect(names({ name: 'Chika Example' })).not.toContain('Chika');
    expect(names({ name: 'iPhone' })).toEqual([]);
    expect(names({})).toEqual([]);
  });
});
