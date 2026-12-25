/**
 * Runs the acceptance cases of tests/uat/cases.ts on a fresh local test database and writes what happened to
 * docs/evidence/p24/results.json and docs/uat-register.md. A failing test does not stop it: the failure is recorded.
 * It builds the portal first, because the browser tests use the production build.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import { format, resolveConfig } from 'prettier';
import { cases } from '../tests/uat/cases';
import { keyOf, summary, writeRegister, type Results } from '../tests/uat/register';
import { loadEnvFile, required } from './load-env';

loadEnvFile('.env.test.local');
if (
  process.env.APP_ENV !== 'test' ||
  !['localhost', '127.0.0.1', '[::1]'].includes(new URL(required('DATABASE_URL')).hostname)
)
  throw new Error('The acceptance run uses only test settings and a database on this computer');

const kept = 'docs/evidence/p24/results.json';
const register = 'docs/uat-register.md';
const files = [...new Set(cases.flatMap((one) => one.tests.map(([file]) => file)))].sort();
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
const report = (name: string) => path.join(folder, `${name}.json`);
function run(name: string, args: string[], env: Record<string, string> = {}) {
  console.log(`\n${name}`);
  return spawnSync(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  }).status;
}
const read = (name: string) =>
  existsSync(report(name)) ? JSON.parse(readFileSync(report(name), 'utf8')) : null;

const results: Results = {
  ranAt: new Date().toISOString(),
  build: {
    commit: git('rev-parse', '--short', 'HEAD'),
    changed: git('status', '--porcelain', '--', 'src', 'db', 'tests', 'scripts') !== '',
    fingerprint: fingerprint(),
  },
  tests: {},
  failures: existsSync(kept) ? (JSON.parse(readFileSync(kept, 'utf8')) as Results).failures : [],
};
function add(file: string, title: string, status: string, ms: number, message = '') {
  const key = keyOf(file, title);
  const result = status === 'passed' || status === 'failed' ? status : 'skipped';
  results.tests[key] = { status: result, ms: Math.round(ms) };
  const [first = ''] = stripVTControlCharacters(message).split('\n');
  if (result === 'failed')
    results.failures.push({ ranAt: results.ranAt, test: key, message: first.slice(0, 200) });
}

try {
  if (run('Building the portal', ['node_modules/next/dist/bin/next', 'build']) !== 0)
    throw new Error('The build failed, so nothing was run or recorded');
  if (run('Building the worker', ['scripts/build-server.mjs']) !== 0)
    throw new Error('The worker build failed, so nothing was run or recorded');

  // One after the other: both kinds rebuild the same test database.
  run('Database tests', [
    'scripts/test.mjs',
    '--project',
    'integration',
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${report('data')}`,
    ...files.filter((file) => file.startsWith('tests/integration/')),
  ]);
  type Checked = {
    title: string;
    status: string;
    duration?: number;
    failureMessages?: string[];
  };
  for (const file of (read('data')?.testResults ?? []) as {
    name: string;
    assertionResults: Checked[];
  }[])
    for (const test of file.assertionResults)
      add(
        path.relative(process.cwd(), file.name).replaceAll('\\', '/'),
        test.title,
        test.status,
        test.duration ?? 0,
        test.failureMessages?.[0],
      );

  run(
    'Browser tests',
    [
      'node_modules/@playwright/test/cli.js',
      'test',
      '--project=desktop',
      '--workers=3',
      '--reporter=list,json',
      ...files.filter((file) => file.startsWith('tests/e2e/')).map((file) => path.basename(file)),
    ],
    { PLAYWRIGHT_JSON_OUTPUT_FILE: report('browser') },
  );
  type Suite = {
    file: string;
    suites?: Suite[];
    specs?: {
      title: string;
      tests: {
        status: string;
        results: { duration: number; status: string; error?: { message?: string } }[];
      }[];
    }[];
  };
  const visit = (suite: Suite) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        // One that passed only when it was tried again is not a pass.
        const status = { expected: 'passed', skipped: 'skipped' }[test.status] ?? 'failed';
        add(
          `tests/e2e/${suite.file}`,
          spec.title,
          last ? status : 'skipped',
          last?.duration ?? 0,
          last?.error?.message,
        );
      }
    suite.suites?.forEach(visit);
  };
  (read('browser')?.suites as Suite[] | undefined)?.forEach(visit);
} finally {
  rmSync(folder, { recursive: true, force: true });
}

if (fingerprint() !== results.build.fingerprint)
  throw new Error('A source file changed during the run, so nothing was recorded. Run it again');
results.tests = Object.fromEntries(
  Object.entries(results.tests).sort(([one], [other]) => (one < other ? -1 : 1)),
);
const style = await resolveConfig(register);
writeFileSync(kept, await format(JSON.stringify(results), { ...style, parser: 'json' }));
writeFileSync(register, await format(writeRegister(results), { ...style, parser: 'markdown' }));

const { judged, count, blocking } = summary(results);
for (const { one, result } of judged) console.log(`${one.id}  ${result.padEnd(8)}${one.title}`);
console.log(
  `\nPassed ${count('Passed')}, failed ${count('Failed')}, blocked ${count('Blocked')}, not run ${count('Not run')}. Owner acceptance: not run.`,
);
if (count('Failed') || count('Not run') || blocking) process.exitCode = 1;
