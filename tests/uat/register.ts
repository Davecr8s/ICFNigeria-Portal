import { accessChecks, type AccessCheck } from './access-checks';
import { cases, defects, type Case, type Defect } from './cases';
import { fixtures, fixturesOf } from './fixtures';

/** The recorded results. Those of P24 and P25 stay in docs/evidence/p24. */
export const kept = 'docs/evidence/p36/results.json';

/**
 * One test as the test programs reported it. The key is its file and its title. A browser test in another engine than
 * Chromium has the engine after its file. If several tests share a key, the worst result counts.
 */
export type TestResult = {
  status: 'passed' | 'failed' | 'skipped';
  ms: number;
  /** Why it was skipped, in its own words. */
  why?: string;
  /** How often it was tried, when that was more than once. */
  tries?: number;
};
/** One whole run, also when it failed. */
export type Run = { ranAt: string; commit: string; fingerprint: string } & Record<
  TestResult['status'],
  number
>;
export type Requirement = { id: string; title: string; phase: string };
export type Failure = { ranAt: string; test: string; message: string };
export type Results = {
  ranAt: string;
  /** The last commit, whether files differed from it, and a fingerprint of the files that ran. */
  build: { commit: string; changed: boolean; fingerprint: string };
  tests: Record<string, TestResult>;
  runs: Run[];
  /** Every failure of this run and of earlier ones. Nothing is ever taken out. */
  failures: Failure[];
};
export const resultNames = ['Passed', 'Failed', 'Blocked', 'Needs a person', 'Not run'] as const;
export type Result = (typeof resultNames)[number];

export const keyOf = (file: string, title: string) => `${file} > ${title}`;
const exact = (text: string) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
const pattern = (file: string, title: string) =>
  new RegExp(`^${exact(file)}( \\[[a-z]+\\])? > ${title.split('*').map(exact).join('.+')}$`, 's');
/** The results of one named test, in every browser that ran it. A name with a star can stand for several. */
export function resultsOf(results: Results, [file, title]: Case['tests'][number]) {
  const wanted = pattern(file, title);
  return Object.entries(results.tests)
    .filter(([key]) => wanted.test(key))
    .map(([, result]) => result);
}

/** Passed needs every named test to have run and passed. A test that is missing or was skipped did not run. */
export function judge(one: Case, results: Results): Result {
  if (one.blocked) return 'Blocked';
  if (one.person) return 'Needs a person';
  return judgeTests(one.tests, results);
}
function judgeTests(tests: Case['tests'], results: Results): Result {
  const found = tests.map((test) => resultsOf(results, test));
  if (found.flat().some((test) => test.status === 'failed')) return 'Failed';
  const all = found.length > 0 && found.every((tests) => tests.length > 0);
  return all && found.flat().every((test) => test.status === 'passed') ? 'Passed' : 'Not run';
}

/** A failed case that nobody has rated yet counts as blocking. */
export function severityOf(one: Case, result: Result, list: Defect[]) {
  const open = list.filter((defect) => defect.case === one.id && defect.fix === null);
  // An open defect about something else must not make a new failure look small.
  if (result === 'Failed' && !open.some((defect) => defect.failsTheCase))
    return 'Blocking until rated';
  return (
    (['Blocking', 'Major', 'Minor'] as const).find((severity) =>
      open.some((defect) => defect.severity === severity),
    ) ?? 'None'
  );
}

const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ');
const row = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
const table = (heads: string[], rows: string[][]) =>
  [row(heads), row(heads.map(() => '---')), ...rows.map(row)].join('\n');

export const releaseOf = (one: Case) => (one.id.includes('-1B-') ? '1B' : '1A');

/** `all` is every case, when `list` is only a part: a test of the other release is not a test without a case. */
export function summary(results: Results, list = cases, found = defects, all = list) {
  const judged = list.map((one) => ({ one, result: judge(one, results) }));
  const count = (result: Result) => judged.filter((each) => each.result === result).length;
  const shown = new Set(
    all
      .filter((one) => judge(one, results) === 'Failed')
      .flatMap((one) => one.tests.flatMap((test) => resultsOf(results, test))),
  );
  /** Failed tests that no failed case shows. Each one blocks, or a failure could hide behind passed cases. */
  const loose = Object.entries(results.tests)
    .filter(([, test]) => test.status === 'failed' && !shown.has(test))
    .map(([key]) => key);
  return {
    judged,
    count,
    loose,
    blocking:
      loose.length +
      judged.filter(({ one, result }) => severityOf(one, result, found).startsWith('Blocking'))
        .length,
  };
}

