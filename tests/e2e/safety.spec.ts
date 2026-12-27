import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIResponse, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { accessTo, protectedRoutes } from '../../src/app/routes';
import { getDatabase } from '../../src/platform/database/client';
import { account, member, memberProfile, session } from '../../src/platform/database/schema';
import { grants, type Permission } from '../../src/platform/permissions/policy';
import type { Role } from '../../src/platform/permissions/roles';
import { createRecord, letters, signInAs } from './accounts';

// Playbook step P34, as far as one computer can show it. Everything here is invented.
const db = getDatabase();
const ownSite = process.env.APP_URL!;
const otherSite = 'https://attacker.example';
/** Words of the server that a person should never see. */
const inside =
  /node_modules|at \w+ \(|webpack|drizzle|\bselect\b.+\bfrom\b|syntax error|ECONN|postgres/i;
const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((file) =>
    path.join(folder, file).replaceAll('\\', '/'),
  );

test('no address that changes something accepts a request from another website', async ({
  page,
}) => {
  await signInAs(page.request, 'president');
  const changing = filesIn('src/app/api')
    .filter((file) => file.endsWith('route.ts'))
    .filter((file) =>
      /export (async )?function (POST|PUT|PATCH|DELETE)/.test(readFileSync(file, 'utf8')),
    )
    .map((file) => file.replace('src/app', '').replace('/route.ts', ''))
    // Its proof is the signature of the provider, which no website can make.
    .filter((address) => address !== '/api/webhooks/payments');
  expect(changing.length).toBeGreaterThanOrEqual(8);
  for (const address of changing)
    for (const origin of [otherSite, 'null', `${ownSite}.attacker.example`]) {
      const answer = await page.request.post(address, {
        headers: { origin },
        form: { reason: 'Forged' },
      });
      expect(answer.status(), `${address} from ${origin}`).toBe(403);
    }
  const signOut = await page.request.post('/api/auth/sign-out', {
    headers: { origin: otherSite },
    data: {},
  });
  expect(signOut.status()).toBe(403);
  await page.goto('/staff');
  await expect(page).toHaveURL(/\/staff$/);
});

test('a form of the portal, sent from another website, changes nothing', async ({ page }) => {
  const person = await signInAs(page.request, 'member', `Forged ${letters()} Example`);
  const held = async () =>
    (
      await db
        .select({ phone: memberProfile.phone })
        .from(memberProfile)
        .innerJoin(member, eq(member.id, memberProfile.memberId))
        .where(eq(member.userId, person.id))
    )[0]?.phone ?? null;
  await page.goto('/member/profile');
  await page.getByLabel('Phone').first().fill('+234 800 000 0001');
  const sent = page.waitForRequest((request) => 'next-action' in request.headers());
  await page.route('**/member/profile', (route) =>
    route.request().method() === 'POST' ? route.abort() : route.continue(),
  );
  await page.getByLabel('Phone').first().press('Enter');
  const real = await sent;
  const headers = await real.allHeaders();
  const replay = (origin: string) =>
    page.request.post('/member/profile', {
      data: real.postDataBuffer()!,
      headers: {
        'content-type': headers['content-type']!,
        'next-action': headers['next-action']!,
        accept: 'text/x-component',
        origin,
      },
    });
  const forged = await replay(otherSite);
  expect(forged.status()).toBeGreaterThanOrEqual(400);
  expect(await forged.text()).not.toMatch(inside);
  expect(await held()).toBeNull();
  // The same request from the portal itself works, so the origin is what stopped it.
  expect((await replay(ownSite)).status()).toBe(200);
  expect(await held()).toContain('0001');
});

test('the code sent to browsers holds no secret and no server code', async ({ request }) => {
  const files = filesIn('.next/static').filter((file) => /\.(js|css|json|txt)$/.test(file));
  expect(files.length).toBeGreaterThan(5);
  const { AUTH_SECRET, DATABASE_URL, DATABASE_MIGRATION_URL, PAYMENTS_WEBHOOK_SECRET } =
    process.env;
  const secrets = [
    AUTH_SECRET,
    PAYMENTS_WEBHOOK_SECRET,
    ...[DATABASE_URL, DATABASE_MIGRATION_URL].flatMap((url) => [url, new URL(url!).password]),
  ].filter((one): one is string => Boolean(one));
  expect(secrets.length).toBeGreaterThanOrEqual(5);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    // The sign-in library names its own setting, but never holds a value. Not printed when it fails, so that a secret does not reach the log.
    expect(
      secrets.some((secret) => text.includes(secret)),
      file,
    ).toBe(false);
    expect(text, file).not.toMatch(/DATABASE_URL|WEBHOOK_SECRET|SECRET_KEY|pgboss|sk_(test|live)_/);
  }
  expect(filesIn('.next/static').filter((file) => file.endsWith('.map'))).toEqual([]);
  for (const address of [
    '/.env',
    '/.env.local',
    '/package.json',
    '/.git/config',
    '/docs/security.md',
  ])
    expect((await request.get(address)).status(), address).toBe(404);
});

