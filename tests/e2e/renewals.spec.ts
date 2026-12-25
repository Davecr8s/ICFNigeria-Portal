import { randomBytes, randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  feeRule,
  feeSchedule,
  globalStatusCheck,
  member,
  membershipTerm,
} from '../../src/platform/database/schema';
import { createAccount, signInAs } from './accounts';

const tag = () => randomBytes(4).toString('hex');
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
const db = getDatabase();

const card = (page: Page, title: string | RegExp) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title }) });

/** Approved renewal fees for an invented year whose period has started (D02, D03). */
async function approvedFees(name: string, year: number) {
  const [drafter, president] = [
    await createAccount('finance_director'),
    await createAccount('president'),
  ];
  await db.transaction(async (tx) => {
    const [schedule] = await tx
      .insert(feeSchedule)
      .values({
        name,
        version: 1,
        currency: 'NGN',
        effectiveFrom: day(0),
        renewalYear: year,
        termStartsOn: day(-5),
        termEndsOn: day(300),
        dueDays: 14,
        draftedBy: drafter.id,
      })
      .returning();
    const id = schedule!.id;
    await tx.insert(feeRule).values({
      scheduleId: id,
      code: tag(),
      purpose: 'renewal',
      description: 'Invented renewal',
      amountMinor: 123_450n,
      tierCode: 'T1',
      tierName: 'Invented tier',
      globalStatuses: ['expired'],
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
    const this_ = eq(feeSchedule.id, id);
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
  const year = randomInt(2010, 2024);
  await approvedFees(fees, year);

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
  await expect(page.getByRole('main')).toContainText('Online payment is not open here yet');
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
