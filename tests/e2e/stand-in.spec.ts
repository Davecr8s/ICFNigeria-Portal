import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { and, eq, sql } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { application, auditEvent } from '../../src/platform/database/schema';
import { totp } from '../totp';
import { letters, signInAs } from './accounts';
import { apply, finding } from './applications';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A4.2: the super admin sees applications, and approves while the Director is away. All is invented.
const applications = '/admin/dashboard/applications';
const db = getDatabase();
let problems: string[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
});
const views = async (reference: string) => {
  const [row] = await db
    .select({ id: application.id })
    .from(application)
    .where(eq(application.reference, reference));
  return db.$count(
    auditEvent,
    and(eq(auditEvent.action, 'application.viewed'), eq(auditEvent.targetId, row!.id)),
  );
};
const approveButton = (page: Page) => page.getByRole('button', { name: 'Approve the application' });

test('the super admin approves while the Membership Director is away, and the Director is told', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const applicant = await (await browser.newContext()).newPage();
  const directorPage = await (await browser.newContext()).newPage();
  await signInAs(directorPage.request, 'membership_director');
  const name = `Chika ${letters()} Example`;
  const { reference } = await apply(applicant, name, 'PCC');
  const { id, uri } = await signInAs(page.request, 'it_admin');

  await openPage(page, applications);
  await page.getByLabel('Search', { exact: true }).fill(name);
  await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await shotAt(page, 'a42-list');
  await page.getByRole('link', { name: reference }).hover();
  await page.waitForLoadState('networkidle');
  expect(await views(reference)).toBe(0);
  await page.getByRole('link', { name: reference }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  expect(await views(reference)).toBe(1);

  // Nothing to approve before Membership has checked, and no way to the document, its name or the phone.
  await expect(page.getByText('Not ready to approve')).toBeVisible();
  await expect(approveButton(page)).toHaveCount(0);
  const source = await page.content();
  for (const hidden of ['old.pdf', '+44207', 'Phone', 'Birthday', 'Download', '/files/'])
    expect(source, hidden).not.toContain(hidden);
  await directorPage.goto(`/staff/membership?item=${reference}`);
  await finding(directorPage, 'old.pdf', 'Accepted');

  // The password and code were given too long ago. They are asked for here, and the page stays.
  await db.execute(
    sql`update session set reauthenticated_at = now() - interval '11 minutes' where user_id = ${id}`,
  );
  await page.reload();
  await expect(approveButton(page)).toHaveCount(0);
  await shotAt(page, 'a42-confirm');
  await page.getByLabel('Password').fill('not the password');
  await page.getByLabel('Code from your authenticator app').fill('000000');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Those details are not right.').first()).toBeVisible();
  await page.getByLabel('Password').fill(process.env.SEED_PASSWORD!);
  await page.getByLabel('Code from your authenticator app').fill(totp(uri, 1));
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(approveButton(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`item=${reference}`));

  // Without the reason for standing in, the browser itself refuses.
  await page.getByLabel('Why you approve').fill('Meets the rules');
  await approveButton(page).click();
  await expect(page.locator('textarea:invalid')).toHaveCount(1);
  await page.getByLabel('Why the Membership Director cannot decide').fill('On leave this week');

  // A confirmation that runs out while they write loses no word.
  await db.execute(
    sql`update session set reauthenticated_at = now() - interval '11 minutes' where user_id = ${id}`,
  );
  await approveButton(page).click();
  await expect(page.getByText('More than 10 minutes have passed.').first()).toBeVisible();
  await expect(page.getByLabel('Why you approve')).toHaveValue('Meets the rules');
  await db.execute(sql`update session set reauthenticated_at = now() where user_id = ${id}`);
  await shotAt(page, 'a42-record');
  await approveButton(page).click();
  await expect(page.getByRole('main').locator('dl').first()).toContainText('Approved');
  await expect(approveButton(page)).toHaveCount(0);
  await shotAt(page, 'a42-approved');
  await page.getByRole('link', { name: 'Open the member record' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByRole('main').locator('dl').first()).toContainText('Pending');

  // The Director reads the message, and both reasons on the application.
  await directorPage.goto('/account/messages');
  await expect(
    directorPage.getByText('Someone approved an application in your place').first(),
  ).toBeVisible();
  await directorPage.goto(`/staff/membership?item=${reference}`);
  await expect(
    directorPage.getByText(
      'Meets the rules (Standing in for the Membership Director: On leave this week)',
    ),
  ).toBeVisible();
  // The applicant learns the result, and nothing about who or why.
  await applicant.goto('/application');
  await expect(applicant.getByText('Approved').first()).toBeVisible();
  await expect(applicant.getByRole('main')).not.toContainText('Standing in');
  await openPage(page, '/admin/dashboard/history');
  await expect(page.getByRole('table')).toContainText('Application: approved');
  await expect(page.getByRole('table')).not.toContainText('Application: viewed');
  expect(problems).toEqual([]);
});

test('a possible duplicate must be checked, and the page fits every screen', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const name = `Longname${'x'.repeat(50)} ${letters()} Example`;
  const people = await Promise.all([1, 2].map(async () => (await browser.newContext()).newPage()));
  const first = await apply(people[0]!, name, 'none');
  const { reference } = await apply(people[1]!, name, 'none');
  await signInAs(page.request, 'it_admin');
  await openPage(page, `${applications}?item=${reference}`);
  await expect(page.getByRole('link', { name: first.reference })).toBeVisible();
  await page.waitForLoadState('networkidle');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}`).toBeLessThanOrEqual(0);
  }
  await page.getByLabel('Why you approve').fill('Meets the rules');
  await page.getByLabel('Why the Membership Director cannot decide').fill('On leave this week');
  await approveButton(page).click();
  await expect(page.locator('input:invalid')).toHaveCount(1);
  await page.getByRole('checkbox').check();
  await approveButton(page).click();
  await expect(page.getByRole('link', { name: 'Open the member record' })).toBeVisible();
  await openPage(page, `${applications}?item=APP-NONE`);
  await expect(page.getByText('This application does not exist')).toBeVisible();
  expect(problems).toEqual([]);
});

test('where it is not open, the page says so and shows nobody', async ({ page, browser }) => {
  const applicant = await (await browser.newContext()).newPage();
  const name = `Closed ${letters()} Example`;
  const { reference } = await apply(applicant, name, 'none');
  await signInAs(page.request, 'it_admin');
  for (const query of ['', `?item=${reference}`]) {
    await page.goto(`http://localhost:3211${applications}${query}`);
    await expect(page.getByText('This part is not open yet')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByText(name)).toHaveCount(0);
  }
  expect(await views(reference)).toBe(0);
});