const strange = [
  "' or 1=1 --",
  '"><img src=x onerror=window.hurt=1>',
  '%',
  '-1',
  '999999999999999999999',
  '../../etc/passwd',
  '\ud83d\ude00'.repeat(50),
];
const names = [
  'q',
  'status',
  'item',
  'page',
  'member',
  'attempt',
  'person',
  'kind',
  'from',
  'year',
];
async function expectCalm(page: Page, address: string) {
  const answer = await page.goto(address);
  expect(answer!.status(), address).toBeLessThan(500);
  await expect(page.getByRole('heading', { level: 1 }), address).toBeVisible();
  await expect(page.getByText('Something went wrong'), address).toHaveCount(0);
  expect(await page.evaluate(() => 'hurt' in window), address).toBe(false);
}
for (const role of <Role[]>[
  'member',
  'applicant',
  'membership_director',
  'finance_director',
  'president',
  'it_admin',
]) {
  test(`strange addresses never break a page of ${role}`, async ({ page }) => {
    test.setTimeout(180_000);
    await signInAs(page.request, role);
    const open = protectedRoutes.filter((route) =>
      accessTo(route.path).some((one: Permission) => grants[role].includes(one)),
    );
    expect(open.length).toBeGreaterThan(0);
    for (const route of open) {
      expect((await page.request.get(`${route.path}?q=%00&item=%00`)).status(), route.path).toBe(
        400,
      );
      // One value in every place at once, then the same name twice.
      for (const value of strange)
        await expectCalm(
          page,
          `${route.path}?${names.map((name) => `${name}=${encodeURIComponent(value)}`).join('&')}`,
        );
      await expectCalm(
        page,
        `${route.path}?${names.map((name) => `${name}=a&${name}=b`).join('&')}`,
      );
    }
  });
}

test('words that look like code stay words', async ({ page }) => {
  await signInAs(page.request, 'membership_director');
  const name = `<img src=x onerror=window.hurt=1> ${letters()} Example`;
  await createRecord(name);
  await page.goto(`/staff/membership/members?q=${encodeURIComponent(name)}`);
  await expect(page.getByText(name).first()).toBeVisible();
  expect(await page.evaluate(() => 'hurt' in window)).toBe(false);
  await expect(page.locator('main img[src="x"]')).toHaveCount(0);
});

test('every page has its script protection, also when it is fetched ahead', async ({ request }) => {
  for (const headers of [{}, { purpose: 'prefetch' }, { 'next-router-prefetch': '1' }] as Record<
    string,
    string
  >[])
    for (const address of ['/', '/sign-in', '/events', '/nothing-here']) {
      const answer = await request.get(address, { headers });
      const policy = answer.headers()['content-security-policy'];
      expect(policy, address).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
      expect(policy, address).not.toContain('unsafe');
    }
});

test('damaged requests get a short answer without details of the server', async ({ page }) => {
  await signInAs(page.request, 'finance_director');
  const headers = { origin: ownSite };
  const type = 'application/json';
  const answers: [string, APIResponse][] = [];
  for (const address of ['/api/join', '/api/activate', '/api/email-change'])
    for (const data of ['{', '[]', 'null', '{"email":{"$ne":1}}'])
      answers.push([
        address,
        await page.request.post(address, { headers: { ...headers, 'content-type': type }, data }),
      ]);
  for (const address of [
    '/api/files',
    '/api/finance-reports',
    '/api/education-reports',
    '/api/decision-register',
    '/api/imports',
    '/api/renewals',
    '/api/member-list',
  ])
    for (const data of ['{', 'x'.repeat(5000)])
      answers.push([
        address,
        await page.request.post(address, {
          headers: { ...headers, 'content-type': 'multipart/form-data; boundary=x' },
          data,
          maxRedirects: 0,
        }),
      ]);
  for (const address of [
    '/api/files/%00',
    '/api/files/x?until=x',
    '/api/photo/%00',
    '/api/photo/..%2f..%2f',
    '/api/auth/nothing',
  ])
    answers.push([address, await page.request.get(address)]);
  answers.push([
    'unknown action',
    await page.request.post('/account/security', {
      headers: { ...headers, 'next-action': 'a'.repeat(42), 'content-type': 'text/plain' },
      data: '[]',
    }),
  ]);
  for (const [address, answer] of answers) {
    expect(answer.status(), address).not.toBe(500);
    if (answer.headers()['content-type']?.includes('html')) continue;
    const text = await answer.text();
    expect(text, address).not.toMatch(inside);
    expect(text.length, address).toBeLessThan(300);
  }
});

test('private pages are not kept by browsers, and hold no password or session', async ({
  page,
}) => {
  const person = await signInAs(page.request, 'member');
  const cookies = (await page.context().cookies()).filter((one) => one.name.startsWith('icf'));
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies)
    expect([cookie.httpOnly, cookie.sameSite, cookie.path], cookie.name).toEqual([
      true,
      'Lax',
      '/',
    ]);
  const [kept] = await db.select().from(session).where(eq(session.userId, person.id));
  const [login] = await db.select().from(account).where(eq(account.userId, person.id));
  for (const address of ['/member', '/member/profile', '/account/security', '/account/messages']) {
    const answer = await page.request.get(address);
    expect(answer.headers()['cache-control'], address).toContain('no-store');
    const text = await answer.text();
    expect(text.includes(kept!.token), address).toBe(false);
    expect(text.includes(login!.password!), address).toBe(false);
  }
});
