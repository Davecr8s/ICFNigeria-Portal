import { randomBytes, randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member } from '../../src/platform/database/schema';
import { pdf } from '../sample-files';
import { signInAs } from './accounts';
import { approvedDues, card } from './invoices';
import { emailsTo } from './mail';
import { shot, shotAt } from './shot';
import { openPage } from './open';

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const status = (page: Page) => page.getByRole('definition').nth(1);
const tag = () => randomBytes(4).toString('hex');

/** Fills in and sends an application as a new applicant. */
async function apply(page: Page, name: string, credential: 'none' | 'PCC') {
  const person = await signInAs(page.request, 'applicant');
  await page.goto('/application/form');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Phone').fill(`+44207${Math.floor(1e6 + Math.random() * 9e6)}`);
  await page.getByLabel('City or town').fill('Lagos');
  await page.getByLabel('Country').selectOption('NG');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(heading(page, 'Your coaching')).toBeVisible();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByLabel('Your ICF credential').selectOption({ value: credential });
  await page.getByLabel('Are you a member of ICF Global?').selectOption('no');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(heading(page, 'Your documents')).toBeVisible();
  if (credential !== 'none') await addDocument(page, 'old.pdf');
  return { ...person, reference: await send(page, 'Send application') };
}
async function addDocument(page: Page, name: string) {
  await page
    .getByLabel('Credential or supporting document')
    .setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf() });
  await page.getByRole('button', { name: 'Send file' }).click();
  await expect(
    page.getByRole('listitem').filter({ hasText: name }).getByText('Checked', { exact: true }),
  ).toBeVisible({ timeout: 30_000 });
}
async function send(page: Page, button: string) {
  await page.goto('/application/form?step=review');
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByText('Received and waiting for review').first()).toBeVisible();
  return (await page.getByText(/^APP-/).innerText()).trim();
}
async function finding(page: Page, file: string, outcome: string) {
  const entry = page.getByRole('listitem').filter({ hasText: file });
  await entry.getByText(`Record a finding for ${file}`).click();
  await entry.getByLabel('Finding').selectOption(outcome);
  await entry.getByLabel('Reason').fill('Looked at the document');
  await entry.getByRole('button', { name: 'Record finding' }).click();
  await expect(entry.getByText(outcome, { exact: true }).first()).toBeVisible();
}

