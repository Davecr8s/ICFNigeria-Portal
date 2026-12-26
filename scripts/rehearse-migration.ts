/**
 * Rehearses the migration with the invented files in tests/fixtures/migration, on this computer only: back up, import,
 * import again, add a later file, restore, and compare. It makes its own databases, uses no other, and drops
 * only those. Needs the PostgreSQL programs pg_dump and pg_restore: set PG_BIN if they are not on the PATH.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Database } from '../src/platform/database/client';
import { createImporter, naira, type Step } from './importer';
import { createReport, throwawayDatabases } from './throwaway';

const { admin, nameOf, ownerAt, appAt, create, postgres, pictureOf, dropAll } =
  throwawayDatabases();

// The portal reads its settings once, so they are set before any of it is loaded.
process.env.DATABASE_URL = appAt(nameOf('main'));
process.env.DATABASE_MIGRATION_URL = ownerAt(nameOf('main'));
Object.assign(process.env, { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' });

const folder = mkdtempSync(path.join(tmpdir(), 'icf-rehearsal-'));
const { lines, failures, say, expectSame } = createReport();

let stop: () => Promise<void> = async () => {};
try {
  await admin.connect();
  const main = await create('main');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(process.env.DATABASE_MIGRATION_URL!, process.env.DATABASE_URL!);

  const { membership, schema, storages, uploads, staff, addStaff, load } = await createImporter();
  const jobs = await import('../src/platform/jobs/client');
  type Actor = (typeof staff)['finance_director'];
  const open: Database[] = [];
  const connectTo = (name: string) => {
    const db = drizzle(new Pool({ connectionString: appAt(name), max: 5 }), { schema });
    open.push(db);
    return db;
  };
  stop = async () => {
    await jobs.stopSender();
    for (const db of open) await db.$client.end();
  };

  const db = connectTo(main);
  await addStaff(db);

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
  const undone = await create('undone');
  const started = Date.now();
  postgres('pg_restore', undone, ['--exit-on-error', '--no-comments', backup]);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  expectSame(
    'the backup restores to exactly what was there before',
    await pictureOf(undone),
    start,
  );
  const recovered = await create('recovered');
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
  await dropAll();
  rmSync(folder, { recursive: true, force: true });
}
if (process.argv[2]) writeFileSync(process.argv[2], `${lines.join('\n')}\n`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
process.exit(0);
