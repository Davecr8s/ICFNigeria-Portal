import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member } from '../../src/platform/database/schema';
import { pdf } from '../sample-files';
import { signInAs } from './accounts';
import { approvedFee, card, issue, tag } from './invoices';
import { shot } from './shot';

const db = getDatabase();
const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
  new Date(Date.now() - 86_400_000),
);

test('one company transfer for two members goes from the statement to two receipts', async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const open = async () => (await browser.newContext()).newPage();
  const [other, support, finance, president] = [
    await open(),
    await open(),
    await open(),
    await open(),
  ];
  const people = [];
  for (const [at, one] of [page, other].entries()) {
    const name = `Beneficiary ${tag()} Example`;
    const { id } = await signInAs(one.request, 'member', name);
    const [record] = await db.select().from(member).where(eq(member.userId, id));
    people[at] = { name, record: record!.id };
  }
  await signInAs(support.request, 'finance_support');
  await signInAs(finance.request, 'finance_director');
  await signInAs(president.request, 'president');
  const fee = `Invented workshop ${tag()}`;
  await approvedFee(fee);
  const invoices = [];
  for (const { record } of people) invoices.push(await issue(finance, record, fee));
  const [first, second] = invoices as [string, string];
  const reference = `REF-${tag()}`;
  const company = `Example Company ${tag()}`;

  // The statement: balances that do not agree add nothing.
  const file = `statement-${tag()}.csv`;
  await support.goto('/staff/finance/statements');
  await support.getByLabel(/^Bank statement/).setInputFiles({
    name: file,
    mimeType: 'text/csv',
    buffer: Buffer.from(
      `Date,Description,Reference,Money in,Money out\n${yesterday},Transfer ${company},${reference},"5,001.00",\n${yesterday},Bank charge,,,1.00\n`,
    ),
  });
  await support.getByRole('button', { name: 'Send the statement' }).click();
  await expect(support.getByText('Received. It is being checked.')).toBeVisible();
  const add = card(support, `2. Add the lines of ${file}`);
  await expect(async () => {
    await support.reload();
    await expect(add.getByLabel('Account')).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  const send = async (closing: string) => {
    await add.getByLabel('Account').fill(`Invented ${tag().replace(/\d/g, 'x')}`);
    await add.getByLabel('First day').fill(yesterday);
    await add.getByLabel('Last day').fill(yesterday);
    await add.getByLabel('Opening balance, in naira').fill('0');
    await add.getByLabel('Closing balance, in naira').fill(closing);
    await add.getByRole('button', { name: /^Check and add/ }).click();
  };
  await send('5001');
  await expect(add.getByText('the lines lead to NGN 5,000.00')).toBeVisible();
  await send('5000');
  await expect(add).toHaveCount(0);

  // Evidence, with its own number.
  await support.goto('/staff/finance/evidence');
  const document = card(support, 'Add a document');
  await document.getByLabel('Kind').selectOption('payer_letter');
  await document.getByLabel('Payer in the document').fill(company);
  await document.getByLabel('Amount in the document, in naira').fill('5001');
  await document.getByLabel('Day in the document').fill(yesterday);
  await document.locator('input[type=file]').setInputFiles({
    name: 'letter.pdf',
    mimeType: 'application/pdf',
    buffer: pdf(`/Example(${randomUUID()})`),
  });
  await document.getByRole('button', { name: 'Add this document' }).click();
  await expect(document.getByText('Added with its own number')).toBeVisible();
  await expect(async () => {
    await support.reload();
    await expect(support.getByRole('row', { name: new RegExp(company) })).toContainText(
      'Download',
      {
        timeout: 1_000,
      },
    );
  }).toPass({ timeout: 30_000 });

  // The transfer waits unallocated. A split that does not add up is refused, and what was typed stays.
  const openTransfer = async (who: Page) => {
    await who.goto(`/staff/finance/transfers?q=${reference}`);
    await who.getByRole('link', { name: reference }).click();
  };
  await openTransfer(support);
  await expect(card(support, "The bank's own line")).toContainText('Unallocated');
  const address = support.url();
  const proposal = card(support, /^Propose/);
  const propose = async (bills: string[], amounts: string[]) => {
    await support.goto(address);
    for (const bill of bills) {
      await support.getByLabel('Invoice number, member, Chapter ID or payer').fill(bill);
      await support.getByRole('button', { name: 'Find' }).click();
      await support.getByRole('link', { name: `Add ${bill}` }).click();
      await expect(proposal.getByLabel(`Share for ${bill}, in naira`)).toBeVisible();
    }
    for (const [at, bill] of bills.entries())
      await proposal.getByLabel(`Share for ${bill}, in naira`).fill(amounts[at]!);
    await proposal.getByLabel('Who paid').selectOption('organisation');
    await proposal.getByLabel('Name of the payer').fill(company);
    await proposal.getByRole('checkbox', { name: new RegExp(company) }).check();
    await proposal.getByLabel('How the evidence shows it').fill('The letter names both invoices');
    await proposal.getByLabel('Reason').fill('Prepared for a browser test');
    await proposal.getByRole('button', { name: 'Send for both approvals' }).click();
  };
  await propose([first, second], ['2500.50', '2500']);
  await expect(proposal.getByText('NGN 0.50 is still without a place')).toBeVisible();
  await expect(proposal.getByLabel(`Share for ${second}, in naira`)).toHaveValue('2500');
  await proposal.getByLabel(`Share for ${second}, in naira`).fill('2500.50');
  await proposal.getByRole('button', { name: 'Send for both approvals' }).click();
  await expect(card(support, 'Proposal, version 1')).toContainText('Waiting for approval');

  const decide = async (who: Page, version: number, decision: string) => {
    await who.goto('/staff/transfers');
    const asked = card(who, new RegExp(`${company}, version ${version}`));
    await expect(asked).toContainText(first);
    await asked.getByLabel('Decision').selectOption(decision);
    await asked.getByLabel('Reason').fill('Decided for a browser test');
    await asked.getByRole('button', { name: /^Record the decision/ }).click();
    return asked;
  };
  // Sent back after one approval: the next version needs both again.
  await expect(await decide(finance, 1, 'approved')).toContainText('You have decided');
  await expect(await decide(president, 1, 'returned')).toHaveCount(0);
  await propose([first, second], ['2500.50', '2500.50']);
  await expect(card(support, 'Proposal, version 2')).toContainText('Waiting for approval');
  await expect(card(support, 'Proposal, version 1')).toContainText('Sent back');

  // The President can open the evidence. One approval records nothing.
  await president.goto('/staff/transfers');
  const download = president.waitForEvent('download');
  await card(president, new RegExp(company))
    .getByRole('button', { name: /^Download EVD-/ })
    .click();
  await download;
  await expect(await decide(president, 2, 'approved')).toContainText('You have decided');
  await page.goto('/member/billing');
  await expect(card(page, `Invoice ${first}`)).toContainText(/Balance\s*NGN 2,500\.50/);
  await expect(await decide(finance, 2, 'approved')).toHaveCount(0);

  await openTransfer(finance);
  await expect(card(finance, "The bank's own line")).toContainText('Recorded');
  await finance.getByRole('link', { name: /^Recorded as payment TRF-/ }).click();
  await expect(finance.getByRole('main')).toContainText(company);
  for (const [at, one] of [page, other].entries()) {
    await one.goto('/member/billing');
    const bill = card(one, `Invoice ${invoices[at]}`);
    await expect(bill).toContainText(/Balance\s*NGN 0\.00/);
    await expect(bill).toContainText('RCT-');
    await shot(one, `transfer-receipt-of-member-${at + 1}`);
    // Nobody learns who else the company paid for, or how much it sent.
    await expect(one.getByRole('main')).not.toContainText(invoices[1 - at]!);
    await expect(one.getByRole('main')).not.toContainText('5,001');
  }
});
