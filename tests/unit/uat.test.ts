import { existsSync, readFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { cases, defects, type Case, type Defect } from '../uat/cases';
import {
  judge,
  keyOf,
  severityOf,
  writeRegister,
  type Result,
  type Results,
  type TestResult,
} from '../uat/register';

const file = 'tests/integration/invented.test.ts';
const results = (tests: Record<string, TestResult['status']>): Results => ({
  ranAt: '2026-01-01T00:00:00.000Z',
  build: { commit: 'abc1234', changed: false, fingerprint: 'invented' },
  tests: Object.fromEntries(
    Object.entries(tests).map(([title, status]) => [keyOf(file, title), { status, ms: 1 }]),
  ),
  failures: [],
});
const one = (titles: string[], more: Partial<Case> = {}): Case => ({
  id: 'UAT-X',
  area: 'Invented',
  title: 'Invented case',
  owner: 'Nobody',
  requirements: ['MEM-01'],
  steps: ['Look'],
  expected: 'It works',
  observed: 'It worked',
  tests: titles.map((title) => [file, title]),
  ...more,
});

describe('a case passes only when it was proven (OPS-08)', () => {
  it.each<[string, Case, Parameters<typeof results>[0], Result]>([
    ['every test passed', one(['a', 'b']), { a: 'passed', b: 'passed' }, 'Passed'],
    ['one test is missing', one(['a', 'b']), { a: 'passed' }, 'Not run'],
    ['one was skipped', one(['a', 'b']), { a: 'passed', b: 'skipped' }, 'Not run'],
    ['nothing ran', one(['a']), {}, 'Not run'],
    ['no test is named', one([]), { a: 'passed' }, 'Not run'],
    ['one failed and one is missing', one(['a', 'b']), { a: 'failed' }, 'Failed'],
    ['a longer title passed', one(['a']), { 'a and more': 'passed' }, 'Not run'],
    ['a star matches nothing', one(['with *']), { a: 'passed' }, 'Not run'],
    ['one of several values failed', one(['* x']), { 'a x': 'passed', 'b x': 'failed' }, 'Failed'],
    ['all values passed', one(['* x']), { 'a x': 'passed', 'b x': 'passed' }, 'Passed'],
    ['it is blocked', one(['a'], { blocked: 'No access' }), { a: 'passed' }, 'Blocked'],
  ])('when %s', (_, asked, ran, expected) => {
    expect(judge(asked, results(ran))).toBe(expected);
    const text = writeRegister(results(ran), [asked], []);
    expect(text.includes('It worked')).toBe(expected === 'Passed');
    const line = text.split('\n').find((each) => each.startsWith('| UAT-X '))!;
    // An owner has accepted nothing, whatever the developer saw.
    expect(line).toMatch(/\| Not run \|$/);
  });

  it('counts a failure as blocking until somebody rates it, and a fixed defect as closed', () => {
    const defect: Defect = {
      id: 'DEF-X',
      case: 'UAT-X',
      severity: 'Minor',
      found: 'Now',
      problem: 'Invented',
      fix: null,
    };
    const asked = one(['a']);
    expect(severityOf(asked, 'Failed', [])).toBe('Blocking until rated');
    expect(severityOf(asked, 'Failed', [defect])).toBe('Minor');
    expect(severityOf(asked, 'Passed', [defect])).toBe('Minor');
    expect(severityOf(asked, 'Passed', [{ ...defect, fix: 'Done' }])).toBe('None');
    expect(severityOf(asked, 'Failed', [{ ...defect, fix: 'Done' }])).toBe('Blocking until rated');
  });
});

describe('the cases', () => {
  const known = new Set(
    [...readFileSync('docs/requirements.md', 'utf8').matchAll(/^\| ([A-Z]+-\d\d) /gm)].map(
      (match) => match[1],
    ),
  );
  it('have IDs of their own, real requirements, and tests or a reason why not', () => {
    expect(new Set(cases.map((each) => each.id)).size).toBe(cases.length);
    for (const each of cases) {
      expect(each.id).toMatch(/^UAT-1A-\d\d$/);
      for (const requirement of each.requirements) expect(known, each.id).toContain(requirement);
      expect(each.requirements.length, each.id).toBeGreaterThan(0);
      expect(each.tests.length > 0, each.id).toBe(!each.blocked);
      expect(Boolean(each.observed), each.id).toBe(!each.blocked);
      for (const [name] of each.tests) expect(existsSync(name), name).toBe(true);
    }
    expect(new Set(defects.map((each) => each.id)).size).toBe(defects.length);
    for (const each of defects) expect(cases.map((c) => c.id)).toContain(each.case);
  });

  it('are in the register exactly as the recorded results give them', async () => {
    const recorded = JSON.parse(readFileSync('docs/evidence/p24/results.json', 'utf8')) as Results;
    const register = 'docs/uat-register.md';
    const style = await resolveConfig(register);
    expect(readFileSync(register, 'utf8').replaceAll('\r\n', '\n')).toBe(
      await format(writeRegister(recorded), { ...style, parser: 'markdown' }),
    );
    for (const failure of recorded.failures) expect(failure.ranAt).toBeTruthy();
  });
});
