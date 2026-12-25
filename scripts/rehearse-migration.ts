/**
 * Rehearses the migration with the invented files in tests/fixtures/migration, on this computer only: back up, import,
 * import again, add a later file, restore, and compare. It makes its own databases, uses no other, and drops
 * only those. Needs the PostgreSQL programs pg_dump and pg_restore: set PG_BIN if they are not on the PATH.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client, escapeIdentifier, Pool } from 'pg';
import type { Database } from '../src/platform/database/client';
import { loadEnvFile, required } from './load-env';

loadEnvFile('.env.admin.local');
loadEnvFile('.env.test.local');
const isLocal = (url: string) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
const adminUrl = required('POSTGRES_ADMIN_URL');
const ownerUrl = required('DATABASE_MIGRATION_URL');
const appUrl = required('DATABASE_URL');
if (process.env.APP_ENV !== 'test' || ![adminUrl, ownerUrl, appUrl].every(isLocal))
  throw new Error('The rehearsal runs only with test settings and databases on this computer');

const run = randomBytes(4).toString('hex');
const nameOf = (part: string) => `icf_rehearsal_${run}_${part}`;
const at = (url: string, name: string) => {
  const target = new URL(url);
  target.pathname = `/${name}`;
  return target.href;
};
const program = (name: string) => {
  const usual = 'C:/Program Files/PostgreSQL/17/bin';
  const folder = process.env.PG_BIN ?? (existsSync(usual) ? usual : '');
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  return folder ? path.join(folder, file) : file;
};
/** The password goes through the environment, never through the command line. */
function postgres(name: string, database: string, args: string[]) {
  const url = new URL(ownerUrl);
  execFileSync(
    program(name),
    ['-h', url.hostname, '-p', url.port || '5432', '-U', url.username, '-d', database, ...args],
    {
      env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) },
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
}

