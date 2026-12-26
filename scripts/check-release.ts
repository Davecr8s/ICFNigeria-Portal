/**
 * Says whether a release may go out. It changes nothing and deploys nothing: a person does that afterwards, by hand.
 * It runs with the settings of the server that would change, and with the name and commit of the approval:
 *
 *   RELEASE_APPROVED_BY="…" RELEASE_COMMIT=<the whole commit number> npm run check:release -- 1A
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { Client } from 'pg';
import { getEnv, isPrivateConnection, parseOperations } from '../src/platform/config/env';
import { checklists, decide, readFacts, rehearsalOf } from '../tests/release/readiness';
import { kept, type Results } from '../tests/uat/register';
import { statusFile, type BackupStatus } from './backup-status';
import { required } from './load-env';
import { checkMigrations, type Reviewed } from './migration-risks';
import { reasonsAgainst } from './release-rules';

const read = (file: string) => readFileSync(file, 'utf8');
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const { APP_ENV } = getEnv();
const settings = parseOperations(process.env);
const release = process.argv[2];
if (APP_ENV !== 'staging' && APP_ENV !== 'production')
  throw new Error('Only staging and production have releases');
if (release !== '1A' && release !== '1B') throw new Error('Say which release: 1A or 1B');

async function hasRecords(): Promise<boolean> {
  const url = required('DATABASE_MIGRATION_URL');
  if (!isPrivateConnection(url))
    throw new Error('DATABASE_MIGRATION_URL must use sslmode=verify-full');
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ name: string | null }>(
      `select to_regclass('public.audit_event')::text as name`,
    );
    return rows[0]!.name !== null;
  } finally {
    await client.end();
  }
}

let backupHours: number | undefined;
try {
  const status = JSON.parse(read(statusFile(settings.BACKUP_DIR ?? '', APP_ENV))) as BackupStatus;
  if (status.goodAt && !status.problem)
    backupHours = (Date.now() - Date.parse(status.goodAt)) / 3_600_000;
} catch {
  // None. The rules decide whether that matters.
}
const { items, signOffs } = checklists[release];
const facts = readFacts(
  read('docs/gate-0.md'),
  read('docs/traceability.csv'),
  rehearsalOf(JSON.parse(read(kept)) as Results, release),
  release,
);
const migrations = Object.fromEntries(
  readdirSync('db/migrations')
    .filter((name) => name.endsWith('.sql'))
    .map((name) => [name, read(`db/migrations/${name}`)]),
);
const reasons = reasonsAgainst({
  environment: APP_ENV,
  commit: git('rev-parse', 'HEAD'),
  approvedCommit: process.env.RELEASE_COMMIT,
  approvedBy: process.env.RELEASE_APPROVED_BY,
  uncommitted: git('status', '--porcelain').split('\n').filter(Boolean).length,
  migrationProblems: checkMigrations(
    migrations,
    JSON.parse(read('db/reviewed-migrations.json')) as Reviewed,
  ).length,
  hasRecords: await hasRecords(),
  backupHours,
  readiness: decide(items, signOffs, facts),
});
for (const reason of reasons) console.error(`- ${reason}`);
console.log(
  reasons.length
    ? `NO. Release ${release} must not go to ${APP_ENV}.`
    : `Nothing speaks against release ${release} on ${APP_ENV}. A person deploys it, by hand.`,
);
if (reasons.length) process.exitCode = 1;