/** What the developer's run says about one requirement. It never says that the requirement was accepted. */
export function shownFor(id: string, judged: { one: Case; result: Result }[]) {
  const its = judged.filter(({ one }) => one.requirements.includes(id));
  const has = (result: Result) => its.some((each) => each.result === result);
  const rest = [has('Blocked') && 'part blocked', has('Needs a person') && 'part needs a person'];
  const first = has('Failed')
    ? 'Failed'
    : has('Not run')
      ? 'Not run'
      : has('Passed')
        ? 'Passed'
        : has('Blocked')
          ? 'Blocked'
          : has('Needs a person')
            ? 'Needs a person'
            : 'No case';
  return {
    result: first === 'Passed' ? [first, ...rest.filter(Boolean)].join(', ') : first,
    cases: its.map(({ one }) => one.id).join(', '),
  };
}

/** The whole of docs/uat-register.md, worked out from the results and from nothing else. */
export function writeRegister(
  results: Results,
  list = cases,
  found = defects,
  requirements: Requirement[] = [],
  checks: AccessCheck[] = accessChecks,
) {
  const { judged, count, loose, blocking } = summary(results, list, found);
  const { commit, changed, fingerprint } = results.build;
  const total = (status: TestResult['status']) =>
    Object.values(results.tests).filter((test) => test.status === status).length;
  const special = (
    wanted: (test: TestResult) => boolean,
    head: string,
    say: (test: TestResult) => string,
  ) => {
    const rows = Object.entries(results.tests).filter(([, test]) => wanted(test));
    return rows.length
      ? table(
          ['Test', head],
          rows.map(([key, test]) => [key, say(test)]),
        )
      : 'None.';
  };
  const parts = [
    '# UAT register',
    'Made by `npm run uat`. Do not edit it by hand: change the files in `tests/uat` and run the command again.',
    [
      '**This is a rehearsal by the developer, with invented data, a practice payment provider and a practice Zoom, on one computer.**',
      'It is not acceptance. No ICF owner has performed a case, so every row says "Not run" under Owner acceptance, and neither',
      'release is approved. How owners accept a case is in [uat.md](uat.md).',
    ].join('\n'),
    table(
      ['Developer run', 'All cases', 'Release 1A', 'Release 1B'],
      resultNames.map((result) => [
        result,
        String(count(result)),
        ...['1A', '1B'].map((release) =>
          String(
            judged.filter((each) => releaseOf(each.one) === release && each.result === result)
              .length,
          ),
        ),
      ]),
    ),
    [
      `- Run on: ${results.ranAt}`,
      `- Build: commit \`${commit}\`${changed ? ' with changes that were not committed yet' : ''}, source fingerprint \`${fingerprint}\``,
      `- Tests of this run: ${total('passed')} passed, ${total('failed')} failed, ${total('skipped')} skipped`,
      `- Blocking, open: ${blocking}`,
      `- Failed tests that no failed case shows, counted as blocking: ${loose.join('; ') || 'none'}`,
      '- Evidence: [each test with its result](evidence/p36/results.json)',
    ].join('\n'),
    [
      '- "Passed": every test named for the case ran and passed. If one was missing or skipped, the case says "Not run".',
      '- "Blocked": nobody can perform it until ICF Nigeria decides or supplies something.',
      '- "Needs a person": it is ready, and only a person can judge it. No test stands in for them.',
    ].join('\n'),
    ...(requirements.length
      ? [
          '## Every requirement',
          'What the developer’s run shows for each requirement. Acceptance is in [traceability.csv](traceability.csv), and is "Not run" for all of them.',
          table(
            ['Requirement', 'What it is', 'Release', 'Developer run', 'Cases'],
            requirements.map(({ id, title, phase }) => {
              const shown = shownFor(id, judged);
              return [id, title, phase, shown.result, shown.cases];
            }),
          ),
        ]
      : []),
    '## Cases',
    table(
      [
        'Test ID',
        'Requirements',
        'Case',
        'Expected',
        'Observed by the developer',
        'Developer run',
        'Open defect',
        'Who must act',
        'Accepted by',
        'Owner acceptance',
      ],
      judged.map(({ one, result }) => [
        one.id,
        one.requirements.join(', '),
        `**${one.area}.** ${one.title}`,
        one.expected,
        {
          Passed: one.observed ?? '',
          Failed: 'It did not behave as expected. See Failures',
          Blocked: one.blocked ?? '',
          'Needs a person': one.person ?? '',
          'Not run': 'Not observed',
        }[result],
        result,
        severityOf(one, result, found),
        one.acts ?? (result === 'Passed' ? '' : 'Developer'),
        one.owner,
        'Not run',
      ]),
    ),
    'The proposed owners are not confirmed yet (D16).',
    '## Steps and evidence',
    ...judged
      .filter(({ one }) => one.tests.length > 0)
      .map(({ one }) =>
        [
          `### ${one.id} ${one.title}`,
          '',
          ...one.steps.map((step, at) => `${at + 1}. ${step}`),
          '',
          `Invented records: ${[...new Set(one.tests.flatMap(([file]) => fixturesOf(file)))].sort().join(', ') || 'none of their own'}`,
          ...(one.pictures?.length
            ? [
                '',
                `Pictures: ${one.pictures.map((name) => `[${name}](evidence/p36/${name}.webp)`).join(', ')}`,
              ]
            : []),
          '',
          table(
            ['Test', 'File', 'Result'],
            one.tests.map((test) => {
              const each = resultsOf(results, test);
              const failed = each.filter((result) => result.status === 'failed').length;
              const passed = each.filter((result) => result.status === 'passed').length;
              const word = failed
                ? 'Failed'
                : each.length && passed === each.length
                  ? 'Passed'
                  : 'Not run';
              return [
                test[1],
                `\`${test[0]}\``,
                each.length > 1 ? `${word} (${passed} of ${each.length})` : word,
              ];
            }),
          ),
        ].join('\n'),
      ),
    ...(checks.length
      ? [
          '## Wrong role, wrong owner',
          'Every protected area as four kinds of person. Each cell names a test and its result in this run.',
          table(
            ['Area', 'Visitor', 'Wrong role', 'Wrong owner', 'Right person'],
            checks.map((check) => [
              check.area,
              ...(['visitor', 'role', 'owner', 'right'] as const).map((kind) => {
                const tests = check[kind];
                if (typeof tests === 'string') return tests;
                return `${judgeTests(tests, results)}: ${tests.map(([, title]) => title).join('; ')}`;
              }),
            ]),
          ),
        ]
      : []),
    '## Invented records',
    'No record here belongs to a real person. Tests make their own copies with a random part in the name, so that they never share one.',
    table(
      ['ID', 'What it is', 'Made by'],
      fixtures.map((one) => [one.id, one.what, `\`${one.source}\``]),
    ),
    '## Defects',
    found.length
      ? table(
          ['ID', 'Case', 'Severity', 'Owner', 'Found', 'Problem', 'State'],
          found.map((defect) => [
            defect.id,
            defect.case,
            defect.severity,
            defect.owner,
            defect.found,
            defect.problem,
            defect.fix === null ? '**Open**' : `Fixed. ${defect.fix}`,
          ]),
        )
      : 'None.',
    'The severities are explained in [uat.md](uat.md).',
    '## Tests that did not run',
    'Every test that the run skipped, with the reason that the test gives.',
    special(
      (test) => test.status === 'skipped',
      'Reason',
      (test) => test.why ?? 'None given',
    ),
    '## Tests that were tried more than once',
    'A test that passed only when it was tried again counts as failed.',
    special(
      (test) => (test.tries ?? 1) > 1,
      'Tries',
      (test) => String(test.tries),
    ),
    '## Runs',
    'Every whole run since P36, also those that failed.',
    table(
      ['Run', 'Commit', 'Fingerprint', 'Passed', 'Failed', 'Skipped'],
      results.runs.map((run) => [
        run.ranAt,
        run.commit,
        run.fingerprint,
        ...[run.passed, run.failed, run.skipped].map(String),
      ]),
    ),
    '## Failures',
    'Every failure of any run of this suite since P24, also after it was corrected.',
    results.failures.length
      ? table(
          ['Run', 'Test', 'What it said'],
          results.failures.map((failure) => [failure.ranAt, failure.test, failure.message]),
        )
      : 'None.',
  ];
  return `${parts.join('\n\n')}\n`;
}
