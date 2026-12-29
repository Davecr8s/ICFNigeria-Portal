import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { sql } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { totp } from '../totp';
import { createAccount, signInAs } from './accounts';
import { linkSentTo } from './mail';

const password = process.env.SEED_PASSWORD!;

async function fillSignIn(page: Page, email: string, secret = password) {
  // Each person has their own address, so the sign-in limit stays on and is not reached.
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(secret);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('staff set up two-step verification, then sign in with a code or a backup code', async ({
  page,
}) => {
  const { email } = await createAccount('finance_director');
  await fillSignIn(page, email);
  await page.getByRole('link', { name: 'Set it up now' }).click();
  await page.getByLabel('Your password').fill(password);
  await page.getByRole('button', { name: 'Set up two-step verification' }).click();
  await expect(page.getByRole('img', { name: 'QR code' })).toBeVisible();
  await page.getByText('Type this key instead').click();
  const key = (await page.locator('details p').innerText()).replaceAll(' ', '');
  const uri = `otpauth://totp/x?secret=${key}`;
  await page.getByLabel('Code from the app').fill(totp(uri));
  await page.getByRole('button', { name: 'Turn it on' }).click();
  await expect(page.getByText('Two-step verification is on')).toBeVisible();
  const codes = await page.getByRole('status').getByRole('listitem').allInnerTexts();
  expect(codes).toHaveLength(10);
  await page.getByRole('link', { name: 'I have saved my backup codes' }).click();
  await expect(page).toHaveURL(/\/staff$/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await fillSignIn(page, email);
  await page.getByLabel('Code from your authenticator app').fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'not right' })).toBeVisible();
  await page.getByLabel('Code from your authenticator app').fill(totp(uri, 1));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/staff$/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await fillSignIn(page, email);
  // Said at both steps, because a person without a phone may never open the second.
  const lost = page.getByText(
    'Lost both your phone and your backup codes? Members: contact Membership. Staff and Board: ask the President or Secretary for a reset.',
  );
  await expect(lost).toBeVisible();
  await page.getByRole('button', { name: 'Use a backup code instead' }).click();
  await expect(lost).toBeVisible();
  await page.getByLabel('Backup code').fill(codes[0]!);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/staff$/);
});