// The portal reads its settings once, so they are set before any of it is loaded.
process.env.DATABASE_URL = at(appUrl, nameOf('main'));
process.env.DATABASE_MIGRATION_URL = at(ownerUrl, nameOf('main'));
Object.assign(process.env, { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' });

const created: string[] = [];
const admin = new Client({ connectionString: adminUrl });
async function createDatabase(part: string) {
  const name = nameOf(part);
  await admin.query(`create database ${escapeIdentifier(name)} owner icf_owner`);
  created.push(name);
  await admin.query(`revoke all on database ${escapeIdentifier(name)} from public`);
  await admin.query(`grant connect on database ${escapeIdentifier(name)} to icf_app`);
  return name;
}

const folder = mkdtempSync(path.join(tmpdir(), 'icf-rehearsal-'));
const lines: string[] = [];
const say = (text = '') => {
  lines.push(text);
  console.log(text);
};
const failures: string[] = [];
function expectSame(what: string, found: unknown, wanted: unknown) {
  const plain = (value: unknown) =>
    JSON.stringify(value, (_, one) => (typeof one === 'bigint' ? String(one) : one));
  const same = plain(found) === plain(wanted);
  if (!same) failures.push(`${what}: found ${plain(found)}, expected ${plain(wanted)}`);
  say(`- ${same ? 'Passed' : '**FAILED**'}: ${what}`);
}

/** A fingerprint of every row of every table, and of the rules that protect them. */
async function pictureOf(name: string) {
  const client = new Client({ connectionString: at(ownerUrl, name) });
  await client.connect();
  try {
    const { rows: tables } = await client.query<{ name: string }>(
      `select format('%I.%I', schemaname, tablename) as name from pg_tables
       where schemaname in ('public', 'drizzle', 'pgboss') order by 1`,
    );
    const hash = createHash('sha256');
    let count = 0;
    for (const table of tables) {
      const { rows } = await client.query<{ n: string; md5: string }>(
        `select count(*)::text as n, md5(coalesce(string_agg(t::text, E'\\n' order by t::text collate "C"), '')) as md5 from ${table.name} t`,
      );
      count += Number(rows[0]!.n);
      hash.update(`${table.name} ${rows[0]!.n} ${rows[0]!.md5}\n`);
    }
    const { rows: rules } = await client.query(`
      select pg_get_triggerdef(oid) as rule from pg_trigger where not tgisinternal
      union all select conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where conrelid <> 0
      union all select format('%s %s %s', table_schema || '.' || table_name, grantee, privilege_type)
        from information_schema.role_table_grants where grantee = 'icf_app'
      order by 1`);
    // A restore writes the same rule with fewer brackets: ((a OR b) OR c) comes back as (a OR b OR c).
    hash.update(JSON.stringify(rules.map((one) => String(one.rule).replace(/[()\s]/g, ''))));
    return { tables: tables.length, rows: count, rules: rules.length, sha: hash.digest('hex') };
  } finally {
    await client.end();
  }
}

let stop: () => Promise<void> = async () => {};
try {
  await admin.connect();
  const main = await createDatabase('main');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(process.env.DATABASE_MIGRATION_URL!, process.env.DATABASE_URL!);

  const [membership, schema, storages, uploads, checks, scanners, jobs] = await Promise.all([
    import('../src/modules/membership'),
    import('../src/platform/database/schema'),
    import('../src/platform/storage/storage'),
    import('../src/platform/files/upload'),
    import('../src/platform/files/check'),
    import('../src/platform/files/scanner'),
    import('../src/platform/jobs/client'),
  ]);
  type Actor = Parameters<typeof membership.startImport>[1];
  type Source = keyof typeof membership.importSourceNames;
  const open: Database[] = [];
  const connectTo = (name: string) => {
    const db = drizzle(new Pool({ connectionString: at(appUrl, name), max: 5 }), { schema });
    open.push(db);
    return db;
  };
  stop = async () => {
    await jobs.stopSender();
    for (const db of open) await db.$client.end();
  };

  /** Four invented people, one for each part in the approvals. */
  const roles = [
    'membership_support',
    'membership_director',
    'finance_support',
    'finance_director',
  ] as const;
  const staff = Object.fromEntries(
    roles.map((role) => [
      role,
      {
        userId: randomUUID(),
        sessionId: 'rehearsal',
        roles: [role],
        mfaEnabled: true,
        mfaVerified: true,
        confirmedAt: new Date(),
        delegated: [],
      } satisfies Actor,
    ]),
  ) as unknown as Record<(typeof roles)[number], Actor>;
  const db = connectTo(main);
  for (const role of roles) {
    const id = staff[role].userId;
    await db
      .insert(schema.user)
      .values({ id, name: `Invented ${role}`, email: `${id}@example.test`, emailVerified: true });
    await db.insert(schema.roleAssignment).values({ userId: id, role, grantReason: 'rehearsal' });
  }

  type Step = {
    file: string;
    source: Source;
    fileDate: string;
    extra?: Record<string, string>;
    /** Who a possible duplicate is, by the Chapter ID a person confirmed. */
    same?: string;
  };
  const naira = (rows: number, amount: string) => ({
    stated_rows_NGN: String(rows),
    stated_amount_NGN: amount,
  });
  const steps: Step[] = [
    { file: 'master-list', source: 'master_list', fileDate: '2026-11-30' },
    { file: 'old-forms', source: 'historic_form', fileDate: '2026-11-30', same: 'MIG-004' },
    {
      file: 'earlier-payments',
      source: 'payment_history',
      fileDate: '2026-11-30',
      extra: {
        ...naira(10, '55,000.50'),
        stated_rows_USD: '1',
        stated_amount_USD: '100.00',
      },
      same: 'MIG-005',
    },
    {
      file: 'opening-balances',
      source: 'opening_balance',
      fileDate: '2026-11-30',
      extra: { ...naira(3, '2,500.00'), positiveMeans: 'owes', fileCurrency: 'NGN' },
    },
  ];
  /** The final update: the same source again, with what changed since. */
  const later: Step = {
    file: 'later-payments',
    source: 'payment_history',
    fileDate: '2026-12-20',
    extra: naira(5, '41,500.00'),
  };

  const money = (sums: readonly { currency: string; rows: number; amountMinor: bigint }[]) =>
    sums
      .map((one) => `${one.currency} ${(Number(one.amountMinor) / 100).toFixed(2)} (${one.rows})`)
      .join(', ') || 'none';

  async function load(target: Database, files: string, step: Step, text?: string) {
    const people = ['master_list', 'global_report', 'historic_form'].includes(step.source);
    const [adds, approves] = people
      ? [staff.membership_support, staff.membership_director]
      : [staff.finance_support, staff.finance_director];
    const storage = storages.createStorage({ STORAGE_MODE: 'local' }, files);
    const bytes = text
      ? new TextEncoder().encode(text)
      : new Uint8Array(readFileSync(`tests/fixtures/migration/${step.file}.csv`));
    const kind = people ? 'import_source' : 'history_source';
    const name = `${step.file}.csv`;
    const file = await uploads.receiveUpload(target, adds, { kind, name, bytes }, storage);
    if (!file.ok) throw new Error(file.problem);
    const scanner = scanners.createScanner({ SCAN_MODE: 'local' });
    await checks.createFileCheck(target, storage, scanner)(file);
    const reference = await membership.startImport(target, adds, {
      file: file.fileId,
      source: step.source,
      versionLabel: step.file,
      fileDate: step.fileDate,
    });
    const see = async (list: 'duplicate' | '' = '', actor = adds) =>
      (await membership.getImport(target, actor, { reference, list, page: 1 }, storage))!;
    const form = async (more: object) => ({
      reference,
      version: (await see()).version,
      reason: 'Rehearsal with invented files',
      ...more,
    });
    const { matching, id } = await see();
    const columns = Object.fromEntries(
      matching!.fields.map((field) => [`column_${field.name}`, field.chosen]),
    );
    await membership.matchColumns(
      target,
      adds,
      await form({ ...columns, dateFormat: 'dmy', ...step.extra }),
      storage,
    );
    await membership.createImportRun(target, storage)({ importId: id });
    if (step.same)
      for (const row of (await see('duplicate')).rows) {
        const who = row.candidates.find((one) => one.person.chapterId === step.same)!;
        await membership.decideRow(
          target,
          staff.membership_director,
          await form({ row: row.id, choice: `same_person:${who.memberId}` }),
        );
      }
    const before = await see();
    if (before.money && !before.money.agrees)
      await membership.explainDifference(target, adds, await form({}));
    if (!before.isInterim) await membership.approveImport(target, approves, await form({}));
    return see('', approves);
  }
  type Loaded = Awaited<ReturnType<typeof load>>;
  const describe = (item: Loaded) => {
    const count = (name: string) =>
      item.totals!.results.find((one) => one.name === name)?.count ?? 0;
    const went = item
      .totals!.outcomes?.filter((one) => one.count)
      .map((one) => `${one.name.replaceAll('_', ' ')} ${one.count}`)
      .join(', ');
    return `| ${item.versionLabel} | ${item.report!.rows} | ${count('ready')} | ${count('no_change')} | ${count('duplicate')} | ${count('conflict')} | ${count('held')} | ${count('rejected')} | ${went ?? 'compared only'} |`;
  };
  const migrate = async (target: Database, files: string) => {
    const done: Loaded[] = [];
    for (const step of [...steps, later]) done.push(await load(target, files, step));
    return done;
  };
  const results = (items: Loaded[]) =>
    items.map((item) => [
      item.versionLabel,
      item.fileSha256,
      item.report!.resultSha256,
      item.totals!.outcomes,
      item.money?.after?.map((one) => [one.period, one.currency, one.rows, one.amountMinor]),
    ]);

  say('# Migration rehearsal');
  say();
  say(
    'Invented files only, on one computer, with throwaway databases. This is not the dry run on staging.',
  );
  say();
  say('## 1. Backup before anything is imported');
  say();
  const files = path.join(folder, 'files');
  const start = await pictureOf(main);
  const backup = path.join(folder, 'before.dump');
  postgres('pg_dump', main, ['-Fc', '-f', backup]);
  say(`Database: ${start.tables} tables, ${start.rows} rows, ${start.rules} rules.`);
  say();

  say('## 2. Import, then the final update');
  say();
  say(
    '| File | Rows | Ready | No change | Duplicate | Conflict | Held | Rejected | What happened |',
  );
  say('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  const first = await migrate(db, files);
  for (const item of first) say(describe(item));
  say();
  say('| File | Stated by the source | Read | Before | Added | After | Stays out |');
  say('| --- | --- | --- | --- | --- | --- | --- |');
  for (const item of first)
    if (item.money)
      say(
        `| ${item.versionLabel} | ${money(item.money.stated)} | ${money(item.money.read)} | ${money(item.money.before)} | ${money(item.money.added ?? [])} | ${money(item.money.after ?? [])} | ${money(item.money.waiting)} |`,
      );
  say();
  say(
    'Amounts are followed by the number of rows. Before, Added and After have one amount for each year and currency.',
  );
  say();
  const payments = first.at(-1)!.money!.after!;
  expectSame(
    'the payments held at the end equal the total worked out by hand',
    payments.map((one) => [one.period, one.currency, one.rows, one.amountMinor]),
    [
      ['2024', 'NGN', 1, 1000000n],
      ['2025', 'NGN', 4, 3000050n],
      ['2025', 'USD', 1, 10000n],
      ['2026', 'NGN', 1, 800000n],
    ],
  );
  const live = await Promise.all(
    [schema.payment, schema.receipt, schema.invoice, schema.membershipTerm].map((table) =>
      db.$count(table),
    ),
  );
  expectSame('no live payment, receipt, invoice or membership was made', live, [0, 0, 0, 0]);
  say();

  say('## 3. The same rows again');
  say();
  const lists = [schema.member, schema.earlierPayment, schema.openingBalance];
  const counts = () => Promise.all(lists.map((table) => db.$count(table)));
  const held = await counts();
  const refusal = await load(db, files, later).then(
    () => 'accepted',
    (error: { code?: string }) => error.code,
  );
  expectSame('the same file is refused', refusal, 'same_file');
  const rows = readFileSync('tests/fixtures/migration/later-payments.csv', 'utf8')
    .trim()
    .split('\n');
  const mixed = [rows[0], ...rows.slice(1).reverse()].join('\n');
  const again = await load(db, files, { ...later, file: 'later-payments-again' }, mixed);
  expectSame(
    'the same rows in another file add nothing',
    [await counts(), again.totals!.results.find((one) => one.name === 'ready')!.count],
    [held, 0],
  );
  say();

  say('## 4. The January register: compared, approved by two directors, added once');
  say();
  const on = { fileDate: '2026-12-20' };
  for (const step of [
    { file: 'register-renewals', source: 'interim_renewals', extra: naira(4, '40,000.00') },
    { file: 'register-payments', source: 'interim_payments', extra: naira(4, '22,000.00') },
    { file: 'register-unmatched', source: 'interim_unmatched', extra: naira(2, '7,500.00') },
  ] as const)
    await load(db, files, { ...step, ...on });
  const register = await membership.getRegister(db, staff.finance_support);
  expectSame(
    'its totals equal those worked out by hand: due, counted, outstanding, not counted, open, receipts',
    [
      register.total.due,
      register.total.counted,
      register.total.outstanding,
      register.total.notCounted,
      register.total.open,
      register.receipts,
      register.differences.length,
    ],
    [4000000n, 1600000n, 2400000n, 600000n, 150000n, 2, 0],
  );
  const why = 'Rehearsal with invented files';
  await membership.requestRegister(db, staff.finance_support, { year: '2027', reason: why });
  const [request] = await db.select().from(schema.registerRequest);
  const interim = () =>
    Promise.all(
      [schema.interimRenewal, schema.interimPayment, schema.interimUnmatched].map((table) =>
        db.$count(table),
      ),
    );
  const approve = (actor: Actor) =>
    membership.decideRegister(db, actor, {
      request: request!.id,
      decision: 'approved',
      reason: why,
    });
  expectSame(
    'one approval adds nothing',
    [await approve(staff.membership_director), await interim()],
    ['waiting', [0, 0, 0]],
  );
  expectSame(
    'the second approval adds the renewals of known people, their counted payments and the open transfer',
    [await approve(staff.finance_director), await interim()],
    ['added', [3, 2, 1]],
  );
  expectSame(
    'the same register is refused a second time',
    await membership.requestRegister(db, staff.finance_support, { year: '2027', reason: why }).then(
      () => 'accepted',
      (error: { code?: string }) => error.code,
    ),
    'already_added',
  );
  say();

  say('## 5. Rollback and recovery');
  say();
  const end = await pictureOf(main);
  const after = path.join(folder, 'after.dump');
  postgres('pg_dump', main, ['-Fc', '-f', after]);
  const undone = await createDatabase('undone');
  const started = Date.now();
  postgres('pg_restore', undone, ['--exit-on-error', '--no-comments', backup]);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  expectSame(
    'the backup restores to exactly what was there before',
    await pictureOf(undone),
    start,
  );
  const recovered = await createDatabase('recovered');
  postgres('pg_restore', recovered, ['--exit-on-error', '--no-comments', after]);
  expectSame('a backup taken afterwards restores in full', await pictureOf(recovered), end);
  const copy = path.join(folder, 'copy');
  cpSync(files, copy, { recursive: true });
  const kept = storages.createStorage({ STORAGE_MODE: 'local' }, copy);
  const stored = await connectTo(recovered).select().from(schema.storedFile);
  const intact = await Promise.all(
    stored
      .filter((file) => !file.removedAt)
      .map(async (file) => {
        const bytes = await kept.get(file.storageKey);
        return bytes !== null && uploads.sha256(bytes) === file.releasedSha256;
      }),
  );
  expectSame('every source file is in the copy and unchanged', intact.every(Boolean), true);
  const second = await migrate(connectTo(undone), path.join(folder, 'files-again'));
  expectSame(
    'the whole import, run again after the rollback, gives identical results and fingerprints',
    results(second),
    results(first),
  );
  say();
  say(
    `The restore took ${seconds} seconds. That says nothing about a real server or real amounts of data.`,
  );
  say();
  say(failures.length ? `**${failures.length} checks failed.**` : 'Every check passed.');
} finally {
  await stop().catch(() => undefined);
  for (const name of created)
    await admin.query(`drop database if exists ${escapeIdentifier(name)} with (force)`);
  await admin.end();
  rmSync(folder, { recursive: true, force: true });
}
if (process.argv[2]) writeFileSync(process.argv[2], `${lines.join('\n')}\n`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
process.exit(0);
