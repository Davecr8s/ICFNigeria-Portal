import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createRecord, letters, signInAs } from './accounts';

const path = '/staff/finance/history';
test.use({ actionTimeout: 15_000 });
const showing = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name, exact: false }).first()).toBeVisible({
    timeout: 30_000,
  });
const amount = (page: Page, name: string) =>
  page
    .locator('dl > div')
    .filter({ has: page.getByText(name, { exact: true }) })
    .getByRole('definition');

/** Sends a file, opens it and waits for its columns. */
async function add(page: Page, source: string, version: string, text: string) {
  await page.goto(path);
  await page.getByLabel('What the file is').selectOption(source);
  await page.getByLabel('Version').fill(version);
  await page.getByLabel('Date of the file').fill('2026-12-20');
  await page
    .getByLabel('File to check')
    .setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: 'Send file' }).click();
  await expect(page.getByText('Received. Open it below')).toBeVisible();
  await page.getByRole('row').filter({ hasText: version }).getByRole('link').click();
  await showing(page, 'Which column is which?');
  return /IMP-[A-Z0-9-]+/.exec(page.url())![0];
}
async function check(page: Page, rows: string, total: string) {
  await page.getByLabel('Order of day and month').selectOption('dmy');
  await page.getByLabel('Rows in NGN').fill(rows);
  await page.getByLabel('Total in NGN').fill(total);
  await page.getByRole('button', { name: 'Check the file' }).click();
  await showing(page, 'Totals:');
}

test('Finance prepares earlier payments, Membership names a person, the Finance Director approves', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  const support = await (await browser.newContext()).newPage();
  const membership = await (await browser.newContext()).newPage();
  await signInAs(support.request, 'finance_support');
  await signInAs(membership.request, 'membership_director');
  await signInAs(page.request, 'finance_director');
  const id = letters();
  const known = await createRecord(`Known ${id}`);
  const named = await createRecord(`Named ${id}`);
  await support.goto(path);
  // Only the files of this workspace can be chosen.
  await expect(support.getByLabel('Status')).toContainText('Earlier payments');
  await expect(support.getByLabel('Status')).not.toContainText('Chapter Master List');
  const reference = await add(
    support,
    'Earlier payments',
    `History ${id}`,
    [
      'Reference,Date,Amount,Currency,Chapter ID,Full Name,Receipt No,Private notes',
      `A-${id},05/02/2025,"10,000.00",NGN,${known.chapterId},Known ${id},R1-${id},do not copy`,
      `B-${id},06/02/2025,"5,000.00",NGN,,Named ${id},,do not copy`,
      `C-${id},07/02/2025,,NGN,${known.chapterId},Known ${id},,do not copy`,
    ].join('\n'),
  );
  await check(support, '3', '20,000.00');
  await expect(support.getByText('It does not agree yet')).toBeVisible();
  await expect(support.getByText('Not copied: Private notes')).toBeVisible();
  await expect(support.getByText('Only the Finance Director can approve')).toBeVisible();

  // Membership says who the person is, and sees no amount.
  await membership.goto(`/staff/membership/imports?item=${reference}&list=duplicate`);
  await expect(membership.getByText('Amounts are for Finance only')).toBeVisible();
  await expect(membership.locator('main')).not.toContainText(/5,000|10,000|20,000/);
  await membership.getByText('Decide about row 3').click();
  const choice = membership.getByLabel('Decision').first();
  await choice.selectOption(`same_person:${named.id}`);
  await membership
    .getByLabel('Reason', { exact: true })
    .first()
    .fill('Known to Membership by this name');
  await membership.getByRole('button', { name: 'Record decision for row 3' }).click();
  await expect(membership.getByText(/Decided|Same person/).first()).toBeVisible();
  // Membership's own page does not open the Finance one.
  await membership.goto(`${path}?item=${reference}`);
  await expect(membership.getByText(reference)).toHaveCount(0);

  // The money must be explained before anyone can approve it.
  await page.goto(`${path}?item=${reference}`);
  await expect(page.getByText('The money does not agree yet. Explain')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and commit' })).toHaveCount(0);
  await page
    .getByLabel('Why it does not agree')
    .fill('One payment has no amount in the old book. Finance will look for its slip.');
  await page.getByRole('button', { name: 'Record the explanation' }).click();
  await expect(page.getByText('It does not agree, and someone explained why')).toBeVisible();
  await page.locator('#approve-reason').fill('Checked against the old receipt book');
  await page.getByRole('button', { name: 'Approve and commit' }).click();
  await expect(page.getByRole('heading', { name: 'After the approval' })).toBeVisible();
  await expect(amount(page, 'Added')).toHaveText('NGN 15,000.00 in 2 rows');

  await page.getByLabel('Reason for the download').fill('For the exception register');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the log' }).click();
  const log = await readFile(await (await download).path(), 'utf8');
  expect(log).toContain('payment_recorded');
  expect(log).toContain('Agrees,No');
  for (const secret of [`Known ${id}`, `Named ${id}`, 'do not copy'])
    expect(log).not.toContain(secret);

  // It is beside the member's account, with the old receipt number, and is not a payment there.
  await page.goto(`/staff/finance/accounts?item=${known.id}`);
  await showing(page, 'Before the portal');
  await expect(page.getByText(`R1-${id}`)).toBeVisible();
});

test('the January register is compared and cannot be approved', async ({ page }) => {
  test.setTimeout(120_000);
  await signInAs(page.request, 'finance_director');
  const id = randomBytes(4).toString('hex');
  const sheet = async (name: string) =>
    (await readFile(`tests/fixtures/migration/register-${name}.csv`, 'utf8')).replace(
      /^(One row|Payments whose)/m,
      `${id} $1`,
    );
  await add(page, 'January register: Renewals', `Renewals ${id}`, await sheet('renewals'));
  await check(page, '4', '40,000.00');
  await expect(page.getByText('The January register is only compared for now')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and commit' })).toHaveCount(0);
  await expect(page.getByText('Rows with only a printed number, not counted: 2')).toBeVisible();
  await page.goto(path);
  await showing(page, 'January register');
  await expect(amount(page, 'Total due')).toHaveText('NGN 40,000.00');
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const wider = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await wider(), `${width}`).toBeLessThanOrEqual(0);
  }
});
