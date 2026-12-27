import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createRecord, letters, signInAs } from './accounts';
import { emailsTo, linkSentTo } from './mail';
import { shot } from './shot';
import { openPage } from './open';

const password = 'a-new-synthetic-password';
const queue = '/staff/membership/activation';
const closed = 'http://localhost:3211';

async function ask(page: Page, name: string, email: string, chapterId = '') {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Activate your account.' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Chapter ID').fill(chapterId);
  await page.getByRole('button', { name: 'Send my request' }).click();
  const answer = page.getByRole('main').getByRole('status').filter({ hasText: 'Check your email' });
  await expect(answer).toBeVisible();
  return answer.innerText();
}

test('an existing member asks for an account, Membership invites them, and they claim their record', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const record = await createRecord(`Existing ${letters()} Example`);
  const email = `existing-${letters().toLowerCase()}@example.test`;
  const known = await ask(page, record.fullName, email, record.chapterId!);
  const link = await linkSentTo(email);

  // Somebody without a record gets the same answer.
  const stranger = await (await browser.newContext()).newPage();
  expect(
    await ask(
      stranger,
      'Nobody Example',
      `nobody-${letters().toLowerCase()}@example.test`,
      'T-NONE',
    ),
  ).toBe(known);
  await stranger.close();

  const director = await (await browser.newContext()).newPage();
  await signInAs(director.request, 'membership_director');
  const find = () => director.goto(`${queue}?q=${encodeURIComponent(email)}`);
  await find();
  await expect(director.getByRole('main')).not.toContainText(record.fullName);

  await page.goto(link);
  await page.getByRole('button', { name: 'Confirm the request' }).click();
  await expect(page.getByText('Membership has your request')).toBeVisible();

  await find();
  await director.getByRole('row').nth(1).getByRole('link').click();
  await expect(director.getByText('Same Chapter ID')).toBeVisible();
  await shot(director, 'p30a-account-request');
  await director.getByRole('link', { name: record.fullName }).click();
  // The page before has the same words.
  await expect(director.getByRole('heading', { level: 1, name: record.fullName })).toBeVisible();
  await director.getByText('Invite the member to this record').click();
  await director.getByLabel('Email', { exact: true }).fill(email);
  await director.getByLabel('Reason').locator('visible=true').fill('Confirmed by phone');
  await director.getByRole('button', { name: 'Send the invitation' }).click();
  await expect(director.getByText(`Invited: ${email}`)).toBeVisible();
  await find();
  await expect(director.getByRole('row').nth(1)).toContainText('Invited');

  const invited = async () =>
    (await emailsTo(email)).find(({ text }) => text.includes('for=activate'))?.text ?? '';
  await expect.poll(invited, { timeout: 20_000 }).not.toBe('');
  const invitation = (await invited()).match(/https?:\S+/)![0];
  await page.goto(invitation);
  await expect(page.getByText('confirm that the member record is yours')).toBeVisible();
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('New password again').fill(password);
  await page.getByRole('button', { name: 'Save the password' }).click();
  await expect(page.getByText('Sign in to confirm your member record.')).toBeVisible();
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Yes, this is my record' }).click();
  await expect(page).toHaveURL(/\/member\/profile$/);
  await expect(page.getByText(record.chapterId!, { exact: true })).toBeVisible();
  await director.close();
});

test('requests for an account are closed with the invitations, and hidden from other roles', async ({
  page,
}) => {
  await page.goto(`${closed}/activate`);
  await expect(page.getByText('are not open yet')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  const answer = await page.request.post(`${closed}/api/activate`, {
    data: { name: 'Ada Example', email: 'closed@example.test' },
    headers: { origin: closed },
  });
  expect(answer.status()).toBe(403);
  await page.goto('/activate/confirm?token=wrong');
  await page.getByRole('button', { name: 'Confirm the request' }).click();
  await expect(page.getByText('This link does not work')).toBeVisible();
  await page.goto(queue);
  await expect(page).toHaveURL(/\/sign-in/);
  await signInAs(page.request, 'finance_director');
  await page.goto(queue);
  await expect(page).toHaveURL(/\/no-access/);
});

test('an account request fits every screen size', async ({ page }) => {
  await signInAs(page.request, 'membership_support');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [queue, '/activate', '/activate/confirm?token=x', '/sign-in']) {
      await openPage(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
