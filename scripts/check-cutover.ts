/**
 * Says what speaks against a step of the move to the portal. It only reads: no program imports, invites, opens payment,
 * changes the domain or restores by itself. Run it with the settings of the server concerned.
 *
 *   npm run check:cutover -- first                     before the first move of real records
 *   npm run check:cutover -- remaining <part> [part]   when Release 1A is in use, for parts that were never moved
 *   npm run check:cutover -- invite | payments | address
 *   npm run check:cutover -- totals                    the counts and sums that both directors compare
 *   npm run check:cutover -- back <name of a backup>   whether going back to it would lose what people did
 */
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { getEnv, isPrivateConnection, parseOperations } from '../src/platform/config/env';
import { openFor, type Action } from '../tests/release/cutover';
import { checklists, decide, readFacts, rehearsalOf } from '../tests/release/readiness';
import { kept, type Results } from '../tests/uat/register';
import { statusFile, type BackupStatus } from './backup-status';
import { readImports, readTotals, readUse, writeTotals } from './cutover-facts';
import {
  hoursSince,
  isPart,
  parts,
  reasonsAgainstGoingBack,
  reasonsAgainstImport,
  reasonsAgainstInviting,
  timeOfBackup,
} from './cutover-rules';
import { loadEnvFile, required } from './load-env';

loadEnvFile('.env.local');
const usage =
  'Use: first | remaining <part> | invite | payments | address | totals | back <backup>';
const [step = '', ...rest] = process.argv.slice(2);
const read = (file: string) => readFileSync(file, 'utf8');
const env = getEnv();

/** The checklist, and the go or no-go of the release behind it. */
function open(action: Action) {
  const rehearsal = rehearsalOf(JSON.parse(read(kept)) as Results, '1A');
  const facts = readFacts(read('docs/gate-0.md'), read('docs/traceability.csv'), rehearsal);
  const { items, signOffs } = checklists['1A'];
  return [
    ...(decide(items, signOffs, facts) === 'Go' ? [] : ['Release 1A is a No-go']),
    ...openFor(action, facts),
  ];
}
function backupHours() {
  try {
    const folder = parseOperations(process.env).BACKUP_DIR ?? '';
    return hoursSince(JSON.parse(read(statusFile(folder, env.APP_ENV))) as BackupStatus);
  } catch {
    return undefined; // None. The rules decide whether that matters.
  }
}

async function reasons(client: Client): Promise<string[]> {
  if (step === 'back') {
    const since = timeOfBackup(rest[0] ?? '', env.APP_ENV);
    return reasonsAgainstGoingBack(since, await readUse(client, since ?? undefined));
  }
  if (step === 'address' || step === 'payments') return open(step);
  const settings = Object.fromEntries(
    Object.entries(env).filter(([name]) => name.endsWith('_MODE')),
  ) as Record<string, string>;
  const facts = {
    environment: env.APP_ENV,
    ...(await readImports(client)),
    use: await readUse(client),
    backupHours: backupHours(),
    settings,
    open: open(step === 'invite' ? 'invite' : 'import'),
  };
  if (step === 'invite') return reasonsAgainstInviting(facts);
  return reasonsAgainstImport(step as 'first' | 'remaining', rest.filter(isPart), facts);
}

const known = ['first', 'remaining', 'invite', 'payments', 'address', 'totals', 'back'];
if (!known.includes(step)) throw new Error(usage);
if (step === 'remaining' && !rest.every(isPart))
  throw new Error(`The parts are: ${Object.keys(parts).join(', ')}`);
const url = required('DATABASE_URL');
if (!isPrivateConnection(url)) throw new Error('DATABASE_URL must use sslmode=verify-full');
const client = new Client({ connectionString: url });
await client.connect();
try {
  await client.query('begin transaction isolation level repeatable read read only');
  if (step === 'totals')
    console.log(
      `# Totals to compare with the sources\n\nEnvironment: ${env.APP_ENV}. ${env.APP_ENV === 'production' ? '' : 'Invented data. '}This is not an approval.\n\n${writeTotals(await readTotals(client))}`,
    );
  else {
    const found = await reasons(client);
    for (const reason of found) console.error(`- ${reason}`);
    console.log(
      found.length
        ? `NO. "${step}" must not go on.`
        : `Nothing here speaks against "${step}". That is not a permission: a named person signs, and a person does it by hand.`,
    );
    if (found.length) process.exitCode = 1;
  }
} finally {
  await client.end();
}
