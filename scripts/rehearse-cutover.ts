/**
 * Practises the day on which existing records move to the portal, in the order of docs/runbooks/cutover.md: the first
 * import, the final window, a stop and the way back, the second attempt, the first invitations, and a fault found too
 * late. Invented people and files only, on this computer. It makes its own databases and folder, and removes only
 * those. Nothing here is a permission, and no email leaves the computer. Run `npm run build` first.
 *
 *   npm run rehearse:cutover -- [report.md]
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Database } from '../src/platform/database/client';
import { checkDisk } from './checks';
import { createImporter, naira, type Step } from './importer';
import { createStage } from './stage';
import { createReport, throwawayDatabases } from './throwaway';

const { admin, nameOf, ownerAt, appAt, create, pictureOf, dropAll } = throwawayDatabases();
const { lines, failures, say, expectSame } = createReport();
const [reportFile] = process.argv.slice(2);
const root = process.cwd();
const port = '3216';
const backupKey = randomBytes(32).toString('hex');
mkdirSync('.data', { recursive: true });
const folder = path.resolve(mkdtempSync('.data/cutover-'));
const backups = path.join(folder, 'backups');
/** Where the files of the portal are below its own folder. */
const filesIn = (place: string) => path.join(place, '.data/test/storage');
const mailsIn = (place: string) => path.join(place, '.data/test/email');
mkdirSync(filesIn(folder), { recursive: true });

// The portal reads its settings once, so they are set before any of it is loaded.
Object.assign(process.env, {
  APP_URL: `http://localhost:${port}`,
  DATABASE_URL: appAt(nameOf('main')),
  DATABASE_MIGRATION_URL: ownerAt(nameOf('main')),
  BACKUP_DIR: backups,
  EMAIL_MODE: 'capture',
  STORAGE_MODE: 'local',
  SCAN_MODE: 'local',
  IMPORTS_MODE: 'open',
  HISTORY_MODE: 'open',
  // As on the day: closed until the totals are signed.
  INVITATIONS_MODE: 'closed',
  APPLICATIONS_MODE: 'closed',
  PAYMENTS_MODE: 'disabled',
  LOG_LEVEL: 'error',
});

/** Runs a command as a person would, and waits. The portal keeps running beside it. */
function run(args: string[], cwd: string, more: Record<string, string> = {}) {
  return new Promise<{ code: number | null; text: string }>((resolve) => {
    let text = '';
    const child = spawn(process.execPath, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...more },
    });
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (part: Buffer) => (text += part.toString()));
    child.once('close', (code) => {
      output += text;
      resolve({ code, text });
    });
  });
}
let output = '';
const at = (database: string) => ({
  DATABASE_URL: appAt(database),
  DATABASE_MIGRATION_URL: ownerAt(database),
});
const backup = (args: string[], cwd: string, more: Record<string, string>) =>
  run([path.join(root, 'dist/backup.mjs'), ...args], cwd, { BACKUP_KEY: backupKey, ...more });
const ask = (database: string, ...args: string[]) =>
  run(['--import', 'tsx', 'scripts/check-cutover.ts', ...args], root, at(database));
const seconds = (since: number) => ((Date.now() - since) / 1000).toFixed(1);

