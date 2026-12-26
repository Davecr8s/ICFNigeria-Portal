import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member } from '../../src/platform/database/schema';
import { signInAs } from './accounts';
import { approvedFee, card, issue, tag } from './invoices';
import { shot } from './shot';

const db = getDatabase();
const dayOf = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
// Two days back: a provider may count in UTC, so for an hour after midnight in Lagos yesterday is no difference.
const [earlier, today] = [dayOf(-2), dayOf(0)];

/** Sends a CSV file and waits until the worker has checked it. */
async function sendCsv(page: Page, label: RegExp, submit: string, name: string, text: string) {
  await page
    .getByLabel(label)
    .setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: submit }).click();
  const added = card(page, new RegExp(`in ${name}$|of ${name}$`));
  await expect(async () => {
    await page.reload();
    await expect(added.getByRole('button', { name: /^Check and add/ })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 30_000 });
  return added;
}

test('a payment goes from the receipt to the payout, the bank line and the report', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const open = async () => (await browser.newContext()).newPage();
  const [other, finance, president] = [await open(), await open(), await open()];
  const name = `Receipt ${tag()} Example`;
  const person = await signInAs(page.request, 'member', name);
  await signInAs(other.request, 'member');
  await signInAs(finance.request, 'finance_director');
  await signInAs(president.request, 'president');
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const fee = `Invented workshop ${tag()}`;
  await approvedFee(fee);
  const invoice = await issue(finance, record!.id, fee);

  // A company pays online. The receipt is the member's, and says nothing about the bank.
  await page.goto('/member/billing');
  const bill = card(page, `Invoice ${invoice}`);
  await bill.getByLabel('Who is paying?').selectOption('organisation');
  await bill.getByLabel('Name of the payer').fill('Example Company');
  await bill.getByLabel('Email of the payer').fill('accounts@example.test');
  await bill.getByRole('button', { name: 'Pay online' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to pay' })).toBeVisible();
  const reference = new URL(page.url()).searchParams.get('attempt')!;
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: 'The payment succeeds' }).click();
  await expect(page.getByText('Your payment is recorded')).toBeVisible({ timeout: 20_000 });
  await page.goto('/member/billing');
  await bill.getByRole('link', { name: /^RCT-\d+$/ }).click();
  await expect(page.getByRole('heading', { name: 'Receipt', level: 1 })).toBeVisible();
  const receipt = page.getByRole('article');
  for (const words of [
    'Full payment',
    'NGN 2,500.50',
    'Payment confirmed',
    'Example Company',
    name,
    fee,
    invoice,
    'This receipt is not an invoice',
  ])
    await expect(receipt).toContainText(words);
  await expect(receipt).toContainText(/Left to pay after this payment\s*NGN 0\.00/);
  await page.emulateMedia({ media: 'print' });
  await expect(receipt).toBeVisible();
  await shot(page, 'receipt');
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Print/ })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  // Another member learns nothing, not even that it exists. Finance can open it.
  const address = page.url();
  expect((await other.goto(address))!.status()).toBe(404);
  await expect(other.locator('body')).not.toContainText('Example Company');
  await finance.goto(address);
  await expect(finance.getByRole('article')).toContainText(name);

  // The payout report. Totals that the rows do not reach add nothing.
  const payout = `OUT-${tag()}`;
  await finance.goto('/staff/finance/payouts');
  const report = await sendCsv(
    finance,
    /^Payout report/,
    'Send the report',
    `payout-${tag()}.csv`,
    `Reference,Paid on,Kind,Currency,Gross,Fees,Net\n${reference},${earlier},Payment,NGN,2500.50,37.51,2462.99\n`,
  );
  await report.getByLabel('Provider').selectOption('mock');
  await report.getByLabel('Payout reference').fill(payout);
  await report.getByLabel('Day of the payout').fill(earlier!);
  await report.getByLabel('Total before fees').fill('2500.50');
  await report.getByLabel('Total fees').fill('37.51');
  await report.getByLabel('Total paid out').fill('2463');
  await report.getByRole('button', { name: /^Check and add/ }).click();
  await expect(report.getByText('net NGN 2,462.99')).toBeVisible();
  await report.getByLabel('Total paid out').fill('2462.99');
  await report.getByRole('button', { name: /^Check and add/ }).click();
  await expect(report).toHaveCount(0);

  // A bank file with columns of its own. Finance says once which one is which, and sees the result first.
  const account = `Invented ${tag().replace(/\d/g, 'x')}`;
  const file = `bank-${tag()}.csv`;
  await finance.goto('/staff/finance/statements');
  const add = await sendCsv(
    finance,
    /^Bank statement/,
    'Send the statement',
    file,
    `Value date,Details,Movement,Balance\n${earlier},Settlement ${payout},"2,462.99",x\n${earlier},Invented charge,-12.99,y\n`,
  );
  await add.getByRole('link', { name: /^Choose the columns/ }).click();
  await expect(finance.getByRole('heading', { name: /^1\. The columns of/ })).toBeVisible();
  await finance.getByLabel('Account').fill(account);
  await finance.getByLabel('Day', { exact: true }).selectOption('Value date');
  await finance.getByLabel('Description').selectOption('Details');
  await finance.getByLabel(/^One column for both/).selectOption('Movement');
  await finance.getByRole('button', { name: 'Show me the result' }).click();
  await expect(finance.getByRole('row', { name: /Invented charge/ })).toContainText(/-.*12\.99/);
  await finance.getByRole('button', { name: `Use them for ${account}` }).click();
  await expect(
    card(finance, '3. Keep these columns').getByRole('status').filter({ hasText: /\S/ }),
  ).toBeVisible();
  await finance.goto('/staff/finance/statements');
  await add.getByLabel('Account').fill(account);
  await add.getByLabel('First day').fill(earlier!);
  await add.getByLabel('Last day').fill(earlier!);
  await add.getByLabel('Opening balance, in naira').fill('0');
  await add.getByLabel('Closing balance, in naira').fill('2450');
  await add.getByRole('button', { name: /^Check and add/ }).click();
  await expect(add).toHaveCount(0);

  // Confirmed and in the bank are two things: only the bank's own line shows the second.
  const seePayment = () => finance.goto(`/staff/finance/reports?q=${reference}`);
  const line = finance.getByRole('row', { name: new RegExp(name) });
  await seePayment();
  await expect(line).toContainText('In a payout, not agreed with the bank yet');
  await finance.goto(`/staff/finance/payouts?q=${payout}`);
  await finance.getByRole('link', { name: payout }).click();
  const fits = finance.locator('section').filter({ hasText: `Settlement ${payout}` });
  await expect(fits).toContainText('Names this payout');
  await fits.getByRole('button', { name: /^This is the payout/ }).click();
  await expect(card(finance, "The bank's own line")).toContainText(`Settlement ${payout}`);
  await seePayment();
  await expect(line).toContainText('Reached the bank');

  // The report gives another day. Finance explains it, and only the President can accept that.
  await finance.goto(`/staff/finance/payouts?q=${payout}`);
  await finance.getByRole('link', { name: payout }).click();
  await finance.getByRole('link', { name: new RegExp(`: ${reference}$`) }).click();
  const explain = card(finance, 'Explain this difference');
  await explain.getByLabel('Why they differ').fill('The provider reports another day');
  await explain.getByLabel('Evidence').first().fill('Invented page of the provider');
  await explain.getByRole('button', { name: 'Send the explanation' }).click();
  await expect(card(finance, 'Both sides')).toContainText('Waiting for approval');
  await president.goto('/staff/corrections');
  const asked = card(president, `Explained difference: ${reference}`);
  await expect(asked).toContainText('The provider reports another day');
  await asked.getByLabel('Decision').selectOption('approved');
  await asked.getByLabel('Reason').fill('Decided for a browser test');
  await asked.getByRole('button', { name: /^Record the decision/ }).click();
  await expect(asked).toHaveCount(0);
  await finance.reload();
  await expect(card(finance, 'Both sides')).toContainText('Explained');
  await shot(finance, 'difference-explained');

  // The export says the same as the screen and the receipt.
  await seePayment();
  const form = card(finance, 'Download a report');
  await form.getByLabel('First day of the report').fill(today!);
  await form.getByLabel('Last day of the report').fill(today!);
  await form.getByLabel('Reason for the download').fill('Checked in a browser test');
  const started = finance.waitForEvent('download');
  await form.getByRole('button', { name: 'Download the report' }).click();
  const text = await readFile(await (await started).path(), 'utf8');
  const row = text.split('\r\n').find((one) => one.includes(reference))!;
  for (const words of [name, 'Example Company', invoice, '2500.50', '37.51', payout, 'RCT-'])
    expect(row).toContain(words);
  expect(row).toContain('Reached the bank');
  expect(text).not.toContain(person.email);
});
