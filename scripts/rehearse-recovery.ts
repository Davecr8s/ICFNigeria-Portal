/**
 * Practises the busiest day and the bad days with invented people, on this computer only: 1,000 members, 300 renewals
 * while 50 people are signed in, a worker that is killed, a payment provider and a database that do not answer, a backup,
 * a restore, and the previous build. It makes its own databases and folder, and removes only those. Run `npm run build` first.
 *
 * npm run rehearse:recovery -- [report.md] [folder of the previous build]
 */
import { createHash, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { hashPassword } from 'better-auth/crypto';
import { escapeIdentifier } from 'pg';
import type { Role } from '../src/platform/permissions/roles';
import { createStage, pause } from './stage';
import { createReport, throwawayDatabases } from './throwaway';

const { admin, nameOf, ownerAt, appAt, create, postgres, pictureOf, dropAll } =
  throwawayDatabases();
const { lines, failures, say, expectSame } = createReport();
const [reportFile, previousBuild] = process.argv.slice(2);
const root = process.cwd();
const port = '3212';
const site = `http://localhost:${port}`;
const secret = 'whsec_invented_for_the_rehearsal_01';

// The portal reads its settings once, so they are set before any of it is loaded.
Object.assign(process.env, {
  APP_URL: site,
  DATABASE_URL: appAt(nameOf('main')),
  DATABASE_MIGRATION_URL: ownerAt(nameOf('main')),
  PAYMENTS_MODE: 'mock',
  PAYMENTS_WEBHOOK_SECRET: secret,
  INVOICES_MODE: 'open',
  RENEWALS_MODE: 'open',
  LOG_LEVEL: 'error',
});

// Next.js needs its build on the same drive. Git ignores `.data`.
mkdirSync('.data', { recursive: true });
const folder = path.resolve(mkdtempSync('.data/recovery-'));
const data = path.join(folder, '.data/test');
mkdirSync(data, { recursive: true });
const seconds = (since: number) => Number(((Date.now() - since) / 1000).toFixed(1));
/** Works through a list with a few at a time, as a few busy people would. */
async function inTurns<T, R>(items: T[], width: number, work: (item: T) => Promise<R>) {
  const results: R[] = [];
  const rest = [...items];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let item = rest.shift(); item !== undefined; item = rest.shift())
        results.push(await work(item));
    }),
  );
  return results;
}

const stage = createStage({ root, folder, port, appAt });
const { start, startApp, startWorker, end, health, healthy, browser, signIn, until, password } =
  stage;
const next = 'node_modules/next/dist/bin/next';

