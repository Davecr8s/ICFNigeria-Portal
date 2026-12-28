/**
 * Practises the backup, the restore, the alerts and a change of the secret, with the commands that a server would run,
 * a real portal and a real worker, on this computer and with invented people only. It makes its own databases and
 * folder, and removes only those. Run `npm run build` first.
 *
 *   npm run rehearse:operations -- [report.md]
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { appendFileSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Client, escapeIdentifier } from 'pg';
import { totp } from '../tests/totp';
import { alertRules, checkDisk, type AlertKey } from './checks';
import { createStage, pause } from './stage';
import { createReport, throwawayDatabases } from './throwaway';

const { admin, nameOf, ownerAt, appAt, create, pictureOf, dropAll } = throwawayDatabases();
const { lines, failures, say, expectSame } = createReport();
const [reportFile] = process.argv.slice(2);
const root = process.cwd();
const port = '3214';
const secret = 'whsec_invented_for_the_rehearsal_02';
const backupKey = randomBytes(32).toString('hex');

mkdirSync('.data', { recursive: true });
const folder = path.resolve(mkdtempSync('.data/operations-'));
const data = path.join(folder, '.data/test');
const backups = path.join(folder, 'backups');
const mails = path.join(data, 'email');
const log = path.join(folder, 'portal.txt');
mkdirSync(data, { recursive: true });

// The portal reads its settings once, so they are set before any of it is loaded.
Object.assign(process.env, {
  APP_URL: `http://localhost:${port}`,
  DATABASE_URL: appAt(nameOf('main')),
  DATABASE_MIGRATION_URL: ownerAt(nameOf('main')),
  EMAIL_MODE: 'capture',
  PAYMENTS_MODE: 'mock',
  PAYMENTS_WEBHOOK_SECRET: secret,
  INVOICES_MODE: 'open',
  LOG_LEVEL: 'error',
});
const { createPerson, password } = await import('../tests/integration/people');
const stage = createStage({ root, folder, port, appAt, password });
const { site, startApp, startWorker, end, healthy, signIn, until } = stage;

/** Runs a command exactly as the host would: the built file, in the portal's folder, with settings from outside. */
function command(name: 'backup' | 'monitor' | 'new-secret', args: string[] = [], more = {}) {
  const began = Date.now();
  const done = spawnSync(process.execPath, [path.join(root, `dist/${name}.mjs`), ...args], {
    cwd: folder,
    encoding: 'utf8',
    env: {
      ...process.env,
      BACKUP_DIR: backups,
      BACKUP_KEY: backupKey,
      ALERT_EMAIL: 'alerts@example.test',
      ERROR_LOG: log,
      MONITOR_STATE: path.join(folder, 'monitor.json'),
      ...more,
    },
  });
  const text = `${done.stdout}${done.stderr}`;
  output += text;
  return { code: done.status, text, seconds: (Date.now() - began) / 1000 };
}
let output = '';
const alertMails = () =>
  (existsSync(mails) ? readdirSync(mails) : []).filter((name) => /^alert-.*\.json$/.test(name));
/** One look of the monitor: its answer, and the alerts that it sent this time. */
function look() {
  const before = new Set(alertMails());
  // The host collects what the portal writes.
  appendFileSync(log, stage.written().slice(logged));
  logged = stage.written().length;
  const { code, text } = command('monitor');
  const sent = alertMails()
    .filter((name) => !before.has(name))
    .map((name) => JSON.parse(readFileSync(path.join(mails, name), 'utf8')) as Mail);
  const told = sent.map((one) => /^Alert: (.+)$/m.exec(one.text)![1]!).sort();
  return { code, text, sent, told: told.filter((key) => key !== 'disk.full') };
}
let logged = 0;
// This computer's own disk may really be almost full. That is not part of the rehearsal.
const diskIsFull = Boolean((await checkDisk([folder]))['disk.full']);
type Mail = { to: string; subject: string; text: string };
const seen = new Map<AlertKey, string>();
/** Causes nothing itself: looks, and compares with what should be told. */
function expectAlerts(what: string, wanted: AlertKey[], code: number) {
  const { told, sent, code: answer } = look();
  for (const mail of sent) {
    const key = /^Alert: (.+)$/m.exec(mail.text)![1] as AlertKey;
    if (!/^Over/.test(mail.text)) seen.set(key, mail.subject);
  }
  expectSame(what, [told, answer], [[...wanted].sort(), Math.max(code, diskIsFull ? 1 : 0)]);
}

