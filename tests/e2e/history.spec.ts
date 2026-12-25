import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { eq, min } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { member, registerRequest } from '../../src/platform/database/schema';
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

test('the January register is added once, after two directors who added no sheet approve it', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const id = randomBytes(4).toString('hex').toUpperCase();
  const as = async (role: Parameters<typeof signInAs>[1], name?: string) => {
    const own = await (await browser.newContext()).newPage();
    return { page: own, person: await signInAs(own.request, role, name) };
  };
  const { page: support } = await as('finance_support');
  const { page: membership } = await as('membership_director');
  const { page: ada, person } = await as('member', `Ada ${id}`);
  await signInAs(page.request, 'finance_director');
  const [record] = await getDatabase().select().from(member).where(eq(member.userId, person.id));
  const other = await createRecord(`Bayo ${id}`);
  // Each run bills a year of its own, long past, so that it can run again on the same database.
  const [last] = await getDatabase()
    .select({ year: min(registerRequest.renewalYear) })
    .from(registerRequest);
  const year = String(Math.min(last?.year ?? 2016, 2016) - 1);

  const renewals = [
    'Renewal reference,Member full name (beneficiary),"Chapter or application ID, if known",Approved tier,Purpose,Amount due (NGN),Confirmed by (Membership),Date confirmed,Amount received (NGN)',
    `REN-${id}-1,Ada ${id},${record!.chapterId},Invented tier,Annual dues,"10,000.00",Checker,01/12/2026,"10,000.00"`,
    `REN-${id}-2,Bayo ${id},${other.chapterId},Invented tier,Annual dues,"10,000.00",Checker,01/12/2026,"6,000.00"`,
  ].join('\n');
  await add(support, 'January register: Renewals', `Renewals ${id}`, renewals);
  await check(support, '2', '20,000.00');
  await expect(support.getByRole('button', { name: 'Approve and commit' })).toHaveCount(0);
  await add(
    support,
    'January register: Payments',
    `Payments ${id}`,
    [
      'Payment number,Date received,Renewal reference,Payer name or company,Amount (NGN),Bank reference,Seen on bank statement?,Checked by (Finance),Came from Unmatched?,"Finance Director approval (name, date)","President approval (name, date)",Receipt number,Counted?',
      `PAY-${id}-1,03/12/2026,REN-${id}-1,Example Ltd,"10,000.00",BK-${id}-1,Yes,Finance One,No,,,R-${id},Yes`,
      `PAY-${id}-2,04/12/2026,REN-${id}-2,Example Ltd,"6,000.00",BK-${id}-2,Yes,Finance One,No,,,,Yes`,
    ].join('\n'),
  );
  await check(support, '2', '16,000.00');
  await add(
    support,
    'January register: Unmatched',
    `Unmatched ${id}`,
    [
      'Item number,Date received,Amount (NGN),Bank reference,Status,Moved to payment number',
      `UNM-${id}-1,05/12/2026,"1,500.00",BK-${id}-3,Open,`,
    ].join('\n'),
  );
  await check(support, '1', '1,500.00');

  // Finance asks, and cannot approve.
  const desk = '/staff/register';
  await support.goto(desk);
  await expect(amount(support, 'Total due').first()).toHaveText('NGN 20,000.00');
  await expect(amount(support, 'Received and counted').first()).toHaveText('NGN 16,000.00');
  await support.getByLabel('Membership year of these dues').fill(year);
  await support.getByLabel('Reason').fill('Both checkers signed the Summary sheet');
  await support.getByRole('button', { name: 'Send to both directors' }).click();
  await showing(support, `Waiting for approval: dues for ${year}`);
  await expect(support.getByLabel('Decision')).toHaveCount(0);

  const approve = async (by: Page) => {
    await by.goto(desk);
    await by.getByLabel('Decision').selectOption('approved');
    await by.getByLabel('Reason').fill('Compared with the signed Summary sheet');
    await by.getByRole('button', { name: 'Record the decision' }).click();
  };
  await approve(membership);
  await expect(
    membership.getByText('You have decided, or somebody', { exact: false }),
  ).toBeVisible();
  // One approval adds nothing.
  await ada.goto('/member/renewal');
  await expect(ada.getByText(`REN-${id}-1`)).toHaveCount(0);
  await approve(page);
  await showing(page, `Added: dues for ${year}`);
  const unsettled = page.getByRole('table', { name: `Dues for ${year} that are not settled: 1` });
  await expect(unsettled).toContainText(`Bayo ${id}`);
  await expect(unsettled).not.toContainText(`Ada ${id}`);
  await expect(page.getByText(`BK-${id}-3`)).toBeVisible();
  await expect(page.getByText('Open. Counts for nobody').first()).toBeVisible();

  // Membership sees who owes, but no person's amount.
  await membership.goto(desk);
  const names = membership.getByRole('table', { name: `Dues for ${year} that are not settled: 1` });
  await expect(names).toContainText(`Bayo ${id}`);
  await expect(names).not.toContainText(/NGN \d|\d\.\d\d/);

  // Ada sees their own record with the old receipt number, and nothing about anyone else.
  await ada.goto('/member/renewal');
  await showing(ada, `Dues for ${year}, recorded before the portal: REN-${id}-1`);
  await expect(ada.getByText(`R-${id}`, { exact: true })).toBeVisible();
  await expect(ada.locator('main')).not.toContainText(`REN-${id}-2`);
  await ada.goto(desk);
  await expect(ada.getByText(`Bayo ${id}`)).toHaveCount(0);

  // The same sheets cannot go in again.
  await support.goto(desk);
  await expect(support.getByRole('button', { name: 'Send to both directors' })).toHaveCount(0);
  await support.goto(path);
  await support.getByLabel('What the file is').selectOption('January register: Renewals');
  await support.getByLabel('Version').fill(`Again ${id}`);
  await support.getByLabel('Date of the file').fill('2026-12-20');
  await support
    .getByLabel('File to check')
    .setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(renewals) });
  await support.getByRole('button', { name: 'Send file' }).click();
  await expect(support.getByText('This exact file is already here')).toBeVisible();
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const wider = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await wider(), `${width}`).toBeLessThanOrEqual(0);
  }
});