const open: Database[] = [];
let stop: () => Promise<void> = async () => {};
let endPrograms: () => Promise<void> = async () => {};
try {
  await admin.connect();
  const main = await create('main');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(ownerAt(main), appAt(main));
  const { membership, schema, storages, uploads, staff, addStaff, load } = await createImporter();
  const [identity, { stopSender }, { getEnv }, { actorWith }] = await Promise.all([
    import('../src/modules/identity'),
    import('../src/platform/jobs/client'),
    import('../src/platform/config/env'),
    import('../tests/actor'),
  ]);
  const stage = createStage({ root, folder, port, appAt });
  endPrograms = stage.endAll;
  const connectTo = (name: string) => {
    const db = drizzle(new Pool({ connectionString: appAt(name), max: 5 }), { schema });
    open.push(db);
    return db;
  };
  stop = async () => {
    await stopSender();
    for (const db of open) await db.$client.end();
  };
  const refusal = (work: Promise<unknown>) =>
    work.then(
      () => 'accepted',
      (error: { code?: string }) => error.code,
    );
  const why = 'Rehearsal with invented files';
  const { membership_director: director, finance_director: finance } = staff;

  let db = connectTo(main);
  await addStaff(db);

  say('# Rehearsal of the move to the portal');
  say();
  say(
    'Invented people and files, on one computer. **This is a rehearsal, not an approval and not the trial on staging.** No real record was used, no email left this computer, no payment was opened and no address was changed. There is no old system yet, so making it read-only was not practised.',
  );
  say();
  say('## 1. Before the window: the first import');
  say();
  const before = await ask(main, 'first');
  expectSame(
    'the check says no: a rehearsal is not the move, and the checklist is open',
    [
      before.code,
      /rehearsal, never the move/.test(before.text),
      /Release 1A is a No-go/.test(before.text),
      /CO-06 Privacy notice/.test(before.text),
      /Nobody has signed the permission/.test(before.text),
    ],
    [1, true, true, true, true],
  );
  const first: Step[] = [
    { file: 'master-list', source: 'master_list', fileDate: '2026-11-30' },
    {
      file: 'earlier-payments',
      source: 'payment_history',
      fileDate: '2026-11-30',
      extra: { ...naira(10, '55,000.50'), stated_rows_USD: '1', stated_amount_USD: '100.00' },
      same: 'MIG-005',
    },
  ];
  for (const step of first) await load(db, filesIn(folder), step);
  const portal = stage.startApp(main);
  let worker = stage.startWorker(main);
  await stage.until('The portal starts', 40, stage.healthy);
  const someone = (await db.select().from(schema.member).limit(1))[0]!;
  expectSame(
    'nobody can be invited while the totals are not signed',
    await refusal(
      identity.inviteMember(db, director, {
        member: someone.id,
        email: 'early.mig@example.test',
        reason: why,
      }),
    ),
    'invitations_closed',
  );
  say();

  say('## 2. The window opens: backup and test restore');
  say();
  await stage.end(portal);
  await stage.end(worker);
  const closed = await pictureOf(main);
  let began = Date.now();
  const made = await backup(['create'], folder, at(main));
  const last = /^(icf-test-\S+): /m.exec(made.text)?.[1] ?? 'none';
  expectSame('the encrypted backup is made, and opens', made.code, 0);
  const tested = await create('tested');
  const testing = await backup(
    ['restore', path.join(backups, last), filesIn(path.join(folder, 'tested'))],
    folder,
    { RESTORE_DATABASE_URL: ownerAt(tested) },
  );
  expectSame(
    'restored somewhere else, every record, rule and file is identical',
    [
      testing.code,
      /rules identical: yes/.test(testing.text),
      /Files identical: yes/.test(testing.text),
      await pictureOf(tested),
    ],
    [0, true, true, closed],
  );
  const backupSeconds = seconds(began);
  say();

  say('## 3. The final files, and a difference that nobody can explain');
  say();
  const final: Step = {
    ...{ file: 'master-list-final', folder: 'cutover', source: 'master_list' },
    ...{ fileDate: '2026-12-20', newPeople: true },
  };
  const later: Step = {
    ...{ file: 'later-payments', source: 'payment_history', fileDate: '2026-12-20' },
    extra: naira(5, '41,500.00'),
  };
  /** One amount for each year and currency, in the order of the report. */
  const paid = async (from: Database) =>
    (
      await from.execute<{ line: string }>(
        sql`select to_char(paid_on, 'YYYY') || ' ' || currency || ' ' || count(*) || ' ' || sum(amount_minor) as line
              from earlier_payment group by paid_on >= '1900-01-01', to_char(paid_on, 'YYYY'), currency order by 1`,
      )
    ).rows.map((row) => row.line);
  const files = filesIn(folder);
  const list = await load(db, files, final);
  const held = await paid(db);
  expectSame(
    'a source that states one naira more than its file is not added',
    [
      await refusal(load(db, files, { ...later, extra: naira(5, '41,501.00'), unexplained: true })),
      await paid(db),
    ],
    ['difference_unexplained', held],
  );
  expectSame(
    'a file that waits is named, so that nobody forgets it',
    /1 files are neither approved nor cancelled/.test((await ask(main, 'first')).text),
    true,
  );
  say();

  say('## 4. The way back, before anyone was invited');
  say();
  const mayGoBack = await ask(main, 'back', last);
  expectSame('the check finds nothing that a restore would lose', mayGoBack.code, 0);
  began = Date.now();
  const again = await create('again');
  const place = path.join(folder, 'again');
  const restoring = await backup(['restore', path.join(backups, last), filesIn(place)], folder, {
    RESTORE_DATABASE_URL: ownerAt(again),
  });
  expectSame(
    'the backup gives back exactly what was there when the window opened',
    [restoring.code, await pictureOf(again)],
    [0, closed],
  );
  const next = path.join(root, 'node_modules/next/dist/bin/next');
  let app = stage.start([next, 'start', path.relative(place, root), '-p', port], again, place);
  await stage.until('The restored portal starts', 40, stage.healthy);
  const backSeconds = seconds(began);
  expectSame('the portal runs on the restored records', await stage.health(), 200);
  await stage.end(app);
  say();

  say('## 5. The second attempt');
  say();
  db = connectTo(again);
  const place2 = filesIn(place);
  const listAgain = await load(db, place2, final);
  expectSame(
    'the same file gives the same result and fingerprint as before the way back',
    [listAgain.fileSha256, listAgain.report!.resultSha256, listAgain.totals!.outcomes],
    [list.fileSha256, list.report!.resultSha256, list.totals!.outcomes],
  );
  const chapterIds = async () =>
    (await db.select({ id: schema.member.chapterId }).from(schema.member))
      .map((row) => row.id)
      .filter(Boolean)
      .sort();
  expectSame(
    'the three new Chapter IDs came in, and the one that the new list lost is still here',
    await chapterIds(),
    ['001', '002', '003', '004', '005', '006', '008', '009'].map((number) => `MIG-${number}`),
  );
  const [renamed] = await db
    .select()
    .from(schema.member)
    .where(eq(schema.member.chapterId, 'MIG-004'));
  expectSame('a name that differs did not change the record', renamed!.fullName, 'Dami Practice');
  await load(db, place2, later);
  await load(db, place2, {
    ...{ file: 'opening-balances', source: 'opening_balance', fileDate: '2026-12-20' },
    extra: { ...naira(3, '2,500.00'), positiveMeans: 'owes', fileCurrency: 'NGN' },
  });
  for (const [file, source, extra] of [
    ['register-renewals', 'interim_renewals', naira(4, '40,000.00')],
    ['register-payments', 'interim_payments', naira(4, '22,000.00')],
    ['register-unmatched', 'interim_unmatched', naira(2, '7,500.00')],
  ] as const)
    await load(db, place2, { file, source, extra, fileDate: '2026-12-20' });
  await membership.requestRegister(db, staff.finance_support, { year: '2027', reason: why });
  const [request] = await db.select().from(schema.registerRequest);
  const approve = (actor: typeof director) =>
    membership.decideRegister(db, actor, {
      request: request!.id,
      decision: 'approved',
      reason: why,
    });
  expectSame(
    'the January register goes in once, after both directors',
    [await approve(finance), await approve(director)],
    ['waiting', 'added'],
  );
  say();

  say('## 6. The totals, compared with those worked out by hand');
  say();
  expectSame('earlier payments, for each year and currency', await paid(db), [
    '2024 NGN 1 1000000',
    '2025 NGN 4 3000050',
    '2025 USD 1 10000',
    '2026 NGN 1 800000',
  ]);
  const totals = await ask(again, 'totals');
  const has = (text: string) => totals.text.includes(text);
  expectSame(
    'the command gives the same sums, and those of the balances and the register',
    [
      has('| Earlier payments | 2024 | NGN | 1 | 10000.00 |'),
      has('| Earlier payments | 2025 | NGN | 4 | 30000.50 |'),
      has('| Earlier payments | 2025 | USD | 1 | 100.00 |'),
      has('| Earlier payments | 2026 | NGN | 1 | 8000.00 |'),
      has('| Opening balances, credit | 2026-12-20 | NGN | 1 | -1500.00 |'),
      has('| Opening balances, owed | 2026-12-20 | NGN | 2 | 4000.00 |'),
      has('| Register: dues asked for | 2027 | NGN | 3 | 30000.00 |'),
      has('| Register: payments counted | 2026 | NGN | 2 | 16000.00 |'),
      has('| Register: owner not known | 2026 | NGN | 1 | 1500.00 |'),
    ],
    Array(9).fill(true),
  );
  expectSame(
    'it names one record that the newest list no longer has, and how many people can be invited',
    [
      has('| Records here that the newest Master List no longer has | 1 |'),
      has('| Can be invited: an email of their own | 5 |'),
      has('| Membership contacts them: the email is shared, or already has an account | 2 |'),
      has('| Membership contacts them: no email | 1 |'),
    ],
    Array(4).fill(true),
  );
  expectSame(
    'it holds no name and no address',
    /@|Rehearsal,|Ada|Bayo|Chidi|Dami|Efe |Funmi|Hauwa|Ife |Jide/.test(totals.text),
    false,
  );
  const live = await Promise.all(
    [schema.payment, schema.receipt, schema.invoice, schema.membershipTerm].map((table) =>
      db.$count(table),
    ),
  );
  expectSame('no live payment, receipt, invoice or membership was made', live, [0, 0, 0, 0]);
  say();
  // Our own report of the invented totals, one heading lower.
  say(totals.text.slice(totals.text.indexOf('## Files')).trim().replace(/^## /gm, '### '));
  say();

  say('## 7. After the signatures: the first group is invited');
  say();
  say('Nobody signed anything here. The rehearsal goes on as if both directors had.');
  say();
  const safe = await backup(['create'], place, at(again));
  expectSame('a second backup is made after the import', safe.code, 0);
  // Stands for the setting and a restart. Only the test settings of this computer allow it.
  Object.assign(getEnv(), { INVITATIONS_MODE: 'open' });
  app = stage.start([next, 'start', path.relative(place, root), '-p', port], again, place, {
    INVITATIONS_MODE: 'open',
  });
  worker = stage.start([path.join(root, 'dist/worker.mjs')], again, place, {
    INVITATIONS_MODE: 'open',
  });
  await stage.until('The portal starts', 40, stage.healthy);
  const group = ['MIG-001', 'MIG-005'];
  for (const chapterId of group) {
    const [row] = await db
      .select()
      .from(schema.member)
      .where(eq(schema.member.chapterId, chapterId));
    await identity.inviteMember(db, director, {
      member: row!.id,
      email: row!.contactEmail,
      reason: 'In the first group of the rehearsal',
    });
  }
  type Mail = { to: string; text: string };
  const mails = () =>
    (existsSync(mailsIn(place)) ? readdirSync(mailsIn(place)) : [])
      .filter((name) => name.endsWith('.json'))
      .map((name) => JSON.parse(readFileSync(path.join(mailsIn(place), name), 'utf8')) as Mail);
  await stage.until('The invitations are written', 60, async () => mails().length >= 2);
  expectSame(
    'only the first group got one, kept as a file on this computer',
    mails()
      .map((mail) => mail.to)
      .sort(),
    ['ada.mig@example.test', 'efe.mig@example.test'],
  );
  const mail = mails().find((one) => one.to.startsWith('ada'))!;
  const link = new URL(/https?:\/\/\S+/.exec(mail.text)![0]);
  const token = link.searchParams.get('token') ?? link.pathname.split('/').at(-1)!;
  const visitor = stage.browser(1);
  const chosen = await visitor('/api/auth/reset-password', { newPassword: stage.password, token });
  const visit = await stage.signIn(2, 'ada.mig@example.test');
  const offer = await visit('/account/claim');
  expectSame(
    'the invited person chooses a password, signs in and sees their own record offered',
    [chosen.status, offer.status, offer.text.includes('Ada Rehearsal')],
    [200, 200, true],
  );
  const [ada] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, 'ada.mig@example.test'));
  const own = actorWith([], { userId: ada!.id });
  const invite = await identity.getOwnInvite(db, own);
  await identity.answerInvite(db, own, { invite: invite!.id, answer: 'accepted' });
  const profile = await visit('/member/profile');
  expectSame(
    'they open that record and nobody else’s',
    [profile.status, profile.text.includes('MIG-001'), profile.text.includes('MIG-005')],
    [200, true, false],
  );
  say();

  say('## 8. A fault that is found too late');
  say();
  const late = await ask(again, 'back', last);
  expectSame(
    'going back as a whole is refused, and it says what people would lose',
    [
      late.code,
      /2 invitations sent, 1 members who opened their record/.test(late.text),
      /Correct single records instead/.test(late.text),
    ],
    [1, true, true],
  );
  const { id: other } = (
    await db.select().from(schema.member).where(eq(schema.member.chapterId, 'MIG-005'))
  )[0]!;
  await identity.cancelInvite(db, director, { member: other });
  const [efe] = await db
    .select()
    .from(schema.user)
    .where(eq(schema.user.email, 'efe.mig@example.test'));
  expectSame(
    'an invitation that is not used yet can be taken back by itself',
    await identity.getOwnInvite(db, actorWith([], { userId: efe!.id })),
    null,
  );
  say();

  say('## 9. When Release 1A is in use: nothing of it is repeated');
  say();
  const repeat = await ask(again, 'first');
  expectSame('the first move is refused', /Release 1A is in use/.test(repeat.text), true);
  const rest = await ask(again, 'remaining', 'earlier-payments', 'january-register');
  expectSame(
    'so are its payments and its register, each by name',
    [
      /earlier-payments was added on .*never added again/.test(rest.text),
      /january-register was added on .*never added again/.test(rest.text),
    ],
    [true, true],
  );
  const allowed = await ask(again, 'remaining', 'old-forms');
  expectSame(
    'a part that was never moved is not refused for that reason',
    [/never added again|in use/.test(allowed.text), allowed.code],
    [false, 1],
  );
  const money = await Promise.all([paid(db), db.$count(schema.interimPayment)]);
  expectSame(
    'the portal itself refuses the same payments and the same register',
    [
      await refusal(load(db, place2, later)),
      await refusal(
        membership.requestRegister(db, staff.finance_support, { year: '2027', reason: why }),
      ),
    ],
    ['same_file', 'already_added'],
  );
  await load(db, place2, {
    ...{ file: 'old-forms', source: 'historic_form', fileDate: '2026-12-21', same: 'MIG-004' },
  });
  await load(db, place2, {
    ...{ file: 'global-report', folder: 'cutover', source: 'global_report' },
    ...{ fileDate: '2026-12-21', same: 'MIG-001' },
  });
  expectSame(
    'old forms and a new Global report come in, and no money changes',
    await Promise.all([paid(db), db.$count(schema.interimPayment)]),
    money,
  );
  say();

  // The worker marks that it is alive once a minute, so there is no mark right after a start.
  await stage.until(
    'The worker marks that it is alive',
    90,
    async () =>
      (
        await db.execute<{ alive: boolean }>(
          sql`select max(monitor_on) is not null as alive from pgboss.queue`,
        )
      ).rows[0]!.alive,
  );
  const watched = await run([path.join(root, 'dist/monitor.mjs')], place, {
    ...at(again),
    ALERT_EMAIL: 'alerts@example.test',
    MONITOR_STATE: path.join(folder, 'monitor.json'),
  });
  // This computer's own disk may really be almost full. That is not part of the rehearsal.
  const diskIsFull = Boolean((await checkDisk([folder]))['disk.full']);
  expectSame(
    'two minutes after the start the monitor has nothing to report',
    watched.code,
    diskIsFull ? 1 : 0,
  );
  say();

  await endPrograms();
  const files2 = storages.createStorage({ STORAGE_MODE: 'local' }, place2);
  const stored = (await db.select().from(schema.storedFile)).filter((file) => !file.removedAt);
  const intact = await Promise.all(
    stored.map(async (file) => {
      const bytes = await files2.get(file.storageKey);
      return bytes !== null && uploads.sha256(bytes) === file.releasedSha256;
    }),
  );
  expectSame('every source file is kept and unchanged', intact.every(Boolean), true);
  expectSame(
    'no address, name or key is in what the programs wrote',
    /@example\.test|Ada Rehearsal|postgres(ql)?:\/\//.test(stage.written() + output) ||
      (stage.written() + output).includes(backupKey),
    false,
  );
  say();
  say(
    `The backup and its test restore took ${backupSeconds} seconds, and the way back ${backSeconds} seconds until the portal answered. **That says nothing about a real server or real amounts of data.**`,
  );
  say();
  say(failures.length ? `**${failures.length} checks failed.**` : 'Every check passed.');
} finally {
  await endPrograms().catch(() => undefined);
  await stop().catch(() => undefined);
  await dropAll();
  rmSync(folder, { recursive: true, force: true });
}
if (reportFile) writeFileSync(reportFile, `${lines.join('\n')}\n`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
process.exit(0);
