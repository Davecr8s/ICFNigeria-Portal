import { describe, expect, it } from 'vitest';
import {
  countGroup,
  median,
  nextTask,
  outcomeOf,
  totalsOf,
  type ReportEvent,
  type ReportPerson,
} from '@/modules/education/report-count';

// Every event and person here is invented.
const endsAt = new Date('2026-03-14T18:30:00Z');
const after = (days: number) => new Date(+endsAt + days * 86_400_000);
const person = (more: Partial<ReportPerson> = {}): ReportPerson => ({
  id: 'p',
  name: 'Ada Example',
  chapterId: null,
  isMember: true,
  held: true,
  joins: 1,
  seconds: 3600,
  lateMinutes: 0,
  result: 'eligible',
  listed: false,
  certificate: null,
  certificateId: null,
  number: null,
  firstReadyAt: null,
  ...more,
});
const eventWith = (people: ReportPerson[], more: Partial<ReportEvent> = {}): ReportEvent => ({
  id: 'e',
  title: 'Invented webinar',
  startsAt: new Date('2026-03-14T17:00:00Z'),
  endsAt,
  state: 'settled',
  hasRule: true,
  list: null,
  rows: null,
  cameWithout: 0,
  replaced: 0,
  people,
  ...more,
});
const absent = person({ seconds: 0, joins: 0, result: 'absent' });

describe('the definitions of the Education reports', () => {
  it('never takes a place for attendance', () => {
    const totals = totalsOf([eventWith([person(), absent, absent, absent])]);
    expect(totals).toMatchObject({ held: 4, attendance: { part: 1, whole: 4 } });
    expect(totals.qualifying).toEqual({ part: 1, whole: 1 });
  });

  it('says "not known" instead of zero, and leaves such an event out of the rate', () => {
    for (const state of ['upcoming', 'no_report', 'rows_open'] as const) {
      const event = eventWith([absent], { state });
      expect(countGroup(event, 'attended'), state).toBeNull();
      expect(countGroup(event, 'absent'), state).toBeNull();
      expect(countGroup(event, 'held'), state).toBe(1);
      expect(totalsOf([event, eventWith([person()])]).attendance, state).toEqual({
        part: 1,
        whole: 1,
      });
    }
    expect(outcomeOf(eventWith([], { state: 'rows_open' }), absent)).toBe('Not known yet');
    const noRule = eventWith([person({ result: 'no_rule' })], { hasRule: false });
    expect(countGroup(noRule, 'attended')).toBe(1);
    expect(countGroup(noRule, 'qualifies')).toBeNull();
    expect(totalsOf([noRule])).toMatchObject({ notKnown: 0, notJudged: 1 });
  });

  it('keeps a cancelled event and a place that was given up out of the sums', () => {
    const totals = totalsOf([
      eventWith([person()], { state: 'cancelled' }),
      eventWith([person(), person({ held: false, seconds: 0 })]),
    ]);
    expect(totals).toMatchObject({ over: 1, cancelled: 1, held: 1, givenUp: 1 });
    expect(totals.attendance).toEqual({ part: 1, whole: 1 });
  });

  it('counts an exception only once it was approved', () => {
    const asked = person({ result: 'exception', seconds: 2000 });
    expect(countGroup(eventWith([asked]), 'qualifies')).toBe(0);
    expect(countGroup(eventWith([asked]), 'exception')).toBe(1);
    expect(countGroup(eventWith([{ ...asked, listed: true }]), 'qualifies')).toBe(1);
  });

  it('measures the first certificate, whatever happened to it later', () => {
    const issued = (days: number, certificate: ReportPerson['certificate'] = 'valid') =>
      person({ listed: true, certificate, firstReadyAt: after(days) });
    const totals = totalsOf([
      eventWith([
        issued(1),
        issued(2, 'withdrawn'),
        issued(6),
        person({ listed: true, certificate: 'failed' }),
        person({ listed: true, certificate: 'making' }),
        person({ listed: true, certificate: 'none' }),
      ]),
    ]);
    expect(totals.issuing).toEqual({ n: 3, days: 2 });
    expect(totals.completion).toEqual({ part: 2, whole: 6 });
    expect(totals.waiting).toBe(2);
    expect([median([]), median([4]), median([1, 4])]).toEqual([null, 4, 2.5]);
  });

  it('names the first open step of an event, and nothing once it is finished', () => {
    const step = (more: Partial<ReportEvent>, people = [person()]) =>
      nextTask(eventWith(people, more));
    expect(step({ state: 'upcoming' })).toBeNull();
    expect(step({ state: 'cancelled' })).toBeNull();
    expect(step({ state: 'no_report', hasRule: false })).toBe('no_report');
    expect(step({ state: 'rows_open' })).toBe('rows_open');
    expect(step({ hasRule: false })).toBe('no_rule');
    expect(step({})).toBe('not_sent');
    expect(step({ list: 'withdrawn' })).toBe('not_sent');
    expect(step({ list: 'returned' })).toBe('returned');
    expect(step({ list: 'waiting' })).toBe('list_waiting');
    expect(step({ list: 'approved' })).toBeNull();
    // Nobody came, or nobody stayed long enough: there is no list to send.
    expect(step({ hasRule: false }, [absent])).toBeNull();
    expect(step({}, [person({ result: 'too_short', seconds: 60 })])).toBeNull();
  });
});
