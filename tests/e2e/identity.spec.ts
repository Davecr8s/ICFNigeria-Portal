import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { pdf } from '../sample-files';
import { createRecord, signInAs } from './accounts';
import { emailsTo, linkSentTo } from './mail';
import { openPage } from './open';

const members = '/staff/membership/members';
const tag = () => randomBytes(4).toString('hex').toUpperCase();
const password = process.env.SEED_PASSWORD!;
const today = () => new Date().toISOString().slice(0, 10);
const open = (page: Page, id: string) => page.goto(`${members}?item=${id.toUpperCase()}`);
const proof = { name: 'proof.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf()) };

async function decide(page: Page, choice: string) {
  await page.getByLabel('Decision').selectOption({ label: choice });
  await page.getByLabel('Reason', { exact: true }).first().fill('Checked against the document');
  await page.getByRole('button', { name: 'Record the decision' }).click();
}

test('a member corrects their Global ID, the Director approves, and the Chapter ID stays', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const id = tag();
  const { name } = await signInAs(page.request, 'member', `Member ${id} Example`);
  await page.goto('/member/profile');
  const chapterId = (await page.getByText(/^T-[A-Z]{8}$/).innerText()).trim();
  await page.getByText('Add, change or renew your ICF Global ID').click();
  await page.getByLabel('ICF Global ID', { exact: true }).fill(`g${id}`);
  await page.getByLabel('Date of the evidence').fill(today());
  await page
    .getByLabel('Valid until')
    .first()
    .fill(`${new Date().getFullYear() + 1}-06-30`);
  await page.getByLabel('Reason').first().fill('My number was missing');
  await page.getByLabel('Credential or supporting document').first().setInputFiles(proof);
  await page.getByRole('button', { name: 'Send to Membership' }).first().click();
  await expect(page.getByText('Waiting for Membership.')).toBeVisible();
  // Until someone approves, the record shows what it showed before.
  await expect(page.getByText('None verified')).toBeVisible();

  const staff = await (await browser.newContext()).newPage();
  await signInAs(staff.request, 'membership_director');
  await staff.goto(`${members}?q=${encodeURIComponent(name)}`);
  await expect(staff.getByRole('cell').getByText('Change waiting')).toBeVisible();
  await staff.getByRole('link', { name: chapterId }).click();
  await expect(staff.getByText('(the member)')).toBeVisible();
  // The worker checks the document first.
  await expect(async () => {
    await staff.reload();
    await expect(staff.getByRole('button', { name: 'Download proof.pdf' })).toBeVisible();
  }).toPass({ timeout: 20_000 });
  await decide(staff, 'Approve');
  await expect(staff.getByRole('heading', { name: 'Earlier requests' })).toBeVisible();
  await expect(staff.getByText(`ICF Global ID G${id} verified`)).toBeVisible();

  await page.reload();
  await expect(page.getByText(`G${id}`, { exact: true })).toBeVisible();
  await expect(page.getByText(chapterId, { exact: true })).toBeVisible();
  await expect(page.getByText('Checked against the document')).toBeVisible();
});

test('a doubtful duplicate is held, and only the reason to refuse it is offered', async ({
  page,
  browser,
}) => {
  const id = tag();
  const kept = await createRecord(`Twin ${id} Example`);
  const twin = await createRecord(`Twin ${id} Example`, { pending: true });
  await signInAs(page.request, 'membership_support');
  await open(page, kept.id);
  await expect(page.getByRole('heading', { name: 'May be the same person' })).toBeVisible();
  await page.getByText('Join a duplicate to this record').click();
  await page.getByLabel('Number of the duplicate').fill(twin.id.slice(0, 8).toUpperCase());
  await page.getByLabel('What shows that it is one person').selectOption('name_or_email');
  await page.getByLabel('Reason').locator('visible=true').fill('They have the same name');
  await page.getByRole('button', { name: 'Ask for approval' }).locator('visible=true').click();
  await expect(page.getByText('Held. It cannot be approved for now.')).toBeVisible();
  // Support prepares and never decides.
  await expect(page.getByRole('button', { name: 'Record the decision' })).toHaveCount(0);

  const director = await (await browser.newContext()).newPage();
  await signInAs(director.request, 'membership_director');
  await open(director, kept.id);
  await expect(director.getByText('does not prove that this is one person')).toBeVisible();
  await expect(director.getByLabel('Decision').getByRole('option')).toHaveText([
    'Choose',
    'Do not approve',
  ]);
  await decide(director, 'Do not approve');
  await expect(director.getByRole('heading', { name: 'Earlier requests' })).toBeVisible();
  await open(director, twin.id);
  await expect(director.getByText('Pending', { exact: true }).first()).toBeVisible();
});

