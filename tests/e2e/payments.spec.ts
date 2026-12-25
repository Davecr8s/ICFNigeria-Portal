import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  feeRule,
  feeSchedule,
  member,
} from '../../src/platform/database/schema';
import { createAccount, signInAs } from './accounts';

const tag = () => randomBytes(4).toString('hex');
const db = getDatabase();
const card = (page: Page, title: string | RegExp) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title }) });

/** An approved invented fee that is not dues, so that it touches no other test. */
async function approvedFee(description: string) {
  const drafter = await createAccount('finance_director');
  const president = await createAccount('president');
  await db.transaction(async (tx) => {
    const [schedule] = await tx
      .insert(feeSchedule)
      .values({
        name: `Invented ${description}`,
        version: 1,
        currency: 'NGN',
        effectiveFrom: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
          new Date(),
        ),
        dueDays: 14,
        draftedBy: drafter.id,
      })
      .returning();
    const this_ = eq(feeSchedule.id, schedule!.id);
    await tx.insert(feeRule).values({
      scheduleId: schedule!.id,
      code: tag(),
      purpose: 'other',
      description,
      amountMinor: 250_050n,
    });
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'fee_schedule',
        requestedBy: drafter.id,
        requiredApprovals: 1,
        reason: 'Browser test',
      })
      .returning();
    await tx.update(feeSchedule).set({ approvalRequestId: request!.id }).where(this_);
    await tx.insert(approvalDecision).values({
      requestId: request!.id,
      decidedBy: president.id,
      actingRole: 'president',
      decision: 'approved',
      reason: 'Browser test',
    });
    await tx.update(feeSchedule).set({ status: 'approved', approvedAt: new Date() }).where(this_);
  });
}
async function issue(finance: Page, memberId: string, fee: string) {
  await finance.goto(`/staff/finance/invoices/new?member=${memberId}`);
  const other = card(finance, 'Something other than dues');
  await other.getByLabel(`How many: ${fee}`).fill('1');
  await other.getByRole('button', { name: 'Preview' }).click();
  await other.getByRole('button', { name: 'Issue this invoice' }).click();
  const title = finance.getByRole('heading', { level: 1, name: /^Invoice INV-\d+$/ });
  await expect(title).toBeVisible();
  return (await title.innerText()).replace('Invoice ', '');
}