test('a forgotten password is replaced by email link, once', async ({ page }) => {
  const { email } = await createAccount('member');
  await page.goto('/sign-in');
  await page.getByRole('link', { name: /forgot/i }).click();
  await expect(page.getByRole('heading', { name: 'Forgotten your password?' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();

  const link = await linkSentTo(email);
  const next = 'another-synthetic-password';
  for (const attempt of ['first', 'second']) {
    await page.goto(link);
    await page.getByLabel('New password', { exact: true }).fill(next);
    await page.getByLabel('New password again').fill(next);
    await page.getByRole('button', { name: 'Save the password' }).click();
    await expect(
      page.getByText(attempt === 'first' ? 'has been changed' : 'was used already'),
    ).toBeVisible();
  }
  await fillSignIn(page, email, next);
  await expect(page).toHaveURL(/\/member$/);
});

test('an email address is confirmed by link', async ({ page }) => {
  const { id, email } = await createAccount('member');
  await getDatabase().execute(sql`update "user" set email_verified = false where id = ${id}`);
  await fillSignIn(page, email);
  await expect(
    page.getByRole('alert').filter({ hasText: 'Confirm your email address first' }),
  ).toBeVisible();
  await page.goto(await linkSentTo(email));
  await expect(page).toHaveURL(/\/verify-email\?confirmed=1$/);
  await fillSignIn(page, email);
  await expect(page).toHaveURL(/\/member$/);
});

test('a person ends their other session and changes their password', async ({ page, browser }) => {
  const { email } = await signInAs(page.request, 'member');
  const other = await browser.newPage();
  await fillSignIn(other, email);
  await expect(other).toHaveURL(/\/member$/);

  await page.goto('/account/security');
  await expect(page.getByText('This browser')).toHaveCount(1);
  await page.getByRole('button', { name: 'End session', exact: true }).click();
  // Shown only while the list holds another session. The button itself changes its text while it works.
  await expect(page.getByRole('button', { name: 'End all other sessions' })).toBeHidden();
  await other.goto('/member');
  await expect(other).toHaveURL(/\/sign-in$/);

  await page.getByLabel('Current password').fill(password);
  await page.getByLabel('New password', { exact: true }).fill('another-synthetic-password');
  await page.getByLabel('New password again').fill('another-synthetic-password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('status').filter({ hasText: /changed/i })).toBeVisible();
  await page.goto('/member');
  await expect(page).toHaveURL(/\/member$/);
  await other.close();
});

test('two officers give access, one removes it, and the open browser is refused', async ({
  page,
  browser,
}) => {
  const [presidentPage, staffPage, memberPage] = await Promise.all([
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
  ]);
  await signInAs(page.request, 'secretary');
  await signInAs(presidentPage.request, 'president');
  const name = `Leaving Example ${Date.now()}`;
  await signInAs(staffPage.request, 'education_director', name);
  await signInAs(memberPage.request, 'member');

  const applicant = `new-${Date.now()}`;
  await page.goto('/staff/access');
  await page.getByLabel('Name').fill(applicant);
  await page.getByLabel('Email').fill(`${applicant}@example.test`);
  await page.getByLabel('Role').selectOption('Finance Director');
  const ask = page.getByRole('button', { name: 'Send for approval' });
  await page.locator('#reason-new').fill('Board decision');
  const sent = page.waitForRequest((request) => 'next-action' in request.headers());
  await ask.click();
  const waiting = (view: Page) =>
    view.getByRole('listitem').filter({ hasText: `${applicant}: Finance Director` });
  await expect(waiting(page)).toContainText('Waiting for the other officer');

  // The same server action, sent directly by a member and by a visitor, does nothing.
  const action = await sent;
  const visitor = await browser.newContext();
  for (const request of [memberPage.request, visitor.request]) {
    const response = await request.post('/staff/access', {
      headers: {
        'next-action': action.headers()['next-action']!,
        'content-type': action.headers()['content-type']!,
        origin: process.env.APP_URL!,
      },
      data: action.postDataBuffer()!.toString('latin1').replaceAll(applicant, 'attacker'),
      maxRedirects: 0,
    });
    expect(response.headers()['x-action-redirect']).toMatch(/^\/(no-access|sign-in)/);
  }
  const { rows } = await getDatabase().execute(
    sql`select 1 from access_request where target_email like 'attacker%'`,
  );
  expect(rows).toEqual([]);

  await presidentPage.goto('/staff/access');
  const request = waiting(presidentPage);
  await request.getByLabel('Decision').selectOption('Approve');
  await request.getByLabel('Reason').fill('Checked the minute');
  await request.getByRole('button', { name: 'Record decision' }).click();
  await expect(waiting(presidentPage)).toContainText('Two-step not set up');
  expect(await linkSentTo(`${applicant}@example.test`)).toContain('/reset-password?token=');

  await staffPage.goto('/staff/education');
  await expect(staffPage).toHaveURL(/\/staff\/education$/);
  await page.reload();
  const person = page.getByRole('listitem').filter({ hasText: `${name}: Education Director` });
  await person.getByText('Remove access').click();
  await person.getByLabel('Reason').first().fill('Left the team');
  await person.getByRole('button', { name: 'Remove now' }).click();
  await expect(person).toContainText('Waiting for the other officer');
  await staffPage.reload();
  await expect(staffPage).toHaveURL(/\/sign-in$/);

  await presidentPage.goto('/staff/audit?action=role.revoked');
  await expect(presidentPage.getByRole('table')).toContainText('Left the team');
  await visitor.close();
  for (const opened of [presidentPage, staffPage, memberPage]) await opened.close();
});

test('the super admin approves a new President that the Secretary asked for', async ({
  page,
  browser,
}) => {
  const adminPage = await browser.newPage();
  await signInAs(page.request, 'secretary');
  await signInAs(adminPage.request, 'it_admin');
  const name = `Incoming Example ${Date.now()}`;
  await page.goto('/staff/access');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(`incoming-${Date.now()}@example.test`);
  await page.getByLabel('Role').selectOption('President');
  await page.locator('#reason-new').fill('Election result');
  await page.getByRole('button', { name: 'Send for approval' }).click();
  const item = (view: Page) => view.getByRole('listitem').filter({ hasText: `${name}: President` });
  await expect(item(page)).toContainText('Waiting for the super admin');

  await adminPage.goto('/staff/access');
  await expect(adminPage.getByRole('button', { name: 'Send for approval' })).toBeHidden();
  await expect(adminPage.getByText('Remove access', { exact: true })).toBeHidden();
  await item(adminPage).getByLabel('Decision').selectOption('Approve');
  await item(adminPage).getByLabel('Reason').fill('Checked the result');
  await item(adminPage).getByRole('button', { name: 'Record decision' }).click();
  await expect(item(adminPage)).toContainText('Two-step not set up');
  await adminPage.close();
});

test('an old confirmation must be renewed before a decision', async ({ page }) => {
  const { id, uri } = await signInAs(page.request, 'secretary');
  await getDatabase().execute(
    sql`update session set reauthenticated_at = now() - interval '11 minutes' where user_id = ${id}`,
  );
  await page.goto('/staff/access');
  await expect(page.getByRole('button', { name: 'Send for approval' })).toBeHidden();
  await page.getByRole('link', { name: 'Confirm', exact: true }).click();
  await page.getByLabel('Password').fill(password);
  await page.getByLabel('Code from your authenticator app').fill(totp(uri, 1));
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page).toHaveURL(/\/staff\/access$/);
  await expect(page.getByRole('button', { name: 'Send for approval' })).toBeVisible();
});

test('blocked sign-in endpoints do not exist, and cookies are protected', async ({ request }) => {
  const headers = { origin: process.env.APP_URL! };
  for (const path of [
    'sign-up/email',
    'two-factor/disable',
    'two-factor/get-totp-uri',
    'update-user',
    'delete-user',
  ])
    expect((await request.post(`/api/auth/${path}`, { data: {}, headers })).status(), path).toBe(
      404,
    );
  const { email } = await createAccount('member');
  const response = await request.post('/api/auth/sign-in/email', {
    data: { email, password },
    headers: { ...headers, 'x-forwarded-for': '10.200.1.1' },
  });
  const cookies = response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === 'set-cookie')
    .map(({ value }) => value);
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) expect(cookie).toMatch(/HttpOnly.*SameSite=Lax/i);
});

test('the portal and the worker refuse the login that owns the database', () => {
  for (const command of [
    ['node_modules/next/dist/bin/next', 'start', '-p', '3197'],
    ['--import', 'tsx', 'src/worker/index.ts'],
  ]) {
    const owner = process.env.DATABASE_MIGRATION_URL!;
    const result = spawnSync(process.execPath, command, {
      env: { ...process.env, DATABASE_URL: owner },
      encoding: 'utf8',
      timeout: 30_000,
    });
    expect(result.status, command.at(-1)).toBe(1);
    const written = `${result.stdout}${result.stderr}`;
    expect(written).toContain('too many rights');
    expect(written.includes(new URL(owner).password)).toBe(false);
  }
});

test('staging and production refuse a database that holds test accounts', () => {
  const start = (command: string[]) =>
    spawnSync(process.execPath, command, {
      env: {
        ...process.env,
        APP_ENV: 'staging',
        APP_URL: 'https://portal.invalid',
        EMAIL_MODE: 'disabled',
        STORAGE_MODE: 'disabled',
        SCAN_MODE: 'disabled',
        PAYMENTS_MODE: 'disabled',
        APPLICATIONS_MODE: 'closed',
        IMPORTS_MODE: 'closed',
        HISTORY_MODE: 'closed',
        INVITATIONS_MODE: 'closed',
        STATUS_CHANGES_MODE: 'closed',
        MEMBER_OVERSIGHT_MODE: 'closed',
        ENQUIRIES_MODE: 'closed',
        PAGE_VIEWS_MODE: 'closed',
        DIRECTORY_MODE: 'closed',
        INVOICES_MODE: 'closed',
        RENEWALS_MODE: 'closed',
        CORRECTIONS_MODE: 'closed',
        TRANSFERS_MODE: 'closed',
        RECONCILIATION_MODE: 'closed',
        EVENTS_MODE: 'closed',
        ATTENDANCE_MODE: 'closed',
        ELIGIBILITY_MODE: 'closed',
        CERTIFICATES_MODE: 'closed',
        MINUTES_MODE: 'closed',
        HANDOVER_MODE: 'closed',
        NOTICES_MODE: 'closed',
        RESOURCES_MODE: 'closed',
        ZOOM_MODE: 'disabled',
        MEMBERSHIP_ALERT_EMAIL: '',
        SUPPORT_EMAIL: '',
        CONTACT_EMAIL: '',
        TRUSTED_PROXIES: '10.0.0.0/8',
        SITE_PASSWORD: 'invented-site-password',
      },
      encoding: 'utf8',
      timeout: 30_000,
    });
  // The migration also looks for test accounts, but this database belongs to the tests, and that stops it first.
  // `npm run rehearse:operations` tries all three with a database that belongs to staging.
  for (const [reason, command] of [
    ['test account exists', ['node_modules/next/dist/bin/next', 'start', '-p', '3198']],
    ['test account exists', ['--import', 'tsx', 'src/worker/index.ts']],
    ['this database belongs to test', ['--import', 'tsx', 'scripts/migrate.ts']],
  ] as const) {
    const result = start([...command]);
    expect(result.status, command.at(-1)).toBe(1);
    expect(result.stderr).toContain(reason);
  }
});
