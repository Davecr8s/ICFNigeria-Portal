/**
 * Practises the first day of a staging copy: the built portal and worker with the settings of staging, its password,
 * its testers and draft features, and a pretend email service that behaves as Resend says it does. Invented people
 * only, on this computer. No email leaves it. It makes its own database and folder, and removes only those. Run
 * `npm run build` first.
 *
 *   npm run rehearse:staging -- [report.md]
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { createStage } from './stage';
import { createReport, throwawayDatabases } from './throwaway';

const { admin, ownerAt, appAt, create, dropAll } = throwawayDatabases();
const { lines, failures, say, expectSame } = createReport();
const [reportFile] = process.argv.slice(2);
const root = process.cwd();
const port = '3218';
mkdirSync('.data', { recursive: true });
const folder = path.resolve(mkdtempSync('.data/staging-'));

// A name that no real mail can have, and that the portal does not count as a test address.
const zone = 'rehearsal.internal';
const [president, secretary, stranger] = ['president', 'secretary', 'stranger'].map(
  (name) => `${name}@${zone}`,
) as [string, string, string];
const sitePassword = randomBytes(16).toString('hex');
const apiKey = `re_${'invented'}_${randomBytes(6).toString('hex')}`;
const address = 'https://staging.portal.invalid';

type Mail = { to: string[]; from: string; subject: string; text: string };
const accepted = new Map<string, string>();
const answers: number[] = [];
let loseNext = false;
/** Accepts a key once. The same key with other words is refused, and nothing goes out twice. */
const service = createServer((request, response) => {
  let body = '';
  request.on('data', (part: Buffer) => (body += part.toString()));
  request.on('end', () => {
    const answer = (status: number, content: object) => {
      answers.push(status);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(content));
    };
    const key = String(request.headers['idempotency-key'] ?? '');
    if (request.url !== '/emails' || request.headers.authorization !== `Bearer ${apiKey}` || !key)
      return answer(401, { name: 'validation_error' });
    const before = accepted.get(key);
    if (before !== undefined && before !== body)
      return answer(409, { name: 'invalid_idempotent_request' });
    accepted.set(key, body);
    if (loseNext) {
      loseNext = false;
      answers.push(0);
      return void request.socket.destroy();
    }
    answer(200, { id: key });
  });
});
const mails = () => [...accepted.values()].map((body) => JSON.parse(body) as Mail);
const mailTo = (who: string) => mails().filter((mail) => mail.to.includes(who));

const template = Object.fromEntries(
  [...readFileSync('deploy/staging.env.example', 'utf8').matchAll(/^([A-Z_]+)=(.*)$/gm)].map(
    (match) => [match[1]!, match[2]!],
  ),
);
const opened = {
  APPLICATIONS_MODE: 'open',
  INVITATIONS_MODE: 'open',
  STATUS_CHANGES_MODE: 'open',
  DIRECTORY_MODE: 'open',
  INVOICES_MODE: 'open',
  RENEWALS_MODE: 'open',
  CORRECTIONS_MODE: 'open',
  EVENTS_MODE: 'open',
  HANDOVER_MODE: 'open',
  NOTICES_MODE: 'preview',
  RESOURCES_MODE: 'open',
};

