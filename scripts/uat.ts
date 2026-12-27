/**
 * Runs every test of the portal on databases that it makes for this run, and writes what happened to
 * docs/evidence/p36 and docs/uat-register.md. A failing test does not stop it: the failure is recorded.
 * It builds the portal first, because the browser tests use the production build. It drops only its own databases.
 *
 * npm run uat -- [folder of the previous build]
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { format, resolveConfig } from 'prettier';
import sharp from 'sharp';
import { readRequirements } from '../tests/release/readiness';
import {
  kept,
  keyOf,
  resultNames,
  summary,
  writeRegister,
  type Results,
  type TestResult,
} from '../tests/uat/register';
import { throwawayDatabases } from './throwaway';

const [previousBuild] = process.argv.slice(2);
const evidence = path.dirname(kept);
const earlier = 'docs/evidence/p24/results.json';
const register = 'docs/uat-register.md';
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
function fingerprint() {
  const hash = createHash('sha256');
  const parts = ['src', 'db', 'tests', 'scripts', 'package-lock.json'];
  for (const file of git('ls-files', '-co', '--exclude-standard', '--', ...parts)
    .split('\n')
    .sort())
    if (existsSync(file)) hash.update(`${file}\n`).update(readFileSync(file));
  return hash.digest('hex').slice(0, 16);
}

const folder = mkdtempSync(path.join(tmpdir(), 'icf-uat-'));
const inFolder = (name: string) => path.join(folder, name);
const inherited = { ...process.env };
/** Only the end of what a part wrote is shown, and only if it failed. The parts would mix their lines otherwise. */
function run(name: string, args: string[], env: Record<string, string> = {}) {
  const began = Date.now();
  console.log(`${name}: started`);
  return new Promise<{ code: number; written: string }>((resolve) => {
    let written = '';
    const child = spawn(process.execPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...inherited, ...env },
    });
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (part: Buffer) => (written += part.toString()));
    child.once('close', (status) => {
      const code = status ?? 1;
      const took = Math.round((Date.now() - began) / 1000);
      console.log(`${name}: ${code ? `FAILED (${code})` : 'done'} after ${took} s`);
      if (code) console.log(written.slice(-6_000));
      resolve({ code, written });
    });
  });
}
type Ran = Awaited<ReturnType<typeof run>>;
const read = (file: string) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

const results: Results = {
  ranAt: new Date().toISOString(),
  build: {
    commit: git('rev-parse', '--short', 'HEAD'),
    changed: git('status', '--porcelain', '--', 'src', 'db', 'tests', 'scripts') !== '',
    fingerprint: fingerprint(),
  },
  tests: {},
  runs: (read(kept) as Results | null)?.runs ?? [],
  failures: ((read(kept) ?? read(earlier)) as Results | null)?.failures ?? [],
};
const worst = ['failed', 'skipped', 'passed'] as const;
function add(
  file: string,
  title: string,
  status: string,
  ms = 0,
  { message = '', why, tries = 1 }: { message?: string; why?: string; tries?: number } = {},
) {
  const key = keyOf(file, title);
  const result = status === 'passed' || status === 'failed' ? status : 'skipped';
  const before = results.tests[key];
  const one: TestResult = {
    // Two tests with one name: a good result never hides a bad one.
    status: before ? worst.find((each) => [before.status, result].includes(each))! : result,
    ms: Math.round(ms) + (before?.ms ?? 0),
  };
  if (why ?? before?.why) one.why = why ?? before?.why;
  if (Math.max(tries, before?.tries ?? 1) > 1) one.tries = Math.max(tries, before?.tries ?? 1);
  results.tests[key] = one;
  if (result === 'failed') {
    const [first = ''] = stripVTControlCharacters(message).trim().split('\n');
    results.failures.push({ ranAt: results.ranAt, test: key, message: first.slice(0, 200) });
  }
}

