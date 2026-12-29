import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { and, eq } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { auditEvent } from '../../src/platform/database/schema';
import { createRecord, letters, signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A4.1: the super admin sees members, and asks the President to suspend or close. All is invented.
const members = '/admin/dashboard/members';
let problems: string[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
});

const find = (page: Page, name: string, status = '') =>
  openPage(page, `${members}?${new URLSearchParams({ q: name, status })}`);
const views = (id: string) =>
  getDatabase().$count(
    auditEvent,
    and(eq(auditEvent.action, 'member.viewed'), eq(auditEvent.targetId, id)),
  );
async function answer(president: Page, name: string, choice: string) {
  await president.goto('/staff/status');
  const card = president.locator('section').filter({ hasText: name }).first();
  await card.getByLabel('Decision').selectOption(choice);
  await card.getByLabel('Reason', { exact: true }).fill('Seen by the President');
  await card.getByRole('button', { name: 'Record the decision' }).click();
  await expect(card.getByLabel('Decision')).toHaveCount(0);
}
async function ask(page: Page, part: string, submit: string, reason: string) {
  await page.getByText(part, { exact: true }).click();
  await page.getByLabel('Reason').locator('visible=true').fill(reason);
  await page.getByRole('button', { name: submit }).locator('visible=true').click();
  await expect(page.getByRole('heading', { name: 'Waiting for the President' })).toBeVisible();
}

test('the super admin finds a member, asks for a suspension, and the President confirms it', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const theirs = await (await browser.newContext()).newPage();
  const person = await signInAs(theirs.request, 'member', `Ada ${letters()} Example`);
  await signInAs(page.request, 'it_admin');
  await openPage(page, members);
  await page.getByLabel('Search', { exact: true }).fill(person.name);
  await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('row')).toHaveCount(2);
  await shotAt(page, 'a41-list');
  const link = page.getByRole('row').nth(1).getByRole('link');
  // Showing the list, or pointing at a line, opens no record.
  await link.hover();
  await page.waitForLoadState('networkidle');
  const href = (await link.getAttribute('href'))!;
  const id = new URL(href, 'http://localhost').searchParams.get('item')!.toLowerCase();
  expect(await views(id)).toBe(0);

  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(person.name);
  await expect(page.getByRole('main')).toContainText(person.email);
  expect(await views(id)).toBe(1);
  await shotAt(page, 'a41-record');
  await ask(page, 'Suspend this membership', 'Ask for the suspension', 'An invented case');
  await expect(page.getByText('Suspend or close')).toHaveCount(0);
  await shotAt(page, 'a41-waiting');
  // Nothing has changed for the member.
  await theirs.goto('/member/events');
  await expect(theirs.getByRole('heading', { name: 'Learning and events' })).toBeVisible();

  const president = await (await browser.newContext()).newPage();
  await signInAs(president.request, 'president');
  await answer(president, person.name, 'approved');
  await page.reload();
  await expect(page.getByRole('main').locator('dl').first()).toContainText('Suspended');
  await expect(page.getByText('Suspend this membership')).toHaveCount(0);
  await expect(page.getByText('Close this membership')).toBeVisible();
  const response = await theirs.request.get('/member/events', { maxRedirects: 0 });
  expect(response.headers().location).toBe('/no-access?reason=membership');
  expect(problems).toEqual([]);
});

test('a closed membership leaves the list, is still found, and erases nothing', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const name = `Bola ${letters()} Example`;
  const record = await createRecord(name);
  await signInAs(page.request, 'it_admin');
  await find(page, name);
  await page.getByRole('row').nth(1).getByRole('link').click();
  await page.getByText('Close this membership', { exact: true }).click();
  await expect(page.getByText('A closed membership cannot be opened again')).toBeVisible();
  await shotAt(page, 'a41-close');
  await page.getByText('Close this membership', { exact: true }).click();

  // Taken back first, then asked again.
  await ask(page, 'Close this membership', 'Ask to close it', 'Asked too early');
  await page.getByRole('button', { name: 'Withdraw the request' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for the President' })).toHaveCount(0);
  await ask(page, 'Close this membership', 'Ask to close it', 'The person left the country');
  const president = await (await browser.newContext()).newPage();
  await signInAs(president.request, 'president');
  await answer(president, name, 'approved');

  await find(page, name);
  await expect(page.getByText('No matches')).toBeVisible();
  await expect(page.getByText('1 closed record matches this search.')).toBeVisible();
  await page.getByRole('link', { name: 'Show closed records' }).click();
  await page.getByRole('row').nth(1).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  await expect(page.getByRole('main')).toContainText(record.chapterId!);
  await expect(page.getByRole('main')).toContainText('Seen by the President');
  await expect(page.getByText('Close this membership')).toHaveCount(0);
  // The requests stand in the history of changes. Looking at a record does not.
  await openPage(page, '/admin/dashboard/history');
  await expect(page.getByRole('table')).toContainText('Member request: opened');
  await expect(page.getByRole('table')).toContainText('Member request: withdrawn');
  await expect(page.getByRole('table')).not.toContainText('Member: viewed');
  expect(problems).toEqual([]);
});

test('a record fits every screen, and one that does not exist says so', async ({ page }) => {
  const record = await createRecord(`Verylongname${'x'.repeat(60)} ${letters()} Example`);
  await signInAs(page.request, 'it_admin');
  await openPage(page, `${members}?item=${record.id}`);
  await page.getByText('Close this membership', { exact: true }).click();
  await page.waitForLoadState('networkidle');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(over, `${width}`).toBeLessThanOrEqual(0);
  }
  await openPage(page, `${members}?item=nothing`);
  await expect(page.getByText('This record does not exist')).toBeVisible();
});

test('where it is not open, the page says so and shows nobody', async ({ page }) => {
  const record = await createRecord(`Closed ${letters()} Example`);
  await signInAs(page.request, 'it_admin');
  for (const query of ['', `?item=${record.id}`]) {
    await page.goto(`http://localhost:3211${members}${query}`);
    await expect(page.getByText('This part is not open yet')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByText(record.fullName)).toHaveCount(0);
  }
  expect(await views(record.id)).toBe(0);
});