test('a member pays online, and only the provider can confirm it', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const [financePage, otherPage] = [await browser.newPage(), await browser.newPage()];
  const name = `Payer ${tag()} Example`;
  const person = await signInAs(page.request, 'member', name);
  await signInAs(financePage.request, 'finance_director');
  await signInAs(otherPage.request, 'member');
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const fee = `Invented workshop ${tag()}`;
  await approvedFee(fee);
  const first = await issue(financePage, record!.id, fee);
  const second = await issue(financePage, record!.id, fee);

  // A company pays the first invoice. Pressing the button only opens a checkout.
  await page.goto('/member/billing');
  const bill = card(page, `Invoice ${first}`);
  await bill.getByLabel('Who is paying?').selectOption('organisation');
  await bill.getByLabel('Name of the payer').fill('Example Company');
  await bill.getByLabel('Email of the payer').fill('accounts@example.test');
  await bill.getByRole('button', { name: 'Pay online' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to pay' })).toBeVisible();
  const main = page.getByRole('main');
  await expect(main).toContainText('NGN 2,500.50');
  await expect(main).toContainText('Example Company');
  await expect(main).toContainText(name);
  const address = page.url();
  const reference = new URL(address).searchParams.get('attempt')!;

  // Typing the address of a successful return proves nothing, whatever it claims.
  await page.goto(`${address}&returned=1&status=success&trxref=${reference}`);
  await expect(page.getByRole('heading', { name: 'Verifying payment' })).toBeVisible();
  await expect(main).not.toContainText('Your payment is recorded');
  await otherPage.goto(address);
  await expect(otherPage.getByText('There is no such payment')).toBeVisible();

  // The second window finds the same attempt, not a new one.
  await page.goto('/member/billing');
  await expect(bill.getByRole('button', { name: 'Pay online' })).toHaveCount(0);
  await bill.getByRole('link', { name: 'See this payment' }).click();
  await expect(page).toHaveURL(new RegExp(`attempt=${reference}`));

  await page.getByRole('link', { name: 'Go back to the payment page' }).click();
  await expect(page.getByText('This is practice. No money moves.')).toBeVisible();
  await expect(page.locator('input:not([type="hidden"])')).toHaveCount(0);
  await page.getByRole('button', { name: 'The payment succeeds' }).click();
  await expect(page.getByText('Your payment is recorded')).toBeVisible({ timeout: 20_000 });
  const receipt = (await main.innerText()).match(/RCT-\d{6}/)![0];
  await page.goto('/member/billing');
  await expect(bill).toContainText('Paid');
  await expect(bill).toContainText(`${receipt}: NGN 2,500.50`);
  await expect(bill).toContainText(/Balance\s*NGN 0\.00/);
  await expect(bill.getByRole('button', { name: 'Pay online' })).toHaveCount(0);

  // The second invoice: a failure, then another try that comes back with a wrong amount.
  const next = card(page, `Invoice ${second}`);
  await next.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: 'The payment fails' }).click();
  await expect(page.getByText('This payment did not go through')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'See your invoices' }).click();
  await next.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: 'Another amount is paid' }).click();
  await expect(page.getByText('ICF Nigeria must check this payment')).toBeVisible({
    timeout: 20_000,
  });

  // The practice provider also sent a signed notice to the public address. The worker followed it up.
  await expect(async () => {
    await financePage.goto(`/staff/finance/notices?q=${reference}`);
    await expect(financePage.getByRole('row', { name: new RegExp(reference) })).toContainText(
      'Recorded',
      { timeout: 1000 },
    );
  }).toPass({ timeout: 30_000 });
  await financePage.getByRole('link', { name: reference }).click();
  await expect(
    financePage.getByRole('heading', { name: 'Payment notice', level: 1 }),
  ).toBeVisible();
  await expect(financePage.getByRole('main').getByRole('button')).toHaveCount(0);
  await financePage.goto(`/staff/finance/invoices?item=${first}`);
  await expect(financePage.getByText(`Receipt ${receipt}: NGN 2,500.50`)).toBeVisible();

  // Finance sees all three, and what does not agree. There is nothing to press.
  await financePage.goto('/staff/finance');
  await financePage.getByRole('link', { name: /^Online payments: \d+ to check$/ }).click();
  await financePage.getByLabel('Search').fill(name);
  await financePage.getByRole('button', { name: 'Search' }).click();
  await expect(financePage.getByText('Online payments: 3 results')).toBeVisible();
  await financePage.getByLabel('Status').selectOption('Needs checking');
  await financePage.getByRole('button', { name: 'Search' }).click();
  await financePage.getByRole('link', { name: /^PAY-/ }).click();
  await expect(financePage.getByText('NGN 2,500.51')).toBeVisible();
  await expect(financePage.getByRole('main').getByRole('button')).toHaveCount(0);
});

test('Finance can only ask the provider again, and a forged notice is refused', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const financePage = await browser.newPage();
  const person = await signInAs(page.request, 'member', `Payer ${tag()} Example`);
  await signInAs(financePage.request, 'finance_director');
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const fee = `Invented workshop ${tag()}`;
  await approvedFee(fee);
  const invoice = await issue(financePage, record!.id, fee);
  await page.goto('/member/billing');
  await card(page, `Invoice ${invoice}`).getByRole('button', { name: 'Pay online' }).click();
  await expect(page.getByRole('heading', { name: 'Ready to pay' })).toBeVisible();
  const reference = new URL(page.url()).searchParams.get('attempt')!;

  const data = JSON.stringify({ event: 'charge.success', data: { id: 1, reference } });
  for (const headers of <Record<string, string>[]>[
    {},
    { 'Paystack-Signature': `t=${Math.floor(Date.now() / 1000)},v1=whk_x:${'a'.repeat(128)}` },
  ]) {
    const answer = await request.post('/api/webhooks/payments', {
      headers: { 'Content-Type': 'application/json', ...headers },
      data,
    });
    expect([answer.status(), await answer.text()]).toEqual([401, '']);
  }

  await financePage.goto(`/staff/finance/payments?item=${reference}`);
  const again = card(financePage, 'Check again');
  await again.getByLabel('Reason').fill('The member says that it was paid');
  await again.getByRole('button', { name: 'Check again' }).click();
  await expect(again.getByText('Checked. Now: In progress.')).toBeVisible();
  await page.goto('/member/billing');
  await expect(card(page, `Invoice ${invoice}`)).toContainText('Payment due');
});

test('nothing can be paid where online payment is switched off', async ({ browser }) => {
  const closed = 'http://localhost:3211';
  const page = await browser.newPage();
  await signInAs(page.request, 'member');
  await page.goto(`${closed}/member`);
  await expect(page.getByText('payments and events are not open here yet')).toBeVisible();
  expect((await page.request.post(`${closed}/api/webhooks/payments`)).status()).toBe(503);
  expect((await page.goto(`${closed}/payment/practice?attempt=PAY-TEST-TEST`))!.status()).toBe(404);
});