let stop: () => Promise<void> = async () => {};
try {
  await admin.connect();
  const main = await create('main');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(ownerAt(main), appAt(main));
  const [finance, schema, { getDatabase }, { actorWith }, { stopSender }, storages, drizzle] =
    await Promise.all([
      import('../src/modules/finance'),
      import('../src/platform/database/schema'),
      import('../src/platform/database/client'),
      import('../tests/actor'),
      import('../src/platform/jobs/client'),
      import('../src/platform/storage/storage'),
      import('drizzle-orm'),
    ]);
  const { eq, sql } = drizzle;
  const db = getDatabase();
  stop = async () => {
    await stopSender();
    await db.$client.end();
  };
  const reason = 'Rehearsal with invented people';
  const day = (offset: number) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
      new Date(Date.now() + offset * 86_400_000),
    );

  // People.
  const hash = await hashPassword(password);
  async function login(role: Role, name: string) {
    const id = randomUUID();
    const email = `${id}@example.test`;
    await db.insert(schema.user).values({ id, name, email, emailVerified: true });
    await db.insert(schema.account).values({
      id: randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: hash,
    });
    await db.insert(schema.roleAssignment).values({ userId: id, role, grantReason: reason });
    return { id, email, actor: actorWith([role], { userId: id }) };
  }
  const director = await login('finance_director', 'Invented finance director');
  const president = await login('president', 'Invented president');
  const membership = await login('membership_director', 'Invented membership director');
  const membersWanted = 1_000;
  const renewalsWanted = 300;
  const people = await inTurns(
    Array.from({ length: membersWanted }, (_, number) => number),
    8,
    async (number) => {
      const fullName = `Person ${number} Example`;
      const person = number < renewalsWanted ? await login('member', fullName) : null;
      const [row] = await db
        .insert(schema.member)
        .values({ fullName, chapterId: `T-${number}`, userId: person?.id })
        .returning();
      await db
        .insert(schema.chapterStatusChange)
        .values({ memberId: row!.id, toStatus: 'active', reason });
      await db.insert(schema.globalStatusCheck).values({
        memberId: row!.id,
        status: 'expired',
        source: 'Invented report',
        recordedBy: membership.id,
        recordedAt: new Date(),
      });
      return { number, memberId: row!.id, person };
    },
  );
  const payers = people
    .filter((one) => one.person)
    .sort((one, other) => one.number - other.number)
    .map((one) => ({ ...one, person: one.person! }));

  // One invented fee and renewal year, approved by a second person.
  const schedule = await finance.createSchedule(db, director.actor, {
    name: 'Invented dues',
    effectiveFrom: day(0),
    dueDays: '14',
    renewalYear: '2040',
    termStartsOn: day(-20),
    termEndsOn: day(300),
  });
  await finance.addFee(db, director.actor, {
    schedule,
    code: 'ONE',
    purpose: 'renewal',
    description: 'Invented dues',
    amount: '100.50',
    tierCode: 'ONE',
    tierName: 'Invented tier',
    globalStatuses: ['expired'],
  });
  await finance.submitSchedule(db, director.actor, { schedule, reason });
  await finance.decideSchedule(db, president.actor, {
    schedule,
    request: (await finance.getSchedule(db, president.actor, schedule))!.requestId,
    decision: 'approved',
    reason,
  });
  const cycle = await finance.saveCycle(db, membership.actor, {
    schedule,
    opensOn: day(-10),
    graceEndsOn: day(20),
    remindOn: day(-1),
  });
  await finance.submitCycle(db, membership.actor, { cycle, reason });
  await finance.decideCycle(db, president.actor, {
    cycle,
    request: (await finance.listCycles(db, president.actor)).find((one) => one.id === cycle)!
      .approvalRequestId,
    decision: 'approved',
    reason,
  });

  // Private files, as the portal keeps them.
  const storage = storages.createStorage({ STORAGE_MODE: 'local' }, path.join(data, 'storage'));
  const files = new Map<string, string>();
  for (let number = 0; number < 200; number += 1) {
    const body = Buffer.from(`Invented file ${number} `.repeat(4_000));
    const key = `rehearsal/${randomUUID()}.pdf`;
    await storage.put(key, body);
    files.set(key, createHash('sha256').update(body).digest('hex'));
  }

  say('# Recovery and load rehearsal');
  say();
  say(
    'Invented people only, on one computer that also ran the database and the visitors. **The times say nothing about a real server.**',
  );
  say('The numbers of people are our planning figures. ICF Nigeria has not confirmed them (D20).');
  say();
  let app = startApp(main);
  let worker = startWorker(main);
  await until('The portal starts', 20, healthy);

  say('## 1. A busy day');
  say();
  const gateway = new finance.MockPaymentGateway(path.join(data, 'payments'));
  const notify = async (reference: string) => {
    const { body, signature } = finance.practiceNotice(reference, secret);
    return fetch(`${site}/api/webhooks/payments`, {
      method: 'POST',
      headers: { [finance.signatureHeader]: signature, 'x-forwarded-for': '10.60.0.1' },
      body,
      signal: AbortSignal.timeout(20_000),
    }).then(
      (answer) => answer.status,
      () => 0,
    );
  };
  /** Confirms the dues, starts a payment and pays it with the pretend provider. */
  async function pay(who: (typeof payers)[number]) {
    const offer = await finance.getOwnRenewal(db, who.person.actor);
    if (offer.step !== 'confirm') throw new Error(`Renewal not ready: ${offer.step}`);
    const bill = await finance.confirmDues(db, who.person.actor, { token: offer.token });
    const [row] = await db.select().from(schema.invoice).where(eq(schema.invoice.reference, bill));
    const reference = await finance.startPayment(db, gateway, who.person.actor, {
      invoice: row!.id,
    });
    await gateway.settle(reference, 'succeeded');
    return reference;
  }
  const activePeople = 50;
  const visitors = await inTurns(payers.slice(0, activePeople - 1), 10, (who) =>
    signIn(who.number, who.person.email),
  );
  const staff = await signIn(900, director.email, true);
  const times: number[] = [];
  const wrong: string[] = [];
  const memberPages = ['/member', '/member/renewal', '/member/billing', '/payment/receipts'];
  const staffPages = ['/staff/finance', '/staff/finance/accounts', '/staff/finance/payments'];
  let busy = true;
  const visits = [
    ...visitors.map((one) => [one, memberPages] as const),
    [staff, staffPages] as const,
  ].map(async ([visit, pages], person) => {
    // Not all at the same moment.
    await pause(person * 40);
    for (let turn = 0; busy; turn += 1) {
      const page = pages[turn % pages.length]!;
      const began = performance.now();
      const answer = await visit(page).catch(() => ({ status: 0 }));
      times.push(performance.now() - began);
      if (answer.status !== 200) wrong.push(`${page} ${answer.status}`);
      await pause(1_500);
    }
  });
  const [inOutage, onTheDay] = [payers.slice(-10), payers.slice(0, -10)];
  const began = Date.now();
  let sent = 0;
  let killed = false;
  const statuses = await inTurns(onTheDay, 6, async (who) => {
    const reference = await pay(who);
    // A provider sends a notice more than once if it is not sure.
    const answers = [await notify(reference), await notify(reference)];
    sent += 1;
    if (sent > onTheDay.length / 2 && !killed) {
      killed = true;
      await end(worker);
      await pause(1_000);
      worker = startWorker(main);
    }
    return answers;
  });
  const sending = seconds(began);
  const count = async (table: 'payment' | 'receipt' | 'allocation') => db.$count(schema[table]);
  const renewed = () => db.$count(schema.membershipRenewal);
  // A job that was running when the worker was killed is tried again after three minutes.
  await until('Every renewal is recorded', 240, async () => (await renewed()) >= onTheDay.length);
  const finished = seconds(began);
  busy = false;
  await Promise.all(visits);
  const total = async () =>
    String(
      (await db.select({ sum: sql`coalesce(sum(amount_minor), 0)` }).from(schema.payment))[0]!.sum,
    );
  const fee = 10_050;
  expectSame(
    'every payment notice was accepted, also when it came twice',
    new Set(statuses.flat()).size === 1 && statuses[0]![0],
    200,
  );
  expectSame(
    `${onTheDay.length} renewals gave exactly that many payments, receipts and renewed memberships, although the worker was killed half-way`,
    [await count('payment'), await count('allocation'), await count('receipt'), await renewed()],
    Array(4).fill(onTheDay.length),
  );
  expectSame(
    'the money recorded equals the dues, to the kobo',
    await total(),
    String(onTheDay.length * fee),
  );
  expectSame(`no page failed for the ${activePeople} people who were signed in`, wrong, []);
  const sorted = [...times].sort((one, other) => one - other);
  const share = (part: number) => Math.round(sorted[Math.floor(sorted.length * part)]!);
  say();
  say('| Measured on this computer | Value |');
  say('| --- | --- |');
  say(`| Member records | ${membersWanted.toLocaleString('en')} |`);
  say(`| People signed in at the same time | ${activePeople} |`);
  say(`| Pages opened | ${times.length} |`);
  say(`| Half of the pages took less than | ${share(0.5)} ms |`);
  say(`| 95 of 100 pages took less than | ${share(0.95)} ms |`);
  say(`| Slowest page | ${Math.round(sorted.at(-1)!)} ms |`);
  say(`| ${onTheDay.length} renewals sent in | ${sending} s |`);
  say(`| All recorded, with the restart of the worker, after | ${finished} s |`);
  say();

  say('## 2. The payment provider does not answer');
  say();
  const payments = path.join(data, 'payments');
  const references = await inTurns(inOutage, 5, pay);
  const away = path.join(folder, 'payments-away');
  cpSync(payments, away, { recursive: true });
  for (const reference of references) writeFileSync(path.join(payments, `${reference}.json`), '');
  // Half of the notices are lost as well.
  const heard = [];
  for (const reference of references.slice(0, 5)) heard.push(await notify(reference));
  await pause(5_000);
  expectSame('notices are still accepted', heard, Array(5).fill(200));
  expectSame(
    'nothing is recorded as paid without the answer of the provider',
    await count('payment'),
    onTheDay.length,
  );
  const waiting = await signIn(inOutage[0]!.number, inOutage[0]!.person.email);
  const during = await waiting('/member/billing');
  expectSame(
    'the member can still open their invoices, and no receipt is shown',
    [during.status, /RCT-\d/.test(during.text)],
    [200, false],
  );
  cpSync(away, payments, { recursive: true });
  const back = await until(
    'The worker catches up',
    200,
    async () => (await renewed()) >= payers.length,
  );
  expectSame(
    'afterwards each payment is recorded once, also those whose notice was lost',
    [await count('payment'), await count('receipt'), await renewed(), await total()],
    [payers.length, payers.length, payers.length, String(payers.length * fee)],
  );
  say();
  say(
    `Nobody entered anything by hand. The last one was recorded ${back} s after the provider came back.`,
  );
  say();

  say('## 3. The database does not answer');
  say();
  const quoted = escapeIdentifier(main);
  await admin.query(`alter database ${quoted} with allow_connections false`);
  await admin.query('select pg_terminate_backend(pid) from pg_stat_activity where datname = $1', [
    main,
  ]);
  await pause(1_000);
  expectSame('the health address says so', await health(), 503);
  const broken = await browser(990)('/sign-in');
  const failing = await browser(991)('/api/join', {
    name: 'Someone Example',
    email: 'someone@example.test',
  });
  await browser(992)('/api/auth/sign-in/email', { email: 'someone@example.test', password });
  expectSame(
    'the answers tell a visitor nothing about the server',
    /postgres|ECONN|icf_|node_modules|\bat \w+ \(/.test(broken.text + failing.text),
    false,
  );
  await pause(500);
  expectSame(
    'the server wrote that it failed, without an address, a name or the values of a query',
    [
      /a database query failed/.test(stage.written()),
      /example\.test|params|Person \d/i.test(stage.written()),
    ],
    [true, false],
  );
  await admin.query(`alter database ${quoted} with allow_connections true`);
  const healed = await until('The portal recovers', 20, healthy);
  expectSame('it recovers without a restart', (await waiting('/member')).status, 200);
  say();
  say(`It answered again ${healed} s after the database came back.`);
  say();

  say('## 4. Backup and restore');
  say();
  await end(app);
  await end(worker);
  const picture = await pictureOf(main);
  const dump = path.join(folder, 'backup.dump');
  let clock = Date.now();
  postgres('pg_dump', main, ['-Fc', '-f', dump]);
  const copy = path.join(folder, 'copy');
  cpSync(data, copy, { recursive: true });
  const backup = seconds(clock);
  // The worst case: the files are gone too.
  rmSync(data, { recursive: true });
  clock = Date.now();
  const restored = await create('restored');
  postgres('pg_restore', restored, ['--exit-on-error', '--no-comments', dump]);
  cpSync(copy, data, { recursive: true });
  const restoring = seconds(clock);
  // Before the portal starts, because the worker writes at once.
  const same = await pictureOf(restored);
  clock = Date.now();
  app = startApp(restored);
  worker = startWorker(restored);
  await until('The restored portal starts', 20, healthy);
  const whole = (restoring + seconds(clock)).toFixed(1);
  expectSame('the restored records and rules are identical', same, picture);
  const intact = await Promise.all(
    [...files].map(async ([key, sha]) => {
      const body = await storage.get(key);
      return body !== null && createHash('sha256').update(body).digest('hex') === sha;
    }),
  );
  expectSame(
    'all private files are back and unchanged',
    [intact.length, intact.every(Boolean)],
    [files.size, true],
  );
  const again = await signIn(payers[0]!.number, payers[0]!.person.email);
  const receipts = await again('/payment/receipts');
  expectSame(
    'a member signs in to the restored portal and sees their receipt',
    [receipts.status, /RCT-\d{6}/.test(receipts.text)],
    [200, true],
  );
  say();
  say('| Measured on this computer | Value |');
  say('| --- | --- |');
  say(`| Records in the database | ${picture.rows.toLocaleString('en')} |`);
  say(
    `| Size of the backup | ${(statSync(dump).size / 1024 / 1024).toFixed(1)} MB, and ${files.size} files |`,
  );
  say(`| Backup | ${backup} s |`);
  say(`| Restore, until the portal answered | ${whole} s |`);
  say();

  say('## 5. Back to the previous build');
  say();
  if (previousBuild) {
    await end(app);
    await end(worker);
    clock = Date.now();
    const home = path.resolve(previousBuild);
    app = start([path.join(home, next), 'start', '-p', port], restored, home);
    worker = start([path.join(home, 'dist/worker.mjs')], restored, home);
    await until('The previous build starts', 20, healthy);
    const took = seconds(clock);
    const old = await signIn(payers[1]!.number, payers[1]!.person.email);
    const shown = [];
    for (const page of memberPages) shown.push((await old(page)).status);
    const list = await old('/payment/receipts');
    expectSame(
      'the previous build works on the same database, and shows the receipts',
      [shown, /RCT-\d{6}/.test(list.text)],
      [memberPages.map(() => 200), true],
    );
    say();
    say(`It answered ${took} s after the change.`);
  } else say('Not run: no folder with the previous build was given.');
  say();
  say(failures.length ? `**${failures.length} checks failed.**` : 'Every check passed.');
  say();
  say(
    '**Not shown here:** a real server and its speed, encrypted and scheduled backups in another place, real file storage, a real payment provider, and an alert that reaches a person.',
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
if (failures.length) console.error(`${failures.join('\n')}\n${stage.written().slice(-4_000)}`);
process.exit(failures.length ? 1 : 0);
