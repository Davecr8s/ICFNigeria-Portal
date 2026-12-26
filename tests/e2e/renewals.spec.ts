import { randomBytes, randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { globalStatusCheck, member, membershipTerm } from '../../src/platform/database/schema';
import { createRecord, signInAs } from './accounts';
import { approvedDues, card } from './invoices';
import { linkSentTo } from './mail';
import { shot } from './shot';

const tag = () => randomBytes(4).toString('hex');
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
const db = getDatabase();

/** A member whose last period ended. */
async function dueMember(
  page: Page,
  name: string,
  reviewer: string,
  status: 'expired' | 'unclear',
) {
  const account = await signInAs(page.request, 'member', name);
  const [record] = await db.select().from(member).where(eq(member.userId, account.id));
  await db
    .update(membershipTerm)
    .set({ endedEarlyOn: day(-10), endReason: 'Browser test' })
    .where(eq(membershipTerm.memberId, record!.id));
  await db.insert(globalStatusCheck).values({
    memberId: record!.id,
    status,
    source: 'Invented report',
    recordedBy: reviewer,
    recordedAt: new Date(),
  });
  return { ...account, memberId: record!.id };
}

test('a renewal year runs from its dates to a renewed member, and the unpaid list', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  const [directorPage, presidentPage, financePage, heldPage, latePage] = await Promise.all(
    Array.from({ length: 5 }, () => browser.newPage()),
  );
  const director = await signInAs(directorPage!.request, 'membership_director');
  await signInAs(presidentPage!.request, 'president');
  await signInAs(financePage!.request, 'finance_director');
  const id = tag();
  const mine = await dueMember(page, `Mine ${id} Example`, director.id, 'expired');
  await dueMember(heldPage!, `Held ${id} Example`, director.id, 'unclear');
  await dueMember(latePage!, `Late ${id} Example`, director.id, 'expired');
  const fees = `Invented fees ${id}`;
  // Two tests never share a year: one year has one approved set of dues.
  const year = randomInt(2010, 2017);
  await approvedDues(fees, year, 'renewal', 'expired');

  // The Membership Director prepares the dates. Nothing is filled in.
  const renewals = '/staff/membership/renewals';
  await directorPage!.goto(renewals);
  const draft = card(directorPage!, 'Prepare renewal dates');
  await expect(draft.getByLabel('First day members can renew')).toHaveValue('');
  await draft.getByLabel('Approved fees').selectOption({ label: `${year}: ${fees}, version 1` });
  await draft.getByLabel('First day members can renew').fill(day(-3));
  await draft.getByLabel('Last day to pay').fill(day(20));
  await draft.getByLabel('Reminder days').fill('not a day');
  await draft.getByRole('button', { name: 'Start the draft' }).click();
  await expect(draft.getByRole('alert')).toContainText('Check each field');
  await draft.getByLabel('Reminder days').fill(`${day(5)}\n${day(10)}`);
  await draft.getByRole('button', { name: 'Start the draft' }).click();
  const title = `Renewal for ${year}, version 1`;
  const cycle = card(directorPage!, title);
  await cycle.getByLabel('Reason').fill('Invented minute 1');
  await cycle.getByRole('button', { name: 'Send for approval' }).click();
  await expect(cycle.getByText('Waiting for approval')).toBeVisible();

  await presidentPage!.goto('/staff/renewals');
  const decision = card(presidentPage!, title);
  await decision.getByLabel('Decision').selectOption('approved');
  await decision.getByLabel('Reason').fill('Invented minute 1');
  await decision.getByRole('button', { name: 'Record the decision' }).click();
  await expect(decision.getByRole('button', { name: 'Stop this renewal' })).toBeVisible();

  // The member reviews, confirms and sees what to pay. No money is taken.
  await page.goto('/member');
  await page.getByRole('link', { name: 'Start your renewal' }).click();
  await expect(page.locator('[aria-current="step"]')).toContainText('Review details');
  await expect(page.getByRole('main')).toContainText('NGN 1,234.50');
  await page.getByRole('button', { name: 'Confirm dues' }).click();
  await expect(page.locator('[aria-current="step"]')).toContainText('Pay');
  await expect(page.getByRole('button', { name: 'Pay online' })).toBeVisible();
  const invoice = (await page.getByRole('heading', { name: /^Invoice INV-/ }).innerText()).replace(
    'Invoice ',
    '',
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: `Invoice ${invoice}` })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Confirm dues' })).toHaveCount(0);

  // Someone on a review hold is told what happens next, without figures.
  await heldPage!.goto('/member/renewal');
  await expect(heldPage!.getByText('waiting for a check')).toBeVisible();
  await expect(heldPage!.getByRole('main')).not.toContainText('NGN');

  // Finance issues for someone who will not confirm, and asks to excuse the first member.
  await financePage!.goto('/staff/finance/renewals');
  const late = financePage!.getByRole('checkbox', { name: new RegExp(`Late ${id} Example`) });
  while (!(await late.count()))
    await financePage!.getByRole('link', { name: 'Next', exact: true }).click();
  await late.check();
  await financePage!.getByRole('button', { name: 'Issue the invoices' }).click();
  await expect(financePage!.getByText('Issued: 1.')).toBeVisible();
  await latePage!.goto('/member/renewal');
  await expect(latePage!.locator('[aria-current="step"]')).toContainText('Pay');

  await financePage!.goto(`/staff/finance/invoices?item=${invoice}`);
  await financePage!.getByLabel('Why the balance should be excused').fill('Invented reason');
  await financePage!.getByRole('button', { name: 'Ask for an exemption' }).click();
  await expect(financePage!.getByText(/EXM-\d+, NGN 1,234.50: Waiting/)).toBeVisible();

  // The unpaid list is filtered, recorded and downloaded by the Membership Director only.
  await directorPage!.goto(renewals);
  await directorPage!.getByLabel('Search').fill(id);
  await directorPage!.getByRole('button', { name: 'Search' }).click();
  await expect(directorPage!.getByRole('cell', { name: `Held ${id} Example` })).toBeVisible();
  await directorPage!
    .getByLabel('Membership year', { exact: true })
    .selectOption({ label: String(year) });
  await directorPage!.getByLabel('Reason for the download').fill('Invented follow-up');
  const [file] = await Promise.all([
    directorPage!.waitForEvent('download'),
    directorPage!.getByRole('button', { name: 'Download the list' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe(`unpaid-members-${year}.csv`);

  // The President excuses the balance, which renews the member at once.
  await presidentPage!.goto('/staff/renewals');
  const exemption = card(presidentPage!, /^Exemption EXM-/).filter({
    hasText: `Mine ${id} Example`,
  });
  await exemption.getByLabel('Decision').selectOption('approved');
  await exemption.getByLabel('Reason').fill('Invented minute 2');
  await exemption.getByRole('button', { name: 'Record the decision' }).click();
  await expect(exemption).toHaveCount(0);
  await page.goto('/member/renewal');
  await expect(page.locator('[aria-current="step"]')).toContainText('Receipt and status');
  await expect(page.getByText(`Your membership for ${year} is recorded`)).toBeVisible();
  expect(
    await db.$count(membershipTerm, eq(membershipTerm.memberId, mine.memberId)),
    'last year and this year',
  ).toBe(2);

  // Stopping the year closes it for everyone, so that no other test meets it.
  await presidentPage!.reload();
  const running = card(presidentPage!, title);
  await running.getByLabel('Reason').fill('End of the test');
  await running.getByRole('button', { name: 'Stop this renewal' }).click();
  await expect(running).toHaveCount(0);
  await heldPage!.reload();
  await expect(heldPage!.getByText('Renewals are not open here yet')).toBeVisible();
});

test('an existing member claims their record, renews, pays and keeps the Chapter ID', async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);
  const [directorPage, presidentPage] = [await browser.newPage(), await browser.newPage()];
  const director = await signInAs(directorPage.request, 'membership_director');
  await signInAs(presidentPage.request, 'president');
  const id = tag();
  const email = `existing-${id}@example.test`;
  const record = await createRecord(`Existing ${id} Example`);
  await db
    .update(membershipTerm)
    .set({ endedEarlyOn: day(-10), endReason: 'Browser test' })
    .where(eq(membershipTerm.memberId, record.id));
  // The verified ICF Global status, as an approved report leaves it.
  await db.insert(globalStatusCheck).values({
    memberId: record.id,
    status: 'valid',
    validUntil: day(200),
    source: 'Invented report',
    recordedBy: director.id,
    recordedAt: new Date(),
  });
  const [fees, year] = [`Invented fees ${id}`, randomInt(2017, 2024)];
  await approvedDues(fees, year, 'renewal', 'valid');

  const renewals = '/staff/membership/renewals';
  await directorPage.goto(renewals);
  const draft = card(directorPage, 'Prepare renewal dates');
  await draft.getByLabel('Approved fees').selectOption({ label: `${year}: ${fees}, version 1` });
  await draft.getByLabel('First day members can renew').fill(day(-3));
  await draft.getByLabel('Last day to pay').fill(day(20));
  await draft.getByRole('button', { name: 'Start the draft' }).click();
  const title = `Renewal for ${year}, version 1`;
  const cycle = card(directorPage, title);
  await cycle.getByLabel('Reason').fill('Invented minute 3');
  await cycle.getByRole('button', { name: 'Send for approval' }).click();
  await expect(cycle.getByText('Waiting for approval')).toBeVisible();
  await presidentPage.goto('/staff/renewals');
  const decision = card(presidentPage, title);
  await decision.getByLabel('Decision').selectOption('approved');
  await decision.getByLabel('Reason').fill('Invented minute 3');
  await decision.getByRole('button', { name: 'Record the decision' }).click();
  await expect(decision.getByRole('button', { name: 'Stop this renewal' })).toBeVisible();

  await directorPage.goto(`/staff/membership/members?item=${record.id}`);
  await directorPage.getByText('Invite the member to this record').click();
  await directorPage.getByLabel('Email', { exact: true }).fill(email);
  await directorPage.getByLabel('Reason').locator('visible=true').fill('Confirmed by phone');
  await directorPage.getByRole('button', { name: 'Send the invitation' }).click();
  await expect(directorPage.getByText(`Invited: ${email}`)).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(await linkSentTo(email));
  await page.getByLabel('New password', { exact: true }).fill('a-new-synthetic-password');
  await page.getByLabel('New password again').fill('a-new-synthetic-password');
  await page.getByRole('button').last().click();
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('a-new-synthetic-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/account\/claim$/);
  await page.getByRole('button', { name: 'Yes, this is my record' }).click();
  await expect(page).toHaveURL(/\/member\/profile$/);
  await expect(page.getByText(record.chapterId!, { exact: true })).toBeVisible();
  await shot(page, 'renewal-1-claimed');

  await page.goto('/member/renewal');
  await expect(page.getByRole('main')).toContainText('NGN 1,234.50');
  await page.getByRole('button', { name: 'Confirm dues' }).click();
  await page.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('link', { name: 'Continue to the payment page' }).click();
  await page.getByRole('button', { name: 'The payment succeeds' }).click();
  await expect(page.getByText('Your payment is recorded')).toBeVisible({ timeout: 20_000 });
  await expect(async () => {
    await page.goto('/member/renewal');
    await expect(page.getByText(`Your membership for ${year} is recorded`)).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 30_000 });
  await shot(page, 'renewal-2-renewed');
  await page.goto('/payment/receipts');
  await expect(page.getByRole('main')).toContainText(/RCT-\d{6}/);
  await shot(page, 'renewal-3-receipt');
  await page.goto('/member/profile');
  await expect(page.getByText(record.chapterId!, { exact: true })).toBeVisible();
  expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, record.id))).toBe(2);

  // Stopping the year closes it for everyone, so that no other test meets it.
  await presidentPage.reload();
  const running = card(presidentPage, title);
  await running.getByLabel('Reason').fill('End of the test');
  await running.getByRole('button', { name: 'Stop this renewal' }).click();
  await expect(running).toHaveCount(0);
});

test('the unpaid list is refused to everyone else and to other sites', async ({ browser }) => {
  const visitor = await browser.newContext();
  const origin = process.env.APP_URL!;
  const ask = (who: typeof visitor, from = origin) =>
    who.request.post('/api/renewals', {
      headers: { origin: from },
      form: { cycle: 'x', who: 'members', reason: 'Not allowed' },
      maxRedirects: 0,
    });
  expect((await ask(visitor)).headers().location).toBe(`${origin}/sign-in`);
  for (const role of ['member', 'membership_support', 'finance_director', 'president'] as const) {
    const who = await browser.newContext();
    await signInAs(who.request, role);
    expect((await ask(who)).headers().location, role).toBe(`${origin}/no-access`);
  }
  const director = await browser.newContext();
  await signInAs(director.request, 'membership_director');
  expect((await ask(director, 'https://elsewhere.example')).status()).toBe(403);
  expect((await ask(director)).status()).toBe(400);
  expect((await director.request.get('/api/renewals')).status()).toBe(405);
});