let stage: ReturnType<typeof createStage> | undefined;
let owner: Client | undefined;
try {
  await new Promise<void>((resolve) => service.listen(0, '127.0.0.1', resolve));
  await admin.connect();
  const database = await create('staging');
  const { migrateDatabase } = await import('./migrate-database');
  await migrateDatabase(ownerAt(database), appAt(database), 'staging');
  owner = new Client({ connectionString: ownerAt(database) });
  await owner.connect();

  // The portal has no setting for another address of the service, so the programs are given another way out.
  const detour = path.join(folder, 'detour.mjs');
  writeFileSync(
    detour,
    `const real = globalThis.fetch;
globalThis.fetch = (to, how) => real(String(to).replace(/^https:\\/\\/api\\.resend\\.com/, 'http://127.0.0.1:${(service.address() as AddressInfo).port}'), how);`,
  );
  const settings: Record<string, string> = {
    ...template,
    ...opened,
    APP_URL: address,
    DATABASE_URL: appAt(database),
    AUTH_SECRET: randomBytes(32).toString('hex'),
    TRUSTED_PROXIES: '127.0.0.1',
    SITE_PASSWORD: sitePassword,
    EMAIL_MODE: 'resend',
    RESEND_API_KEY: apiKey,
    EMAIL_FROM: `portal@${zone}`,
    TESTER_EMAILS: `${president}, ${secretary}`,
    MEMBERSHIP_ALERT_EMAIL: secretary,
    NODE_OPTIONS: `--import=${pathToFileURL(detour).href}`,
  };
  const knock = (password: string) => ({
    authorization: `Basic ${Buffer.from(`tester:${password}`).toString('base64')}`,
  });
  stage = createStage({
    ...{ root, folder, port, appAt },
    origin: address,
    headers: knock(sitePassword),
  });
  const { site, startApp, startWorker, until, healthy, browser, signIn, end, written } = stage;

  say('# Rehearsal of a staging copy');
  say();
  say(
    'Invented people, on one computer, with the settings of staging. **This is not staging:** no server, no address and no email account exist. The email service was a pretend one that follows the public description of Resend. No email left this computer.',
  );
  say();
  say('## Starting');
  say();
  const refused = startApp(database, { ...settings, SITE_PASSWORD: '' });
  const code = await new Promise((resolve) => refused.once('exit', resolve));
  expectSame(
    'without the password of the site staging does not start',
    [code, /SITE_PASSWORD: is required on staging/.test(written())],
    [1, true],
  );
  const app = startApp(database, settings);
  const worker = startWorker(database, settings);
  await until('The portal starts', 60, healthy);

  say();
  say('## The door');
  say();
  const statusOf = (to: string, headers: Record<string, string> = {}, method = 'GET') =>
    fetch(`${site}${to}`, { headers, method, redirect: 'manual' }).then(({ status }) => status);
  const places = ['/', '/sign-in', '/join', '/events', '/staff', '/style-guide', '/no-such-page'];
  const addresses = ['/api/auth/get-session', '/api/member-list', '/brand/icf-nigeria-318.webp'];
  expectSame(
    'without the password nobody sees a page or an address',
    [
      ...(await Promise.all([...places, ...addresses].map((to) => statusOf(to)))),
      ...(await Promise.all(places.map((to) => statusOf(to, knock('a wrong password'))))),
      ...(await Promise.all(
        ['/api/join', '/api/activate', '/api/webhooks/payments/paystack', '/sign-in'].map((to) =>
          statusOf(to, {}, 'POST'),
        ),
      )),
    ],
    Array(places.length * 2 + addresses.length + 4).fill(401),
  );
  const health = await fetch(`${site}/api/health`);
  expectSame(
    'the health address answers a watcher outside, and says nothing else',
    [health.status, await health.json()],
    [200, { status: 'ok', database: 'ok' }],
  );
  const visitor = browser(1);
  const seen = [];
  for (const to of places) seen.push((await visitor(to)).text);
  expectSame(
    'with it each page says that it is a practice copy with draft rules',
    seen.map((text) => /Practice copy, invented data\./.test(text) && /are drafts/.test(text)),
    places.map(() => true),
  );
  say();

  say('## Email to testers only');
  say();
  loseNext = true;
  const officers = spawn(process.execPath, [path.join(root, 'dist/first-officers.mjs')], {
    cwd: folder,
    env: { ...process.env, ...settings, DATABASE_URL: appAt(database) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const replies = [
    ...['Ada Example', president, 'Bayo Example', secretary],
    ...['Rehearsal, not an approval', 'yes'],
  ];
  // It asks one thing at a time.
  officers.stdout.on('data', (part: Buffer) => {
    if (/: $/.test(part.toString())) officers.stdin.write(`${replies.shift() ?? ''}\n`);
  });
  const set = await new Promise((resolve) => officers.once('close', resolve));
  await until('The first officers get their email', 40, async () => mails().length >= 2);
  expectSame(
    'the first two officers get their email, each once',
    [set, mailTo(president).length, mailTo(secretary).length],
    [0, 1, 1],
  );
  expectSame(
    'it comes from the practice copy, with an address of this staging',
    mails().map((mail) => [
      mail.from,
      new URL(/https:\/\/\S+/.exec(mail.text)![0]).origin === address,
    ]),
    mails().map(() => [`ICF Nigeria Portal practice copy <portal@${zone}>`, true]),
  );
  const states = async () =>
    (
      await owner!.query<{ status: string; reason: string | null; attempts: number }>(
        `select status, last_error as reason, attempts from notification order by attempts desc, created_at`,
      )
    ).rows;
  const joined = await browser(2)('/api/join', { name: 'Chidi Example', email: stranger });
  const known = await browser(3)('/api/join', { name: 'Ada Example', email: president });
  await until(
    'The answer to the stranger is settled',
    40,
    async () => (await states()).filter((one) => one.reason === 'not_a_tester').length > 0,
  );
  expectSame(
    'somebody who is not a tester gets the same answer and no email',
    [joined.status, joined.text === known.text, mailTo(stranger).length],
    [known.status, true, 0],
  );
  await until(
    'A message whose answer was lost is settled',
    150,
    async () => answers.includes(409) && (await states()).every((one) => one.status !== 'queued'),
  );
  const [again] = await states();
  expectSame(
    'a message whose answer was lost is tried again, and does not go twice',
    [
      answers.filter((one) => one === 0).length,
      answers.filter((one) => one === 409).length,
      again!.status,
      again!.attempts,
      mails().filter(
        (mail) => /password/i.test(mail.subject + mail.text) && mail.to[0] === president,
      ).length >= 1,
    ],
    [1, 1, 'sent', 2, true],
  );
  say();

  say('## The first officer, and draft features');
  say();
  const invited = mailTo(president)[0]!;
  const token = new URL(/https:\/\/\S+/.exec(invited.text)![0]).searchParams.get('token');
  const chosen = await browser(4)('/api/auth/reset-password', {
    newPassword: stage.password,
    token,
  });
  const visit = await signIn(5, president, true);
  const access = await visit('/staff/access');
  expectSame(
    'the President follows the link, chooses a password, adds a code and opens Staff access',
    [chosen.status, access.status, access.text.includes('Bayo Example')],
    [200, 200, true],
  );
  const events = await visitor('/events');
  const join = await visitor('/join');
  expectSame(
    'events and applications are open for a test',
    [events, join].map(({ status, text }) => [status, /not open (here )?yet/i.test(text)]),
    [
      [200, false],
      [200, false],
    ],
  );
  await end(app);
  await end(worker);
  const live = startWorker(database, {
    ...settings,
    ...{ APP_ENV: 'production', SITE_PASSWORD: '', TESTER_EMAILS: '' },
  });
  const liveCode = await new Promise((resolve) => live.once('exit', resolve));
  const named = [...Object.keys(opened), 'EMAIL_MODE'].filter(
    (name) => !new RegExp(`- ${name}: `).test(written()),
  );
  expectSame(
    'the same settings in production are refused, each by name',
    // Applications are refused there for the services that are missing.
    [liveCode, named],
    [1, ['APPLICATIONS_MODE']],
  );
  const secrets = [zone, sitePassword, apiKey, 'Example', stage.password];
  expectSame(
    'no address, name, password or key is in what the programs wrote',
    secrets.filter((one) => written().includes(one)),
    [],
  );
  say();
  if (failures.length) say('**The rehearsal failed.** See above.');
  if (reportFile) writeFileSync(reportFile, `${lines.join('\n')}\n`);
} finally {
  await stage?.endAll();
  service.closeAllConnections();
  service.close();
  await owner?.end();
  await dropAll();
  rmSync(folder, { recursive: true, force: true });
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