let stop: () => Promise<void> = async () => {};
const owner = new Client({ connectionString: ownerAt(nameOf('main')) });
try {
  await admin.connect();
  const main = await create('main');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(ownerAt(main), appAt(main));
  await owner.connect();
  const [
    finance,
    schema,
    { getDatabase },
    { actorWith },
    { stopSender },
    storages,
    helpers,
    drizzle,
  ] = await Promise.all([
    import('../src/modules/finance'),
    import('../src/platform/database/schema'),
    import('../src/platform/database/client'),
    import('../tests/actor'),
    import('../src/platform/jobs/client'),
    import('../src/platform/storage/storage'),
    import('../tests/integration/payments'),
    import('drizzle-orm'),
  ]);
  const db = getDatabase();
  let open = true;
  stop = async () => {
    if (!open) return;
    open = false;
    await stopSender();
    await db.$client.end();
    await owner.end();
  };
  const as = async (role: 'finance_director' | 'president') =>
    actorWith([role], { userId: (await createPerson(role)).id });
  const [director, president] = [await as('finance_director'), await as('president')];
  const rule = await helpers.approvedWorkshop(director, president);
  const payer = await helpers.memberPerson();
  for (let number = 0; number < 60; number += 1) await createPerson('member');

  const storage = storages.createStorage({ STORAGE_MODE: 'local' }, path.join(data, 'storage'));
  const files = new Map<string, string>();
  for (let number = 0; number < 120; number += 1) {
    const body = Buffer.from(`Invented file ${number} `.repeat(4_000));
    const storageKey = `clean/${randomUUID()}`;
    const sha256 = createHash('sha256').update(body).digest('hex');
    await storage.put(storageKey, body);
    const [row] = await db
      .insert(schema.storedFile)
      .values({
        ...{ kind: 'credential', storageKey, originalName: 'invented.pdf', sha256 },
        ...{ contentType: 'application/pdf', byteSize: body.byteLength },
        uploadedBy: payer.actor.userId,
      })
      .returning();
    await db
      .update(schema.storedFile)
      .set({
        ...{ scanStatus: 'clean', checkedAt: new Date(), releasedType: 'application/pdf' },
        ...{ releasedSize: body.byteLength, releasedSha256: sha256 },
      })
      .where(drizzle.eq(schema.storedFile.id, row!.id));
    files.set(storageKey, sha256);
  }

  say('# Rehearsal of backups, alerts and a change of the secret');
  say();
  say(
    'Invented people only, on one computer. The commands are the built ones that a server would run. **The times say nothing about a real server**, and no email left this computer.',
  );
  say();
  let app = startApp(main);
  let worker = startWorker(main);
  await until('The portal starts', 20, healthy);

  say('## 1. An encrypted backup while the portal runs');
  say();
  const made = command('backup');
  const id = readdirSync(backups).find((name) => name.startsWith('icf-test-')) ?? 'none';
  const kept = path.join(backups, id);
  expectSame('the backup is made and opened again to check it', made.code, 0);
  if (made.code) throw new Error(made.text);
  const staff = await createPerson('membership_director');
  const visit = await signIn(1, staff.email);
  const { text: set } = await visit('/api/auth/two-factor/enable', { password });
  const { totpURI } = JSON.parse(set) as { totpURI: string };
  await visit('/api/auth/two-factor/verify-totp', { code: totp(totpURI) });
  expectSame(
    'without a period from ICF Nigeria nothing is removed',
    /Nothing is removed/.test(made.text),
    true,
  );
  expectSame(
    'the folder shows no name, address or file name',
    readdirSync(kept, { recursive: true })
      .map(String)
      .filter((name) => /\.\w+$/.test(name))
      .some((name) =>
        ['example.test', 'Invented', 'invented.pdf', 'PGDMP'].some((word) =>
          readFileSync(path.join(kept, name)).includes(word),
        ),
      ),
    false,
  );
  say();

  say('## 2. The restore');
  say();
  // Everything rests while two pictures are compared, because the worker writes all the time.
  await end(app);
  await end(worker);
  const whole = command('backup');
  const last = /^(icf-test-\S+): /m.exec(whole.text)![1]!;
  const newest = path.join(backups, last);
  const picture = await pictureOf(main);
  // It marks that it is alive once a minute, so it starts early for the third part.
  worker = startWorker(main);
  const restored = await create('restored');
  const place = path.join(folder, 'restored');
  const restoring = command('backup', ['restore', newest, path.join(place, '.data/test/storage')], {
    RESTORE_DATABASE_URL: ownerAt(restored),
  });
  expectSame(
    'the command says that every record, rule and file is identical',
    [
      restoring.code,
      /rules identical: yes/.test(restoring.text),
      /Files identical: yes/.test(restoring.text),
    ],
    [0, true, true],
  );
  expectSame('our own count of the restored database agrees', await pictureOf(restored), picture);
  const again = storages.createStorage(
    { STORAGE_MODE: 'local' },
    path.join(place, '.data/test/storage'),
  );
  let same = 0;
  for (const [storageKey, sha] of files) {
    const body = await again.get(storageKey);
    if (body && createHash('sha256').update(body).digest('hex') === sha) same += 1;
  }
  expectSame('our own check of every file agrees', same, files.size);

  const refuse = (what: string, words: RegExp, args: string[], more = {}) => {
    const { code, text } = command('backup', args, more);
    expectSame(
      what,
      [code, words.test(text), /postgres(ql)?:|[0-9a-f]{64}/.test(text)],
      [1, true, false],
    );
  };
  const empty = await create('empty');
  const into = { RESTORE_DATABASE_URL: ownerAt(empty) };
  const nowhere = path.join(folder, 'nowhere');
  const copyOf = (name: string) => {
    const copy = path.join(folder, name, last);
    cpSync(newest, copy, { recursive: true });
    return copy;
  };
  refuse('another key is refused', /needs another key/, ['restore', newest, nowhere], {
    ...into,
    BACKUP_KEY: randomBytes(32).toString('hex'),
  });
  const damaged = copyOf('damaged');
  const records = readFileSync(path.join(damaged, 'records.enc'));
  records[Math.floor(records.length / 2)]! ^= 1;
  writeFileSync(path.join(damaged, 'records.enc'), records);
  refuse(
    'a backup with one changed bit is refused',
    /damaged/,
    ['restore', damaged, nowhere],
    into,
  );
  const incomplete = copyOf('incomplete');
  rmSync(path.join(incomplete, 'files', readdirSync(path.join(incomplete, 'files'))[7]!));
  refuse(
    'a backup without one of its files is refused',
    /missing/,
    ['restore', incomplete, nowhere],
    into,
  );
  refuse(
    'a database that holds records is never overwritten',
    /not empty/,
    ['restore', newest, nowhere],
    {
      RESTORE_DATABASE_URL: ownerAt(restored),
    },
  );
  expectSame(
    'after these four nothing was written anywhere',
    [(await pictureOf(empty)).tables, existsSync(nowhere), await pictureOf(restored)],
    [0, false, picture],
  );
  const wrong = stage.start([path.join(root, 'dist/worker.mjs')], restored, folder, {
    APP_ENV: 'development',
  });
  const gone = await new Promise((resolve) => wrong.once('exit', resolve));
  expectSame(
    'a program of another environment refuses the restored database',
    [gone, /Refusing to run in development: the database belongs to test/.test(stage.written())],
    [1, true],
  );
  // Staging and production hold no invented accounts, also when the database is their own.
  const server = await create('server');
  await migrateDatabase(ownerAt(server), appAt(server), 'staging');
  const invented = new Client({ connectionString: ownerAt(server) });
  await invented.connect();
  const asServer = {
    ...Object.fromEntries(
      Object.keys(process.env)
        .filter((name) => name.endsWith('_MODE'))
        .map((name) => [
          name,
          /^(EMAIL|STORAGE|SCAN|PAYMENTS|ZOOM)_/.test(name) ? 'disabled' : 'closed',
        ]),
    ),
    APP_ENV: 'staging',
    APP_URL: 'https://portal.invalid',
    TRUSTED_PROXIES: '10.0.0.0/8',
    SITE_PASSWORD: randomBytes(16).toString('hex'),
    MEMBERSHIP_ALERT_EMAIL: '',
    SUPPORT_EMAIL: '',
    CONTACT_EMAIL: '',
    DATABASE_URL: appAt(server),
    DATABASE_MIGRATION_URL: ownerAt(server),
  };
  const startServer = (args: string[]) => {
    const done = spawnSync(process.execPath, args, {
      ...{ cwd: root, encoding: 'utf8', timeout: 30_000 },
      env: { ...process.env, ...asServer },
    });
    return [done.status, /test account exists/.test(done.stderr)];
  };
  const clean = startServer(['dist/migrate.mjs']);
  await invented.query(
    `insert into "user" (id, name, email, email_verified) values ('invented', 'Invented', 'invented@example.test', true)`,
  );
  await invented.end();
  expectSame(
    'a database of staging is refused by the portal, the worker and the migration once it holds an invented account',
    [
      clean,
      startServer(['dist/migrate.mjs']),
      startServer(['dist/worker.mjs']),
      startServer(['node_modules/next/dist/bin/next', 'start', '-p', port]),
    ],
    [
      [0, false],
      [1, true],
      [1, true],
      [1, true],
    ],
  );

  // The restored portal, with the restored files, under the same address.
  const began = Date.now();
  rmSync(path.join(data, 'storage'), { recursive: true });
  cpSync(path.join(place, '.data/test/storage'), path.join(data, 'storage'), { recursive: true });
  app = startApp(restored);
  await until('The restored portal starts', 20, healthy);
  const starting = (Date.now() - began) / 1000;
  const member = await signIn(2, `${payer.actor.userId}@example.test`);
  const [anyFile] = await db.select().from(schema.storedFile).limit(1);
  // A link to a file belongs to one signed-in browser and works for a short time.
  const there = new Client({ connectionString: ownerAt(restored) });
  await there.connect();
  const { rows: sessions } = await there.query<{ id: string }>(
    'select id from session where user_id = $1 order by created_at desc limit 1',
    [payer.actor.userId],
  );
  await there.end();
  const { createFileLink } = await import('../src/platform/files/access');
  const opened = await member(
    createFileLink({ ...payer.actor, sessionId: sessions[0]!.id }, anyFile!.id),
  );
  expectSame(
    'a member signs in to the restored portal and opens their file',
    [opened.status, /Invented file/.test(opened.text)],
    [200, true],
  );
  await end(app);
  say();
  say('| Measured on this computer | Value |');
  say('| --- | --- |');
  say(`| Records, private files | ${picture.rows.toLocaleString('en')}, ${files.size} |`);
  say(`| Backup, with the check of every part | ${whole.seconds.toFixed(1)} s |`);
  say(`| Restore into an empty place, with the comparison | ${restoring.seconds.toFixed(1)} s |`);
  say(`| Until the restored portal answered | ${(restoring.seconds + starting).toFixed(1)} s |`);
  say();

  say('## 3. Alerts');
  say();
  say(
    'Each fault was caused, then the monitor looked. An alert is an email to an invented address, saved on this computer.',
  );
  say();
  app = startApp(main);
  await until('The portal starts again', 20, healthy);
  await until('The worker starts again', 100, async () => {
    const { rows } = await owner.query<{ late: boolean }>(
      `select coalesce(max(monitor_on) < now() - interval '1 minute', true) as late from pgboss.queue`,
    );
    return !rows[0]!.late;
  });
  expectAlerts('all is well: nothing is sent', [], 0);

  // A payment of another amount, through the real address for notices.
  const gateway = new finance.MockPaymentGateway(path.join(data, 'payments'));
  const bill = await helpers.workshopInvoice(director, rule, payer.id);
  const reference = await finance.startPayment(db, gateway, payer.actor, { invoice: bill.id });
  await gateway.settle(reference, 'wrong_amount');
  const { body, signature } = finance.practiceNotice(reference, secret);
  const answer = await fetch(`${site}/api/webhooks/payments`, {
    method: 'POST',
    headers: { [finance.signatureHeader]: signature },
    body,
  });
  const attempts = await until('The worker compares the payment', 60, async () =>
    Boolean((await finance.getAttempt(db, director, reference))?.status === 'mismatched'),
  );
  expectAlerts(
    `a payment of another amount: Finance is told (notice answered ${answer.status}, compared after ${attempts} s)`,
    ['payments.check'],
    1,
  );
  expectAlerts('the next look does not tell it again', [], 1);
  expectSame('nothing was recorded as paid', await db.$count(schema.payment), 0);

  await end(app);
  expectAlerts('the portal is stopped', ['portal.silent'], 2);
  app = startApp(main);
  await until('The portal is back', 20, healthy);
  expectAlerts('and is back', ['portal.silent'], 1);

  // Time cannot be hurried, so the owner of the database moves the times of what waits.
  const asOwner = async (table: string, change: string) => {
    await owner.query(`alter table ${table} disable trigger user`);
    await owner.query(change);
    await owner.query(`alter table ${table} enable trigger user`);
  };
  await end(worker);
  await stage.browser(3)('/api/auth/request-password-reset', {
    email: staff.email,
    redirectTo: '/reset-password',
  });
  await until('An email waits', 10, async () =>
    Boolean(await db.$count(schema.notification, drizzle.eq(schema.notification.status, 'queued'))),
  );
  await owner.query(`update pgboss.queue set monitor_on = monitor_on - interval '20 minutes'`);
  await owner.query(
    `update pgboss.job set start_after = start_after - interval '20 minutes' where state = 'created'`,
  );
  await asOwner(
    'notification',
    `update notification set created_at = created_at - interval '20 minutes' where status = 'queued'`,
  );
  expectAlerts(
    'the worker is stopped, and 20 minutes pass: the worker, the work and the email are late',
    ['worker.silent', 'jobs.late', 'mail.late'],
    2,
  );
  worker = startWorker(main);
  await until('The worker catches up', 100, async () => !look().told.length && caughtUp());
  function caughtUp() {
    const state = JSON.parse(readFileSync(path.join(folder, 'monitor.json'), 'utf8')) as {
      open: object;
    };
    return (
      Object.keys(state.open)
        .filter((key) => key !== 'disk.full')
        .join() === 'payments.check'
    );
  }
  expectSame('the worker is back: all three are over without help', caughtUp(), true);

  await end(worker);
  await owner.query(
    `insert into pgboss.job (name, state) values ('email.send.failed', 'created'), ('email.send.failed', 'created')`,
  );
  await owner.query(`insert into notification (dedupe_key, kind, target_type, target_id, status, last_error, settled_at)
    values ('invented-1', 'invented', 'invented', 'x', 'failed', 'refused', now())`);
  await owner.query(
    `insert into provider_event (provider, event_key, kind, received_at) values ('mock', 'invented-1', 'invented', now() - interval '20 minutes')`,
  );
  await owner.query(`insert into stored_file (kind, storage_key, original_name, content_type, byte_size, sha256, created_at)
    values ('credential', 'quarantine/invented-1', 'a.pdf', 'application/pdf', 1, repeat('0', 64), now() - interval '40 minutes')`);
  const second = await helpers.workshopInvoice(director, rule, payer.id);
  const waiting = await finance.startPayment(db, gateway, payer.actor, { invoice: second.id });
  await helpers.moveBack(owner, waiting, 1);
  expectAlerts(
    'invented rows of failed work, a refused email, a notice nobody worked on, an unchecked file and a payment without an answer',
    ['jobs.failed', 'mail.failed', 'payments.notices', 'files.late', 'payments.provider'],
    2,
  );

  // A server before a storage service is chosen (D19): first with records only, then with files that nobody can reach.
  const unstored = await create('early');
  await migrateDatabase(ownerAt(unstored), appAt(unstored));
  const earlyBackups = path.join(folder, 'early');
  const noStorage = { STORAGE_MODE: 'disabled', BACKUP_DIR: earlyBackups };
  const recordsOnly = command('backup', [], {
    ...noStorage,
    DATABASE_MIGRATION_URL: ownerAt(unstored),
  });
  const earlyId = /^(icf-test-\S+): /m.exec(recordsOnly.text)?.[1] ?? 'none';
  expectSame(
    'without a storage service the records are backed up',
    [recordsOnly.code, /records name no file/.test(recordsOnly.text)],
    [0, true],
  );
  const earlyPlace = await create('early2');
  const earlyRestore = command(
    'backup',
    ['restore', path.join(earlyBackups, earlyId), path.join(folder, 'unstored-files')],
    { ...noStorage, RESTORE_DATABASE_URL: ownerAt(earlyPlace) },
  );
  expectSame(
    'and that backup restores into the same records and rules',
    [earlyRestore.code, /rules identical: yes/.test(earlyRestore.text)],
    [0, true],
  );
  const unreachable = command('backup', [], noStorage);
  expectSame(
    'files that no storage service holds are said, and the records are kept',
    [
      unreachable.code,
      /was kept, but \d+ files were missing or changed: no storage service/.test(unreachable.text),
      JSON.parse(readFileSync(path.join(earlyBackups, 'test-status.json'), 'utf8')).problem,
    ],
    [1, true, 'files_missing'],
  );

  const partly = command('backup');
  expectSame(
    'a backup without one of its files is kept and says so',
    [partly.code, /was kept, but 1 files were missing/.test(partly.text)],
    [1, true],
  );
  expectAlerts('and is told', ['backup.failed'], 2);
  await asOwner(
    'stored_file',
    `delete from stored_file where storage_key = 'quarantine/invented-1'`,
  );

  const quoted = escapeIdentifier(main);
  await stopSender();
  await db.$client.end();
  await owner.end();
  open = false;
  await admin.query(`alter database ${quoted} with allow_connections false`);
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1', [
    main,
  ]);
  await pause(500);
  for (let number = 0; number < 6; number += 1)
    await stage.browser(10 + number)('/api/auth/sign-in/email', { email: staff.email, password });
  const failed = command('backup');
  expectSame('without the database the backup fails', failed.code, 1);
  expectAlerts(
    'the database does not answer: it and the many errors are told, and nothing is called over',
    ['database.silent', 'errors.many'],
    2,
  );
  await admin.query(`alter database ${quoted} with allow_connections true`);
  await until('The portal recovers', 20, healthy);
  expectSame('the next backup is good again', command('backup').code, 0);
  expectAlerts(
    'the database is back: that, the backup, the errors and the file are over',
    ['database.silent', 'backup.failed', 'errors.many', 'files.late'],
    2,
  );

  const status = path.join(backups, 'test-status.json');
  const note = JSON.parse(readFileSync(status, 'utf8')) as { goodAt: string };
  const old = new Date(Date.parse(note.goodAt) - 27 * 3_600_000).toISOString();
  writeFileSync(status, JSON.stringify({ ...note, goodAt: old }));
  expectAlerts('27 hours pass without a backup', ['backup.old'], 2);
  writeFileSync(status, JSON.stringify(note));

  const words = alertMails()
    .map((name) =>
      readFileSync(path.join(mails, name), 'utf8').replaceAll('alerts@example.test', ''),
    )
    .join('\n');
  expectSame(
    'no alert, and nothing that the commands wrote, holds a name, an address, a reference or a key',
    [words, output].some((text) =>
      [
        'example.test',
        'Example',
        'Synthetic',
        reference,
        waiting,
        backupKey,
        'icf_app',
        'whsec_',
      ].some((word) => text.replaceAll('alerts@example.test', '').includes(word)),
    ),
    false,
  );
  say();
  say('| Alert | Subject of the email |');
  say('| --- | --- |');
  for (const [key, subject] of [...seen].sort()) say(`| \`${key}\` | ${subject} |`);
  const never = (Object.keys(alertRules) as AlertKey[]).filter(
    (key) => key === 'disk.full' || !seen.has(key),
  );
  say();
  say(
    `Not caused here: ${never.map((key) => `\`${key}\``).join(', ')}. Their rules are tested apart from this rehearsal.`,
  );
  expectSame('those are the only ones left', never.sort(), [
    'certificate.old',
    'disk.full',
    'zoom.failed',
  ]);
  say();

  say('## 4. A change of the secret');
  say();
  const next = randomBytes(32).toString('hex');
  const session = await signIn(20, `${payer.actor.userId}@example.test`);
  expectSame('a member is signed in', (await session('/member')).status, 200);
  const early = command('new-secret', [], { NEW_AUTH_SECRET: next });
  expectSame(
    'while the portal runs it is refused, and nothing changes',
    [
      early.code,
      /Stop the portal and the worker first/.test(early.text),
      (await session('/member')).status,
    ],
    [1, true, 200],
  );
  const away = Date.now();
  await end(app);
  const weak = command('new-secret', [], { NEW_AUTH_SECRET: 'change-me' });
  expectSame('a weak new secret is refused', [weak.code, /AUTH_SECRET/.test(weak.text)], [1, true]);
  const changed = command('new-secret', [], { NEW_AUTH_SECRET: next });
  expectSame('it is changed', [changed.code, changed.text.includes(next)], [0, false]);
  app = startApp(main, { AUTH_SECRET: next });
  await until('The portal starts with the new secret', 20, healthy);
  const pausing = ((Date.now() - away) / 1000).toFixed(1);
  expectSame('the old session is over', (await session('/member')).status === 200, false);
  const after = stage.browser(21);
  const first = await after('/api/auth/sign-in/email', { email: staff.email, password });
  // The code of the next half minute, because each works once.
  const code = await after('/api/auth/two-factor/verify-totp', { code: totp(totpURI, 1) });
  expectSame(
    'an officer signs in with the same password and the same app for codes',
    [first.status, /twoFactorRedirect":true/.test(first.text), code.status],
    [200, true, 200],
  );
  say();
  say(`The portal was away for ${pausing} s.`);
  say();
  say(failures.length ? `**${failures.length} checks failed.**` : 'Every check passed.');
  say();
  say(
    '**Not shown here:** a real server, a backup in another place, the schedule of a host, a real email service, and an alert that reaches a person of ICF Nigeria.',
  );
} catch (error) {
  console.error(stage.written().slice(-4_000));
  throw error;
} finally {
  await stage.endAll();
  await stop().catch(() => undefined);
  await dropAll();
  rmSync(folder, { recursive: true, force: true });
}
if (reportFile) writeFileSync(reportFile, `${lines.join('\n')}\n`);
if (failures.length) console.error(`${failures.join('\n')}\n${stage.written().slice(-3_000)}`);
process.exit(failures.length ? 1 : 0);
