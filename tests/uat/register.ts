import { cases, defects, type Case, type Defect } from './cases';

/** One test as the test programs reported it. The key is its file and its title. */
export type TestResult = { status: 'passed' | 'failed' | 'skipped'; ms: number };
export type Failure = { ranAt: string; test: string; message: string };
export type Results = {
  ranAt: string;
  /** The last commit, whether files differed from it, and a fingerprint of the files that ran. */
  build: { commit: string; changed: boolean; fingerprint: string };
  tests: Record<string, TestResult>;
  /** Every failure of this run and of earlier ones. Nothing is ever taken out. */
  failures: Failure[];
};
export type Result = 'Passed' | 'Failed' | 'Blocked' | 'Not run';

export const keyOf = (file: string, title: string) => `${file} > ${title}`;
const pattern = (title: string) =>
  new RegExp(
    `^${title
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+')}$`,
    's',
  );
/** The results of one named test. A name with a star can stand for several, and none may be missing. */
export function resultsOf(results: Results, [file, title]: Case['tests'][number]) {
  const wanted = pattern(keyOf(file, title));
  return Object.entries(results.tests)
    .filter(([key]) => wanted.test(key))
    .map(([, result]) => result);
}

/** Passed needs every named test to have run and passed. A test that is missing or was skipped did not run. */
export function judge(one: Case, results: Results): Result {
  if (one.blocked) return 'Blocked';
  const found = one.tests.map((test) => resultsOf(results, test));
  if (found.flat().some((test) => test.status === 'failed')) return 'Failed';
  const all = found.length > 0 && found.every((tests) => tests.length > 0);
  return all && found.flat().every((test) => test.status === 'passed') ? 'Passed' : 'Not run';
}

/** A failed case that nobody has rated yet counts as blocking. */
export function severityOf(one: Case, result: Result, list: Defect[]) {
  const open = list.filter((defect) => defect.case === one.id && defect.fix === null);
  if (result === 'Failed' && open.length === 0) return 'Blocking until rated';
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

export function summary(results: Results, list = cases, found = defects) {
  const judged = list.map((one) => ({ one, result: judge(one, results) }));
  const count = (result: Result) => judged.filter((each) => each.result === result).length;
  return {
    judged,
    count,
    blocking: judged.filter(({ one, result }) =>
      severityOf(one, result, found).startsWith('Blocking'),
    ).length,
  };
}

/** The whole of docs/uat-register.md, worked out from the results and from nothing else. */
export function writeRegister(results: Results, list = cases, found = defects) {
  const { judged, count, blocking } = summary(results, list, found);
  const { commit, changed, fingerprint } = results.build;
  const parts = [
    '# UAT register, Release 1A',
    'Made by `npm run uat`. Do not edit it by hand: change `tests/uat/cases.ts` and run the command again.',
    [
      '**This is a rehearsal by the developer, with invented data and a practice payment provider, on one computer.** It is not',
      'acceptance. No ICF owner has performed a case, so every row says "Not run" under Owner acceptance, and the pilot is not',
      'approved. How owners accept a case is in [uat.md](uat.md).',
    ].join('\n'),
    table(
      ['Developer run', 'Cases'],
      (['Passed', 'Failed', 'Blocked', 'Not run'] as const).map((result) => [
        result,
        String(count(result)),
      ]),
    ),
    [
      `- Run on: ${results.ranAt}`,
      `- Build: commit \`${commit}\`${changed ? ' with changes that were not committed yet' : ''}, source fingerprint \`${fingerprint}\``,
      `- Cases with an open blocking defect: ${blocking}`,
      '- Evidence: [each test with its result](evidence/p24/results.json)',
    ].join('\n'),
    '"Passed" means that every test named for the case ran and passed. If one was missing or skipped, the case says "Not run".',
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
          'Not run': 'Not observed',
        }[result],
        result,
        severityOf(one, result, found),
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
    '## Defects',
    found.length
      ? table(
          ['ID', 'Case', 'Severity', 'Found', 'Problem', 'State'],
          found.map((defect) => [
            defect.id,
            defect.case,
            defect.severity,
            defect.found,
            defect.problem,
            defect.fix === null ? '**Open**' : `Fixed. ${defect.fix}`,
          ]),
        )
      : 'None.',
    'The severities are explained in [uat.md](uat.md).',
    '## Failures',
    'Every failure of any run of this suite, also after it was corrected.',
    results.failures.length
      ? table(
          ['Run', 'Test', 'What it said'],
          results.failures.map((failure) => [failure.ranAt, failure.test, failure.message]),
        )
      : 'None.',
  ];
  return `${parts.join('\n\n')}\n`;
}