const relative = (file: string) => path.relative(process.cwd(), file).replaceAll('\\', '/');
/** What Vitest reported. A file that could not be loaded has no tests, so it is a failure of its own. */
function addVitest(name: string, report: string, { code, written }: Ran) {
  const found = read(report);
  const stopped = () =>
    add(name, 'the tests start and finish', 'failed', 0, {
      message: written.match(/^.*[Ee]rror: .+$/m)?.[0] ?? 'They stopped without a report',
    });
  if (!found) return stopped();
  // A set-up that fails leaves a report without any test, and without a word about it.
  if (!found.testResults.length || (code && !found.numFailedTests && !found.numFailedTestSuites))
    stopped();
  for (const file of found.testResults as {
    name: string;
    status: string;
    message?: string;
    assertionResults: {
      title: string;
      status: string;
      duration?: number;
      failureMessages?: string[];
    }[];
  }[]) {
    if (file.status === 'failed' && !file.assertionResults.some((one) => one.status === 'failed'))
      add(relative(file.name), 'the file can be loaded', 'failed', 0, { message: file.message });
    for (const test of file.assertionResults)
      add(relative(file.name), test.title, test.status, test.duration ?? 0, {
        message: test.failureMessages?.[0],
        // Vitest does not report a reason. These are the only ones, and they run at the end.
        why:
          test.status === 'passed' || test.status === 'failed'
            ? undefined
            : 'It compares the papers that this run writes, so it runs right after them',
      });
  }
}
type Suite = {
  file: string;
  suites?: Suite[];
  specs?: {
    title: string;
    tests: {
      projectName: string;
      status: string;
      annotations: { type: string; description?: string }[];
      results: { duration: number; error?: { message?: string } }[];
    }[];
  }[];
};
function addPlaywright(report: string, { code, written }: Ran) {
  const found = read(report) as { suites?: Suite[]; errors?: { message?: string }[] } | null;
  if (!found?.suites?.length)
    add('tests/e2e', 'the tests start and finish', 'failed', 0, {
      message: written.match(/^.*[Ee]rror: .+$/m)?.[0] ?? `They stopped without a report (${code})`,
    });
  for (const error of found?.errors ?? []) add('tests/e2e', 'the run itself', 'failed', 0, error);
  const visit = (suite: Suite) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        // One that passed only when it was tried again is not a pass.
        const status = { expected: 'passed', skipped: 'skipped' }[test.status] ?? 'failed';
        const engine = test.projectName === 'desktop' ? '' : ` [${test.projectName}]`;
        add(
          `tests/e2e/${suite.file}${engine}`,
          spec.title,
          last ? status : 'skipped',
          last?.duration,
          {
            message: last?.error?.message,
            why: test.annotations.find((one) => one.type === 'skip')?.description,
            tries: test.results.length,
          },
        );
      }
    suite.suites?.forEach(visit);
  };
  found?.suites?.forEach(visit);
}
/** Each line of a rehearsal that says "Passed" or "FAILED" is one test. */
function addRehearsal(script: string, report: string, { code, written }: Ran) {
  const text = existsSync(report) ? readFileSync(report, 'utf8') : '';
  let failed = false;
  for (const [, word, what] of text.matchAll(/^- (Passed|\*\*FAILED\*\*): (.+)$/gm)) {
    failed ||= word !== 'Passed';
    add(script, what!, word === 'Passed' ? 'passed' : 'failed', 0, { message: what });
  }
  if (!text || (code && !failed))
    add(script, 'the rehearsal starts and finishes', 'failed', 0, {
      message: written.match(/Error: .+/)?.[0] ?? 'It stopped without a report',
    });
}