test('Membership asks, the applicant replies, and only the Director approves', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const directorContext = await browser.newContext();
  const [supportPage, directorPage, boardPage] = await Promise.all([
    browser.newPage(),
    directorContext.newPage(),
    browser.newPage(),
  ]);
  const support = await signInAs(supportPage.request, 'membership_support', `Support ${tag()}`);
  await signInAs(directorPage.request, 'membership_director');
  const name = `Review Example ${tag()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  const { reference, email } = await apply(page, name, 'PCC');

  // Support finds it, takes it and asks a question. No way to decide is offered.
  await supportPage.goto('/staff/membership');
  await supportPage.getByLabel('Search').fill(name);
  await supportPage.getByRole('button', { name: 'Search' }).click();
  await supportPage.getByRole('link', { name: reference }).click();
  await expect(supportPage.getByText('Only the Membership Director can')).toBeVisible();
  await expect(supportPage.getByLabel('Decision')).toHaveCount(0);
  await supportPage.getByLabel('Person').selectOption({ label: support.name });
  await supportPage.getByRole('button', { name: 'Save' }).click();
  await expect(supportPage.getByRole('definition').nth(2)).toHaveText(support.name);
  const download = supportPage.waitForEvent('download');
  await supportPage.getByRole('button', { name: 'Download old.pdf' }).click();
  expect((await download).suggestedFilename()).toBe('old.pdf');
  await finding(supportPage, 'old.pdf', 'Unclear');
  // The applicant learns that somebody has begun, and not who.
  await page.goto('/application');
  await expect(page.getByText('Under review').first()).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(support.name);
  await supportPage.getByLabel('What is needed').fill('Please add your newer certificate.');
  await supportPage.getByRole('button', { name: 'Send to the applicant' }).click();
  await expect(status(supportPage)).toHaveText('Information requested');

  await page.goto('/application');
  await expect(page.getByText('Please add your newer certificate.')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(support.name);
  await page.getByRole('link', { name: 'Reply' }).click();
  await expect(page.getByText('Membership asked for this')).toBeVisible();
  await page.goto('/application/form?step=documents');
  await expect(page.getByRole('button', { name: 'Remove old.pdf' })).toHaveCount(0);
  await addDocument(page, 'new.pdf');
  await page.goto('/application/form?step=review');
  await page.getByLabel('Message to Membership').fill('I added it.');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send reply' }).click();
  // Support still has it, so it is under review again. The progress shows that the reply arrived too.
  await expect(page.getByText('Under review').first()).toBeVisible();
  await expect(page.getByRole('listitem').getByText('Received, waiting for review')).toHaveCount(2);

  await directorPage.goto(`/staff/membership?item=${reference}`);
  await expect(directorPage.getByText('Not ready to approve')).toBeVisible();
  await directorPage.getByText('Version 2 (latest)').click();
  await expect(directorPage.getByText('I added it.')).toBeVisible();
  await finding(directorPage, 'new.pdf', 'Accepted');
  // A second screen, opened before the decision.
  const old = await directorContext.newPage();
  await old.goto(`/staff/membership?item=${reference}`);
  await old.getByLabel('Decision').selectOption('Decline');
  await old.getByLabel('Reason', { exact: true }).last().fill('Kept words');

  await directorPage.getByLabel('Decision').selectOption('Approve');
  await directorPage.getByLabel('Reason', { exact: true }).last().fill('Meets the rules');
  const decision = directorPage.waitForRequest((request) => 'next-action' in request.headers());
  await directorPage.getByRole('button', { name: 'Record decision' }).click();
  await expect(status(directorPage)).toHaveText('Approved');
  await expect(directorPage.getByText('Approval alone does not make')).toBeVisible();
  await old.getByRole('button', { name: 'Record decision' }).click();
  await expect(old.getByRole('alert').filter({ hasText: 'Someone else changed' })).toBeVisible();
  // What was typed is still there after a refusal.
  await expect(old.getByLabel('Reason', { exact: true }).last()).toHaveValue('Kept words');

  // The Director's request, sent again by support and by the applicant.
  const action = await decision;
  for (const [who, answer] of [
    [supportPage, 'Your role does not allow this'],
    [page, '/no-access'],
  ] as const) {
    const response = await who.request.post('/staff/membership', {
      headers: {
        'next-action': action.headers()['next-action']!,
        'content-type': action.headers()['content-type']!,
        origin: process.env.APP_URL!,
      },
      data: action.postDataBuffer()!,
      maxRedirects: 0,
    });
    expect(`${JSON.stringify(response.headers())} ${await response.text()}`).toContain(answer);
  }

  // Approved is not a member: no member pages, nothing to pay, no staff words.
  await page.goto('/application');
  await expect(page.getByText('You are not a member until')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Meets the rules');
  await page.goto('/member');
  await expect(page).toHaveURL(/\/no-access$/);
  const about = async (words: string) =>
    (await emailsTo(email)).filter(({ text }) => text.includes(words)).length;
  await expect.poll(() => about('Membership needs more information'), { timeout: 20_000 }).toBe(1);
  await expect.poll(() => about('There is a decision'), { timeout: 20_000 }).toBe(1);
  expect(await about('Meets the rules')).toBe(0);

  await signInAs(boardPage.request, 'board_member');
  await boardPage.goto('/board');
  await expect(boardPage.getByRole('heading', { name: 'Membership applications' })).toBeVisible();
  await expect(boardPage.getByRole('main')).not.toContainText(name);
  await boardPage.goto(`/staff/membership?item=${reference}`);
  await expect(boardPage).toHaveURL(/\/no-access$/);
  await Promise.all([supportPage, boardPage, directorContext].map((view) => view.close()));
});

test('a new person without a Global ID applies, is approved, pays the dues and becomes a member', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  const db = getDatabase();
  const [director, finance] = [await browser.newPage(), await browser.newPage()];
  await signInAs(director.request, 'membership_director');
  await signInAs(finance.request, 'finance_director');
  const name = `Joining Example ${tag()}`;
  await page.setViewportSize({ width: 390, height: 844 });
  const { reference, id } = await apply(page, name, 'none');
  await shot(page, 'joining-1-application-sent');

  await director.goto(`/staff/membership?item=${reference}`);
  await shotAt(director, 'p30a-director-approval');
  await director.getByLabel('Decision').selectOption('Approve');
  await director.getByLabel('Reason', { exact: true }).last().fill('Meets the rules');
  await director.getByRole('button', { name: 'Record decision' }).click();
  await expect(status(director)).toHaveText('Approved');
  await shot(director, 'joining-2-approved');
  await expect(director.getByRole('heading', { name: 'Tier and dues' })).toBeVisible();
  await expect(director.getByText('A dues invoice.')).toBeVisible();
  await director.getByRole('link', { name: 'Open the member record' }).click();
  await expect(director.getByRole('heading', { level: 1, name })).toBeVisible();
  const record = async () => (await db.select().from(member).where(eq(member.userId, id)))[0]!;
  const approved = await record();
  expect([approved.chapterStatus, approved.chapterId]).toEqual(['pending', null]);
  // Stands in for the format of Chapter IDs, which ICF Nigeria has not chosen (D06). The portal gives none by itself.
  const chapterId = `T-${tag()}`;
  await db.update(member).set({ chapterId }).where(eq(member.id, approved.id));

  const year = randomInt(2110, 2190);
  const fees = `Invented dues ${tag()}`;
  await approvedDues(fees, year, 'membership', 'not_claimed');
  await finance.goto(`/staff/finance/invoices/new?member=${approved.id}`);
  const dues = card(finance, 'Membership dues');
  await dues.getByLabel('Membership year').selectOption({ label: `${year}: ${fees}, version 1` });
  await dues.getByRole('button', { name: 'Preview' }).click();
  await expect(dues.getByRole('region', { name: 'Preview' })).toContainText('NGN 1,234.50');
  await dues.getByRole('button', { name: 'Issue this invoice' }).click();
  const title = finance.getByRole('heading', { level: 1, name: /^Invoice INV-\d+$/ });
  await expect(title).toBeVisible();
  // An invoice alone makes nobody a member.
  await page.goto('/member');
  await expect(page).toHaveURL(/\/no-access/);

  await page.goto('/application');
  await expect(page.getByRole('main')).toContainText('Payment due');
  await expect(page.getByRole('main')).toContainText('Not a member yet');
  await shotAt(page, 'p30a-applicant-dashboard');
  // A payment that fails leaves everything as it was.
  await page.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: 'The payment fails' }).click();
  await expect(page.getByText('This payment did not go through')).toBeVisible({ timeout: 20_000 });
  expect((await record()).chapterStatus).toBe('pending');
  await page.goto('/member');
  await expect(page).toHaveURL(/\/no-access/);
  await page.goto('/application');
  await page.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  expect((await record()).chapterStatus).toBe('pending');
  await page.getByRole('button', { name: 'The payment succeeds' }).click();
  await expect(page.getByText('Your payment is recorded')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('main')).toContainText(/RCT-\d{6}/);
  await shot(page, 'joining-3-paid');

  await expect.poll(async () => (await record()).chapterStatus, { timeout: 20_000 }).toBe('active');
  expect((await record()).chapterId).toBe(chapterId);
  await page.goto('/member/profile');
  await expect(page.getByText(chapterId, { exact: true })).toBeVisible();
  await shot(page, 'joining-4-member');
  await Promise.all([director, finance].map((view) => view.close()));
});

test('the Director declines, and the applicant is told without the reason', async ({
  page,
  browser,
}) => {
  const staff = await browser.newPage();
  await signInAs(staff.request, 'membership_director');
  const { reference } = await apply(page, `<b>Decline</b> Example ${tag()}`, 'none');
  await staff.goto(`/staff/membership?item=${reference}`);
  await expect(staff.getByRole('heading', { name: /<b>Decline<\/b>/ })).toBeVisible();
  await staff.getByLabel('Decision').selectOption('Decline');
  await staff.getByLabel('Reason', { exact: true }).fill('Private words');
  await staff.getByRole('button', { name: 'Record decision' }).click();
  await expect(status(staff)).toHaveText('Declined');
  await expect(staff.getByText('Private words')).toBeVisible();
  await page.goto('/application');
  await expect(page.getByText('Not approved').first()).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('Private words');
  await expect(page.getByRole('link', { name: /Start|Reply/ })).toHaveCount(0);
  await staff.close();
});

test('the review pages fit every screen size and hide what does not exist', async ({ page }) => {
  await signInAs(page.request, 'membership_director');
  await page.goto('/staff/membership?item=APP-NONE-NONE');
  await expect(page.getByText('does not exist or is not yours to see')).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/staff/membership', '/staff/membership?item=SAMPLE-APP-2']) {
      await openPage(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
