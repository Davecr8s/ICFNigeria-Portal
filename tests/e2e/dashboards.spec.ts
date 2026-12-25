import { eq } from 'drizzle-orm';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { auditEvent } from '../../src/platform/database/schema';
import { createRecord, letters, signInAs } from './accounts';
import { approvedFee, card, issue, tag } from './invoices';

const phone = { width: 390, height: 844 };
const figure = (page: Page, label: string) =>
  page.getByRole('article').filter({ has: page.getByRole('heading', { name: label }) });
const numberOn = async (page: Page, label: string) => {
  const value = figure(page, label).locator('[data-figure]');
  await expect(value).toBeVisible();
  return Number((await value.innerText()).replaceAll(',', ''));
};

test('on a phone, Finance goes from a figure to the invoices behind it and downloads them', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  const finance = await signInAs(page.request, 'finance_director');
  const fee = `Invented talk ${tag()}`;
  await approvedFee(fee);
  const person = await createRecord(`Owing ${letters()} Example`);
  const invoice = await issue(page, person.id, fee);

  await page.goto('/staff/finance');
  await expect(page.getByText('Invented data. This is not the live portal.')).toBeVisible();
  await figure(page, 'Invoices to pay').getByText('What this counts').click();
  await expect(figure(page, 'Invoices to pay')).toContainText('Finance Director');
  // Other tests add invoices at the same moment, so the list may be longer than the figure was, never shorter.
  const counted = await numberOn(page, 'Invoices to pay');
  await page.getByRole('link', { name: 'Invoices to pay' }).click();
  await expect(page.getByLabel('Status')).toHaveValue('To pay');
  const caption = await page.getByText(/^Invoices: \d+ results?$/).innerText();
  expect(Number(caption.match(/\d+/)![0])).toBeGreaterThanOrEqual(counted);

  // Searched words narrow the screen, not the file. The page says so, and the record does not hold them.
  await page.getByLabel('Search').fill(person.fullName);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Invoices: 1 result')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: invoice })).toContainText(person.fullName);
  const download = card(page, 'Download these invoices');
  await expect(download).toContainText('Status in the file: To pay.');
  await expect(download).toContainText('Your search words do not make the file smaller.');
  await download.getByLabel('Reason for the download').fill('To call people who owe');
  const file = page.waitForEvent('download');
  await download.getByRole('button', { name: 'Download the file' }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toMatch(/^invoices-\d{4}-\d\d-\d\d\.csv$/);
  expect(await readFile(await saved.path(), 'utf8')).toContain(`${invoice},${person.fullName}`);
  const [event] = await getDatabase()
    .select()
    .from(auditEvent)
    .where(eq(auditEvent.actorId, finance.id))
    .then((rows) => rows.filter((row) => row.action === 'export.created'));
  expect(event).toMatchObject({ reason: 'To call people who owe', metadata: { status: 'To pay' } });
  expect(JSON.stringify([event!.reason, event!.targetId, event!.metadata])).not.toContain(
    person.fullName,
  );
});

test('on a phone, Membership finds an incomplete profile, and Support is offered no file', async ({
  page,
  browser,
}) => {
  await page.setViewportSize(phone);
  await signInAs(page.request, 'membership_support');
  const person = await createRecord(`Incomplete ${letters()} Example`);
  await page.goto('/staff/membership');
  expect(await numberOn(page, 'Profiles not complete')).toBeGreaterThan(0);
  await expect(page.getByRole('main')).not.toContainText('NGN');
  await page.getByRole('link', { name: 'Profiles not complete' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible();
  await expect(page.getByLabel('Status')).toHaveValue('Profile not complete');
  await page.getByLabel('Search').fill(person.fullName);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Members: 1 result')).toBeVisible();
  await expect(page.getByRole('button', { name: /Download/ })).toHaveCount(0);

  const director = await browser.newPage({ viewport: phone });
  await signInAs(director.request, 'membership_director');
  await director.goto('/staff/membership/members?status=Active');
  const box = card(director, 'Download the member list');
  await box.getByLabel('Reason for the download').fill('Browser test of the list');
  const file = director.waitForEvent('download');
  await box.getByRole('button', { name: 'Download the file' }).click();
  const text = await readFile(await (await file).path(), 'utf8');
  expect(text).toContain(person.fullName);
  expect(text).not.toContain('@');
  await director.close();
});

test('the President sees what waits, and the Board chooses a period', async ({ page, browser }) => {
  await signInAs(page.request, 'president');
  await page.goto('/staff');
  await expect(page.getByRole('heading', { name: 'Waiting for a decision' })).toBeVisible();
  await numberOn(page, 'Bank transfers to approve');
  await page.getByRole('link', { name: 'Bank transfers to approve' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Transfer approvals' })).toBeVisible();

  const board = await browser.newPage({ viewport: phone });
  await signInAs(board.request, 'board_member');
  await board.goto('/board');
  await board.getByLabel('First day').fill('2001-01-01');
  await board.getByLabel('Last day').fill('2001-01-31');
  await board.getByRole('button', { name: 'Show' }).click();
  const money = figure(board, 'Money received');
  await expect(money).toContainText('None');
  await money.getByText('What this counts').click();
  await expect(money).toContainText('1 Jan 2001 to 31 Jan 2001');
  await board.goto('/board?from=2001-01-01&to=2009-01-01');
  await expect(board.getByText('at most a year apart')).toBeVisible();
  await board.getByRole('link', { name: 'Measures' }).click();
  await expect(board.getByRole('heading', { level: 1, name: 'Measures' })).toBeVisible();
  await expect(board.getByText('Not agreed yet').first()).toBeVisible();
  await board.close();
});