const databases = throwawayDatabases();
const settings: Record<string, Record<string, string>> = {};
const shards = [1, 2, 3];
const rehearsals = ['migration', 'recovery', 'operations', 'cutover', 'staging'] as const;
const rehearse = async (name: (typeof rehearsals)[number], more: string[] = []) => {
  const script = `scripts/rehearse-${name}.ts`;
  const report = inFolder(`${name}.md`);
  const done = await run(`Rehearsal: ${name}`, ['--import', 'tsx', script, report, ...more]);
  addRehearsal(script, report, done);
};
try {
  if ((await run('Building the portal', ['node_modules/next/dist/bin/next', 'build'])).code)
    throw new Error('The build failed, so nothing was run or recorded');
  if ((await run('Building the worker', ['scripts/build-server.mjs'])).code)
    throw new Error('The worker build failed, so nothing was run or recorded');

  await databases.admin.connect();
  const { migrateDatabase } = await import('./migrate-database');
  for (const part of [...shards.map((shard) => `data${shard}`), 'browser']) {
    const name = await databases.create(`${part}_test`);
    const [owner, app] = [databases.ownerAt(name), databases.appAt(name)];
    settings[part] = { DATABASE_URL: app, DATABASE_MIGRATION_URL: owner };
    // The portal looks at its database before it starts, so an empty one is not enough.
    await migrateDatabase(owner, app);
  }

  // Each of these has a database of its own, so they cannot disturb each other.
  const vitest = async (name: string, args: string[], env = {}) => {
    const report = inFolder(`${name}.json`);
    const done = await run(
      name,
      [
        'scripts/test.mjs',
        ...args,
        '--reporter=default',
        '--reporter=json',
        `--outputFile.json=${report}`,
      ],
      { ...env, UAT_RUN: '1' },
    );
    addVitest(name, report, done);
  };
  await Promise.all([
    vitest('Unit tests', ['--project', 'unit', '--maxWorkers=4']),
    ...shards.map((shard) =>
      vitest(
        `Database tests ${shard}`,
        ['--project', 'integration', `--shard=${shard}/${shards.length}`],
        settings[`data${shard}`],
      ),
    ),
    rehearse('migration'),
  ]);
  // The next ones measure times or wait for pages, so nothing runs beside them.
  await rehearse('recovery', previousBuild ? [previousBuild] : []);
  await rehearse('operations');
  await rehearse('cutover');
  await rehearse('staging');
  // WebKit goes last and alone. Beside the heaviest tests of Chromium it is too slow to be judged on this computer.
  for (const [name, engines] of [
    ['Browser tests', ['desktop', 'mobile']],
    ['Browser tests: WebKit', ['webkit']],
  ] as const) {
    const report = inFolder(`browser-${engines[0]}.json`);
    const browser = await run(
      name,
      [
        'node_modules/@playwright/test/cli.js',
        'test',
        '--workers=3',
        '--reporter=list,json',
        ...engines.map((engine) => `--project=${engine}`),
      ],
      {
        ...settings.browser,
        PLAYWRIGHT_JSON_OUTPUT_FILE: report,
        UAT_PICTURES: inFolder('pictures'),
      },
    );
    addPlaywright(report, browser);
  }

  if (fingerprint() !== results.build.fingerprint)
    throw new Error('A source file changed during the run, so nothing was recorded. Run it again');
  const count = (status: TestResult['status']) =>
    Object.values(results.tests).filter((test) => test.status === status).length;
  results.runs.push({
    ranAt: results.ranAt,
    commit: `${results.build.commit}${results.build.changed ? ' with changes' : ''}`,
    fingerprint: results.build.fingerprint,
    passed: count('passed'),
    failed: count('failed'),
    skipped: count('skipped'),
  });
  results.tests = Object.fromEntries(
    Object.entries(results.tests).sort(([one], [other]) => (one < other ? -1 : 1)),
  );
  mkdirSync(evidence, { recursive: true });
  const pretty = async (file: string, text: string, parser: string) =>
    writeFileSync(file, await format(text, { ...(await resolveConfig(file)), parser }));
  await pretty(kept, JSON.stringify(results), 'json');
  for (const name of rehearsals)
    if (existsSync(inFolder(`${name}.md`)))
      await pretty(
        path.join(evidence, `${name}.md`),
        readFileSync(inFolder(`${name}.md`), 'utf8'),
        'markdown',
      );
  if (existsSync(inFolder('pictures')))
    for (const name of readdirSync(inFolder('pictures')))
      await sharp(path.join(inFolder('pictures'), name))
        .webp({ quality: 80 })
        .toFile(path.join(evidence, name.replace('.png', '.webp')));
  const requirements = readRequirements(readFileSync('docs/traceability.csv', 'utf8'));
  await pretty(register, writeRegister(results, undefined, undefined, requirements), 'markdown');
  if ((await run('Go or no-go', ['--import', 'tsx', 'scripts/readiness.ts'])).code)
    process.exitCode = 1;
  const papers = [
    'scripts/test.mjs',
    '--project',
    'unit',
    'uat',
    'readiness',
    'cutover',
    'release-comparison',
  ];
  if ((await run('The papers agree with the results', papers)).code) process.exitCode = 1;
} finally {
  await databases.dropAll();
  rmSync(folder, { recursive: true, force: true });
}

const { judged, count, blocking } = summary(results);
for (const { one, result } of judged) console.log(`${one.id}  ${result.padEnd(16)}${one.title}`);
const failed = Object.values(results.tests).filter((test) => test.status === 'failed').length;
console.log(
  `\n${resultNames.map((name) => `${name}: ${count(name)}`).join(', ')}. Failed tests: ${failed}. Owner acceptance: not run.`,
);
if (failed || count('Not run') || blocking) process.exitCode = 1;
