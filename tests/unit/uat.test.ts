import { existsSync, readFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { readRequirements } from '../release/readiness';
import { accessChecks } from '../uat/access-checks';
import { cases, defects, type Case, type Defect } from '../uat/cases';
import { fixtures } from '../uat/fixtures';
import {
  judge,
  kept,
  keyOf,
  resultsOf,
  severityOf,
  summary,
  writeRegister,
  type Result,
  type Results,
  type TestResult,
} from '../uat/register';

const file = 'tests/integration/invented.test.ts';
/** The acceptance run writes these papers itself, and starts these tests again when they are written. */
const onPaper = it.skipIf(process.env.UAT_RUN);
const results = (tests: Record<string, TestResult['status']>): Results => ({
  ranAt: '2026-01-01T00:00:00.000Z',
  build: { commit: 'abc1234', changed: false, fingerprint: 'invented' },
  runs: [],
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
    ['it needs a person', one(['a'], { person: 'Look' }), { a: 'passed' }, 'Needs a person'],
    ['it is blocked', one(['a'], { blocked: 'No access' }), { a: 'passed' }, 'Blocked'],
  ])('when %s', (_, asked, ran, expected) => {
    expect(judge(asked, results(ran))).toBe(expected);
    const text = writeRegister(results(ran), [asked], []);
    expect(text.includes('It worked')).toBe(expected === 'Passed');
    const line = text.split('\n').find((each) => each.startsWith('| UAT-X '))!;
    // An owner has accepted nothing, whatever the developer saw.
    expect(line).toMatch(/\| Not run \|$/);
  });

  it('needs every browser that ran a test, and hides no skipped or repeated one', () => {
    const asked = one(['a']);
    const ran = results({ a: 'passed' });
    ran.tests[`${file} [webkit] > a`] = { status: 'passed', ms: 1, tries: 2 };
    ran.tests[`${file} [webkit] > b`] = { status: 'skipped', ms: 0, why: 'Invented reason' };
    expect(judge(asked, ran)).toBe('Passed');
    const text = writeRegister(ran, [asked], []);
    expect(text).toContain(`| ${file} [webkit] > a | 2 |`);
    expect(text).toContain(`| ${file} [webkit] > b | Invented reason |`);
    ran.tests[`${file} [webkit] > a`]!.status = 'failed';
    expect(judge(asked, ran)).toBe('Failed');
  });

  it('lets no failed test hide behind passed or blocked cases', () => {
    const ran = results({ a: 'passed', b: 'failed' });
    expect(summary(ran, [one(['a'])], [])).toMatchObject({
      loose: [keyOf(file, 'b')],
      blocking: 1,
    });
    expect(summary(ran, [one(['b'], { blocked: 'No access' })], []).blocking).toBe(1);
    expect(summary(ran, [one(['b'])], [])).toMatchObject({ loose: [], blocking: 1 });
    expect(summary(ran, [one(['a'])], [], [one(['a']), one(['b'])]).loose).toEqual([]);
    expect(writeRegister(ran, [one(['a'])], [])).toContain(`blocking: ${keyOf(file, 'b')}`);
  });

  it('counts a failure as blocking until somebody rates it, and a fixed defect as closed', () => {
    const defect: Defect = {
      id: 'DEF-X',
      case: 'UAT-X',
      severity: 'Minor',
      owner: 'Nobody',
      found: 'Now',
      problem: 'Invented',
      fix: null,
    };
    const asked = one(['a']);
    expect(severityOf(asked, 'Failed', [])).toBe('Blocking until rated');
    // An open defect about something else rates nothing.
    expect(severityOf(asked, 'Failed', [defect])).toBe('Blocking until rated');
    expect(severityOf(asked, 'Failed', [{ ...defect, failsTheCase: true }])).toBe('Minor');
    expect(severityOf(asked, 'Passed', [defect])).toBe('Minor');
    expect(severityOf(asked, 'Passed', [{ ...defect, fix: 'Done' }])).toBe('None');
    expect(severityOf(asked, 'Failed', [{ ...defect, fix: 'Done' }])).toBe('Blocking until rated');
  });
});

describe('the cases', () => {
  const requirements = readRequirements(readFileSync('docs/traceability.csv', 'utf8'));
  const known = new Set(requirements.map(({ id }) => id));
  it('have IDs of their own, real requirements, and tests or a reason why not', () => {
    expect(new Set(cases.map((each) => each.id)).size).toBe(cases.length);
    for (const each of cases) {
      expect(each.id).toMatch(/^UAT-1[AB]-\d\d$/);
      for (const requirement of each.requirements) expect(known, each.id).toContain(requirement);
      expect(each.requirements.length, each.id).toBeGreaterThan(0);
      const waits = Boolean(each.blocked ?? each.person);
      expect([each.tests.length > 0, Boolean(each.observed)], each.id).toEqual([!waits, !waits]);
      expect(Boolean(each.blocked && each.person), each.id).toBe(false);
      for (const [name] of each.tests) expect(existsSync(name), name).toBe(true);
    }
    expect(new Set(defects.map((each) => each.id)).size).toBe(defects.length);
    for (const each of defects) expect(cases.map((c) => c.id)).toContain(each.case);
  });

  it('cover every requirement, or say why not and who must act', () => {
    const covered = new Set(cases.flatMap((each) => each.requirements));
    expect([...known].filter((id) => !covered.has(id))).toEqual([]);
    expect(known.size).toBe(81);
    for (const each of cases)
      expect(Boolean(each.acts), each.id).toBe(Boolean(each.blocked ?? each.person));
    // Each release is judged by its own cases, so a requirement needs one there.
    for (const { id, phase } of requirements.filter((one) => !one.phase.includes('1A')))
      expect(
        cases.some((one) => one.id.includes(`-${phase}-`) && one.requirements.includes(id)),
        id,
      ).toBe(true);
  });

  onPaper('name tests, pictures and invented records that exist', () => {
    const recorded = JSON.parse(readFileSync(kept, 'utf8')) as Results;
    const named = [
      ...cases.flatMap((each) => each.tests),
      ...accessChecks.flatMap(({ visitor, role, owner, right }) =>
        [visitor, role, owner, right].flatMap((tests) => (typeof tests === 'string' ? [] : tests)),
      ),
    ];
    for (const test of named)
      expect(resultsOf(recorded, test).length, test.join(': ')).toBeGreaterThan(0);
    for (const name of cases.flatMap((each) => each.pictures ?? []))
      expect(existsSync(`docs/evidence/p36/${name}.webp`), name).toBe(true);
    expect(new Set(fixtures.map((each) => each.id)).size).toBe(fixtures.length);
    for (const each of fixtures) expect(existsSync(each.source), each.source).toBe(true);
  });

  onPaper('are in the register exactly as the recorded results give them', async () => {
    const recorded = JSON.parse(readFileSync(kept, 'utf8')) as Results;
    const register = 'docs/uat-register.md';
    const style = await resolveConfig(register);
    expect(readFileSync(register, 'utf8').replaceAll('\r\n', '\n')).toBe(
      await format(writeRegister(recorded, cases, defects, requirements), {
        ...style,
        parser: 'markdown',
      }),
    );
    // No failure is ever taken out, also not one of an earlier step.
    const earlier = JSON.parse(readFileSync('docs/evidence/p24/results.json', 'utf8')) as Results;
    expect(recorded.failures.slice(0, earlier.failures.length)).toEqual(earlier.failures);
    for (const run of recorded.runs.filter((one) => one.failed))
      expect(recorded.failures.some((one) => one.ranAt === run.ranAt)).toBe(true);
  });
});
