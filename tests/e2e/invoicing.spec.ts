import { randomBytes, randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { globalStatusCheck, member } from '../../src/platform/database/schema';
import { createAccount, signInAs } from './accounts';

const tag = () => randomBytes(4).toString('hex');
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

// Every fee and tier here is invented. ICF Nigeria has decided none of them (D02, D03).
test('Finance prepares fees, the President approves, and a member sees an invoice', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const [financePage, presidentPage, otherPage] = await Promise.all([
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
  ]);
  const name = `Invoice Example ${tag()}`;
  const [person, reviewer] = [
    await signInAs(page.request, 'member', name),
    await createAccount('membership_director'),
    await signInAs(financePage.request, 'finance_director'),
    await signInAs(presidentPage.request, 'president'),
    await signInAs(otherPage.request, 'member'),
  ];
  const [record] = await getDatabase().select().from(member).where(eq(member.userId, person.id));
  await getDatabase().insert(globalStatusCheck).values({
    memberId: record!.id,
    status: 'expired',
    source: 'Invented report',
    recordedBy: reviewer.id,
    recordedAt: new Date(),
  });

  const fees = `Invented fees ${tag()}`;
  const year = String(randomInt(2100, 2200));
  await financePage.goto('/staff/finance/fees');
  await financePage.getByLabel('Name').fill(fees);
  await financePage.getByLabel('First day these fees can be used').fill(today());
  await financePage.getByLabel('Membership year').fill(year);
  await financePage.getByLabel('Membership starts on').fill(`${year}-01-01`);
  await financePage.getByLabel('Membership ends on').fill(`${year}-12-31`);
  await financePage.getByLabel('Or due this many days').fill('30');
  await financePage.getByRole('button', { name: 'Start the draft' }).click();
  await expect(financePage.getByRole('heading', { level: 1, name: fees })).toBeVisible();
  await expect(financePage.getByText('Before you can send it:')).toBeVisible();
  await financePage.getByLabel('What it is for').selectOption('renewal');
  await financePage.getByLabel('Code', { exact: true }).fill('R1');
  await financePage.getByLabel('Words on the invoice').fill('Invented renewal');
  await financePage.getByLabel('Amount in naira').fill('1,234.50');
  await financePage.getByLabel('Tier code').fill('T1');
  await financePage.getByLabel('Tier name').fill('Invented tier');
  await financePage.getByLabel('Expired').check();
  await financePage.getByRole('button', { name: 'Add the fee' }).click();
  await expect(financePage.getByRole('cell', { name: 'NGN 1,234.50' })).toBeVisible();
  await financePage.getByLabel('Reason').fill('Invented minute 1');
  await financePage.getByRole('button', { name: 'Send for approval' }).click();
  await expect(financePage.getByRole('button', { name: 'Withdraw the request' })).toBeVisible();
  await expect(financePage.getByRole('button', { name: 'Add the fee' })).toHaveCount(0);

  await presidentPage.goto('/staff/fees');
  await presidentPage.getByRole('link', { name: fees }).click();
  await presidentPage.getByLabel('Decision').selectOption('approved');
  await presidentPage.getByLabel('Reason').fill('Invented minute 1');
  await presidentPage.getByRole('button', { name: 'Record the decision' }).click();
  await expect(presidentPage.getByRole('button', { name: 'Stop using them' })).toBeVisible();

  // Finance previews. A changed form needs a new preview.
  await financePage.goto('/staff/finance/invoices/new');
  await financePage.getByLabel('Name or Chapter ID').fill(name);
  await financePage.getByRole('button', { name: 'Search' }).click();
  await financePage.getByRole('link', { name }).click();
  await financePage
    .getByLabel('Membership year')
    .selectOption({ label: `${year}: ${fees}, version 1` });
  const preview = financePage.getByRole('region', { name: 'Preview' });
  await financePage.getByRole('button', { name: 'Preview' }).first().click();
  await expect(preview).toContainText('NGN 1,234.50');
  await financePage.getByLabel('Who pays').first().selectOption('organisation');
  await expect(preview).toHaveCount(0);
  await financePage.getByLabel('Name of the payer').fill('Example Company');
  await financePage.getByRole('button', { name: 'Preview' }).first().click();
  await expect(preview).toContainText('Example Company');
  await financePage.getByRole('button', { name: 'Issue this invoice' }).click();
  const title = financePage.getByRole('heading', { level: 1, name: /^Invoice INV-\d+$/ });
  await expect(title).toBeVisible();
  const reference = (await title.innerText()).replace('Invoice ', '');

  // The member sees it as owed. Nobody else does.
  await page.goto('/member/billing');
  await expect(page.getByRole('heading', { name: `Invoice ${reference}` })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('This is not a receipt.');
  await expect(page.getByRole('main')).toContainText('Payment due');
  await otherPage.goto('/member/billing');
  await expect(otherPage.getByText('You have no invoices')).toBeVisible();
  await otherPage.goto(`/staff/finance/invoices?item=${reference}`);
  await expect(otherPage).toHaveURL(/no-access/);

  // A mistake is voided and replaced. The first one stays on record.
  await financePage.getByLabel('Reason').fill('Wrong payer named');
  await financePage.getByRole('button', { name: 'Void the invoice' }).click();
  await expect(financePage.getByText('This invoice was voided')).toBeVisible();
  await financePage.getByRole('link', { name: 'Issue a replacement' }).click();
  await financePage
    .getByLabel('Membership year')
    .selectOption({ label: `${year}: ${fees}, version 1` });
  await financePage.getByRole('button', { name: 'Preview' }).first().click();
  await financePage.getByRole('button', { name: 'Issue this invoice' }).click();
  await expect(title).not.toHaveText(`Invoice ${reference}`);
  await expect(title).toBeVisible();
  await expect(financePage.getByRole('link', { name: reference })).toBeVisible();
  await page.reload();
  await expect(page.getByText('This invoice was cancelled. Do not pay it.')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Wrong payer named');

  // The President stops the fees. No new invoice can use them, and the issued one stays.
  await presidentPage.getByLabel('Reason').fill('End of the test');
  await presidentPage.getByRole('button', { name: 'Stop using them' }).click();
  await expect(presidentPage.getByRole('button', { name: 'Stop using them' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Payment due')).toBeVisible();
});

test('a request to issue, sent by anyone else, is refused', async ({ page, browser }) => {
  await signInAs(page.request, 'finance_director');
  const name = `Refused Example ${tag()}`;
  const [memberPage, presidentPage] = [await browser.newPage(), await browser.newPage()];
  const person = await signInAs(memberPage.request, 'member', name);
  await signInAs(presidentPage.request, 'president');
  const [record] = await getDatabase().select().from(member).where(eq(member.userId, person.id));
  await page.goto(`/staff/finance/invoices/new?member=${record!.id}`);
  const sent = page.waitForRequest((request) => 'next-action' in request.headers());
  await page.getByRole('button', { name: 'Preview' }).first().click();
  const action = await sent;
  for (const [who, answer] of [
    [memberPage, '/no-access'],
    [presidentPage, '/no-access'],
  ] as [Page, string][]) {
    const response = await who.request.post('/staff/finance/invoices/new', {
      headers: {
        'next-action': action.headers()['next-action']!,
        'content-type': action.headers()['content-type']!,
        origin: process.env.APP_URL!,
      },
      data: action.postDataBuffer()!,
      maxRedirects: 0,
    });
    expect(`${JSON.stringify(response.headers())} ${await response.text()}`).toMatch(
      new RegExp(`${answer}|Your role does not allow this`),
    );
  }
});