test('an existing member is invited, chooses a password and claims their own record', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const id = tag();
  const email = `invited-${id.toLowerCase()}@example.test`;
  const record = await createRecord(`Invited ${id} Example`);
  await signInAs(page.request, 'membership_director');
  await open(page, record.id);
  await page.getByText('Invite the member to this record').click();
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page
    .getByLabel('Reason')
    .locator('visible=true')
    .fill('Confirmed by phone with the member');
  await page.getByRole('button', { name: 'Send the invitation' }).click();
  await expect(page.getByText(`Invited: ${email}`)).toBeVisible();

  const theirs = await (await browser.newContext()).newPage();
  await theirs.goto(await linkSentTo(email));
  await theirs.getByLabel('New password', { exact: true }).fill(password);
  await theirs.getByLabel('New password again').fill(password);
  await theirs.getByRole('button').last().click();
  await expect(theirs.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
  await theirs.goto('/sign-in');
  await theirs.getByLabel('Email').fill(email);
  await theirs.getByLabel('Password').fill(password);
  await theirs.getByRole('button', { name: 'Sign in' }).click();
  await expect(theirs).toHaveURL(/\/account\/claim$/);
  await expect(theirs.getByText(record.fullName)).toBeVisible();
  await theirs.getByRole('button', { name: 'Yes, this is my record' }).click();
  await expect(theirs).toHaveURL(/\/member\/profile$/);
  await expect(theirs.getByText(record.chapterId!, { exact: true })).toBeVisible();
  await theirs.goto('/account/claim');
  await expect(theirs.getByText('No record is waiting for you')).toBeVisible();
});

test('the President suspends on the Director’s request, and it works on the next click', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const id = tag();
  const person = await signInAs(page.request, 'member', `Suspended ${id} Example`);
  await page.goto('/member/events');
  await expect(page.getByRole('heading', { name: 'Learning and events' })).toBeVisible();

  const director = await (await browser.newContext()).newPage();
  await signInAs(director.request, 'membership_director');
  await director.goto(`${members}?q=${encodeURIComponent(person.name)}`);
  await director.getByRole('row').nth(1).getByRole('link').click();
  await director.getByText('Suspend, lift a suspension or close').click();
  await director.getByLabel('New Chapter status').selectOption('Suspended');
  await director.getByLabel('Reason').locator('visible=true').fill('Decided in an invented case');
  await director.getByRole('button', { name: 'Ask for approval' }).locator('visible=true').click();
  await expect(director.getByRole('heading', { name: 'Change the Chapter status' })).toBeVisible();

  const president = await (await browser.newContext()).newPage();
  await signInAs(president.request, 'president');
  await president.goto('/staff/status');
  const card = president.locator('section').filter({ hasText: person.name });
  await card.getByLabel('Decision').selectOption('approved');
  await card.getByLabel('Reason', { exact: true }).fill('Agreed with the Director');
  await card.getByRole('button', { name: 'Record the decision' }).click();
  await expect(card.getByLabel('Decision')).toHaveCount(0);
  await expect(card).toContainText('Approved by');

  const response = await page.request.get('/member/events', { maxRedirects: 0 });
  expect([response.status(), response.headers().location]).toEqual([
    307,
    '/no-access?reason=membership',
  ]);
  await page.goto('/member/events');
  await page.getByRole('link', { name: 'See your profile' }).click();
  await expect(page.getByText('Your membership is suspended')).toBeVisible();
  // The internal reason is not shown.
  await expect(page.getByText('invented case')).toHaveCount(0);
});

test('a member moves their sign-in to a new email', async ({ page, request }) => {
  // Its own address, so tests running beside it do not use up its share of sign-ins.
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  const id = tag();
  const { email } = await signInAs(page.request, 'member');
  const next = `moved-${id.toLowerCase()}@example.test`;
  await page.goto('/account/security');
  await page.getByLabel('New email').fill(next);
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('Open the link we sent to the new address')).toBeVisible();
  const link = await linkSentTo(next);
  // Opening it is not enough, because mail scanners open links too.
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Confirm your new email' })).toBeVisible();
  const token = new URL(link).searchParams.get('token');
  const strange = await request.post('/api/email-change', {
    data: { token },
    headers: { origin: 'https://elsewhere.example' },
  });
  expect(strange.status()).toBe(403);
  await page.getByRole('button', { name: 'Use this address' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.getByLabel('Email').fill(next);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/member$/);
  await expect
    .poll(async () => (await emailsTo(email))[0]?.text ?? '', { timeout: 20_000 })
    .toContain('no longer signs in');
  await page.goto(link);
  await page.getByRole('button', { name: 'Use this address' }).click();
  await expect(page.getByText('This link does not work')).toBeVisible();
});

test('member records fit every screen size', async ({ page }) => {
  await signInAs(page.request, 'membership_director');
  const record = await createRecord(`Averylongname${tag()} Example`);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      members,
      `${members}?item=${record.id.toUpperCase()}`,
      '/account/claim',
      '/email-change',
    ]) {
      await openPage(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('nobody can be invited while invitations are closed, and the page says why', async ({
  page,
}) => {
  const closed = 'http://localhost:3211';
  const record = await createRecord(`Early ${tag()} Example`);
  await signInAs(page.request, 'membership_director');
  await page.goto(`${closed}${members}?item=${record.id.toUpperCase()}`);
  await expect(page.getByText('Invitations are not open yet')).toBeVisible();
  await expect(page.getByText('Invite the member to this record')).toHaveCount(0);
  await expect(page.getByText('Offer to an existing account')).toHaveCount(0);
});
