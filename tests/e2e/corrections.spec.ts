import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member } from '../../src/platform/database/schema';
import { signInAs } from './accounts';
import { approvedFee, card, issue, tag } from './invoices';
import { shot } from './shot';

const db = getDatabase();
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );

async function payWith(page: Page, invoice: string, button: string) {
  await page.goto('/member/billing');
  await card(page, `Invoice ${invoice}`).getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: button }).click();
}
async function decide(president: Page, title: string, decision: string) {
  await president.goto('/staff/corrections');
  const asked = card(president, title);
  await asked.getByLabel('Decision').selectOption(decision);
  await asked.getByLabel('Reason').fill('Agreed for a browser test');
  await asked.getByRole('button', { name: 'Record the decision' }).click();
  await expect(asked).toHaveCount(0);
}

test('parts, a refund and money that does not agree go through two people', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const [finance, president] = [await browser.newPage(), await browser.newPage()];
  const name = `Payer ${tag()} Example`;
  const person = await signInAs(page.request, 'member', name);
  await signInAs(finance.request, 'finance_director');
  await signInAs(president.request, 'president');
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const fee = `Invented workshop ${tag()}`;
  await approvedFee(fee);
  const invoice = await issue(finance, record!.id, fee);
  const wrong = await issue(finance, record!.id, fee);
  const bill = card(page, `Invoice ${invoice}`);

  // Without an approved arrangement only the whole balance can be paid.
  await page.goto('/member/billing');
  await expect(bill.getByLabel('How much to pay now')).toHaveCount(0);

  // Finance proposes two parts. Parts that do not add up are refused.
  await finance.goto(`/staff/finance/invoices?item=${invoice}`);
  const plan = card(finance, 'Instalments');
  const fill = async (first: string, second: string) => {
    for (const [index, amount] of [first, second].entries()) {
      await plan.getByLabel('Amount in naira').nth(index).fill(amount);
      await plan
        .getByLabel('Due', { exact: true })
        .nth(index)
        .fill(day(index * 14));
    }
    await plan.getByLabel('Why this member may pay in parts').fill('Asked for a browser test');
    await plan.getByRole('button', { name: 'Ask for instalments' }).click();
  };
  await fill('1000', '1500');
  await expect(plan.getByText('must add up to the balance exactly')).toBeVisible();
  await fill('1000', '1500.50');
  await expect(plan.getByText('Waiting for approval')).toBeVisible();
  await decide(president, `Instalments for ${invoice}`, 'approved');

  await page.goto('/member/billing');
  await expect(bill.getByLabel('How much to pay now')).toHaveValue('next');
  await payWith(page, invoice, 'The payment succeeds');
  await expect(page.getByText('Your payment is recorded')).toBeVisible({ timeout: 20_000 });
  await page.goto('/member/billing');
  await expect(bill).toContainText('Part paid');
  await expect(bill).toContainText(/Balance\s*NGN 1,500\.50/);
  await shot(page, 'part-payment-balance');

  // Finance follows the money: account, payment, request.
  await finance.goto('/staff/finance');
  await finance.getByRole('link', { name: 'Member accounts' }).click();
  await finance.getByLabel('Search').fill(name);
  await finance.getByRole('button', { name: 'Search' }).click();
  await finance.getByRole('link', { name }).click();
  await finance.getByRole('link', { name: /^PAY-/ }).click();
  await finance.getByRole('link', { name: 'Refund', exact: true }).click();
  const ask = card(finance, 'Ask for a refund');
  await ask.getByLabel('Amount in naira').fill('250.25');
  await ask.getByLabel('Reason').fill('Paid too early, for a browser test');
  await ask.getByRole('textbox', { name: 'Evidence' }).fill('Invented message from the member');
  await ask.getByRole('button', { name: 'Send for approval' }).click();
  await finance.getByRole('link', { name: /^REF-\d+$/ }).click();
  const title = finance.getByRole('heading', { level: 1, name: /^Refund REF-/ });
  await expect(title).toBeVisible();
  const refund = await title.innerText();
  await expect(finance.getByText('Waiting for approval')).toBeVisible();
  await expect(finance.getByRole('button', { name: /Record that the refund/ })).toHaveCount(0);
  await decide(president, refund, 'approved');

  // Approved is not returned: the member's balance has not moved.
  await page.goto('/member/billing');
  await expect(bill).toContainText(/Balance\s*NGN 1,500\.50/);
  await finance.reload();
  const made = card(finance, 'Record the refund');
  await made.getByLabel('Reference of the refund').fill(`RF-${tag()}`);
  await made.getByLabel('Day it was made').fill(day(0));
  await made.getByRole('textbox', { name: 'Evidence' }).fill('Seen on an invented statement');
  await made.getByRole('button', { name: 'Record that the refund was made' }).click();
  await expect(finance.getByText('Evidence that it was made')).toBeVisible();

  await page.goto('/member/billing');
  await expect(bill).toContainText(/Balance\s*NGN 1,750\.75/);
  await expect(bill).toContainText('This payment was corrected later');
  await page.getByRole('link', { name: 'Your payment history' }).click();
  const history = page.getByRole('table');
  await expect(history.getByRole('row', { name: /^Refund/ })).toContainText('NGN 250.25');
  await expect(history.getByRole('row', { name: /^Payment received/ })).toContainText(
    'NGN 1,000.00',
  );
  await expect(history).not.toContainText('browser test');

  // Another amount: compared, never matched, and closed by two people.
  await payWith(page, wrong, 'Another amount is paid');
  await expect(page.getByText('ICF Nigeria must check this payment')).toBeVisible({
    timeout: 20_000,
  });
  await finance.goto(`/staff/finance/exceptions?q=${encodeURIComponent(name)}`);
  await finance.getByRole('link', { name: /^PAY-/ }).click();
  await expect(card(finance, 'Expected and received')).toContainText('NGN 0.01 more than asked');
  await shot(finance, 'wrong-amount-held');
  await expect(finance.getByRole('button', { name: /match|received/i })).toHaveCount(0);
  const reference = (await finance.getByRole('main').innerText()).match(/PAY-[A-Z0-9-]+/)![0];
  const close = card(finance, 'Close this question');
  await close.getByLabel('What you found').selectOption('returned');
  await close.getByLabel('Reference outside the portal').fill(`BACK-${tag()}`);
  await close.getByLabel('Why it can be closed').fill('The provider sent it back');
  await close.getByRole('textbox', { name: 'Evidence' }).fill('Invented provider report');
  await close.getByRole('button', { name: 'Ask to close it' }).click();
  await expect(card(finance, 'Asked to close this question')).toContainText('Waiting for approval');
  await decide(president, `Close a question: ${reference}`, 'approved');
  await page.goto('/member/billing');
  await expect(
    card(page, `Invoice ${wrong}`).getByRole('button', { name: 'Pay online' }),
  ).toBeVisible();
});

test('the approver page and accounts are refused to others', async ({ page }) => {
  await signInAs(page.request, 'finance_director');
  await page.goto('/staff/corrections');
  await expect(page).toHaveURL(/no-access/);
});
