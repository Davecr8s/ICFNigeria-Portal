import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { chapterStatusChange, member } from '../../src/platform/database/schema';
import { letters, signInAs } from './accounts';
import { card } from './invoices';
import { emailsTo } from './mail';
import { shot } from './shot';

// Every person, notice and resource is invented.
const db = getDatabase();
const phone = { width: 390, height: 844 };
const open = async (browser: Browser) => (await browser.newContext({ viewport: phone })).newPage();
const fits = async (page: Page) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
  }
};

test('a notice is written, approved by somebody else and read by a member after signing in', async ({
  page,
  browser,
}) => {
  test.slow();
  const word = letters();
  const [secretary, reader, other] = [
    await open(browser),
    await open(browser),
    await open(browser),
  ];
  // Lapsed, because other tests add active members at the same moment.
  const lapsed = await signInAs(reader.request, 'applicant', `Lapsed ${word}`);
  const [record] = await db
    .insert(member)
    .values({ fullName: lapsed.name, userId: lapsed.id, chapterId: `T-${word}` })
    .returning();
  await db
    .insert(chapterStatusChange)
    .values({ memberId: record!.id, toStatus: 'lapsed', reason: 'Browser test' });
  await signInAs(page.request, 'membership_support', `Writer ${word}`);
  await signInAs(secretary.request, 'secretary', `Secretary ${word}`);
  await signInAs(other.request, 'member');

  await page.goto('/staff/notices?notice=new');
  const words = card(page, 'What it says');
  await words.getByLabel('Title').fill(`Invented notice ${word}`);
  await words.getByLabel('Notice', { exact: true }).fill(`First line ${word}\n<b>Second line</b>`);
  await words.getByLabel('Active members').uncheck();
  await words.getByLabel('Lapsed members').check();
  await words.getByRole('button', { name: 'Save as a draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Invented notice ${word}`);
  const address = page.url();
  await expect(card(page, 'As members will read it')).toContainText('<b>Second line</b>');
  await expect(card(page, 'Who gets it, and when')).toContainText('Would get it now');
  await fits(page);
  const send = card(page, 'Send it for approval');
  await send.getByLabel('Why members need it').fill('Members asked for this');
  await send.getByRole('button', { name: 'Send for approval' }).click();
  await expect(card(page, 'As members will read it')).toContainText('Waiting for approval');
  await expect(page.getByRole('button', { name: 'Record decision' })).toHaveCount(0);

  await secretary.goto(address);
  const decide = card(secretary, 'Decide');
  await decide.getByLabel('Decision').selectOption('approved');
  await decide.getByLabel('Reason').fill('Read and agreed');
  await decide.getByRole('button', { name: 'Record decision' }).click();
  await expect(card(secretary, 'As members will read it')).toContainText('Approved, not sent yet');
  await fits(secretary);
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'tests/e2e/send-notices.ts']);

  // The email says that a notice waits. The words need a sign-in.
  await expect.poll(async () => (await emailsTo(lapsed.email)).length, { timeout: 30_000 }).toBe(1);
  expect(JSON.stringify(await emailsTo(lapsed.email))).not.toContain(word);
  await reader.goto('/account/messages');
  await reader.getByRole('link', { name: `Invented notice ${word}` }).click();
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText(`Invented notice ${word}`);
  await expect(reader.getByText(`First line ${word}`)).toBeVisible();
  await shot(reader, 'notice-read');
  const mine = reader.url();
  await fits(reader);

  // Somebody else with the address, and an active member who was not meant to get it.
  await other.goto(mine);
  await expect(other.getByText('This notice is not open to you')).toBeVisible();
  await expect(other.getByRole('main')).not.toContainText(word);
  await other.goto('/account/messages');
  await expect(other.getByRole('main')).not.toContainText(word);

  await page.goto(address);
  const result = card(page, 'What became of it');
  await expect(result).toContainText('Opened, or marked as read');
  await expect(result).not.toContainText(lapsed.name);
  await expect(page.getByRole('button', { name: 'Cancel the notice' })).toHaveCount(0);
});

test('a resource reaches current members after approval and is gone once removed', async ({
  page,
  browser,
}) => {
  test.slow();
  const word = letters();
  const [director, reader] = [await open(browser), await open(browser)];
  await signInAs(page.request, 'membership_support', `Writer ${word}`);
  await signInAs(director.request, 'membership_director', `Director ${word}`);
  await signInAs(reader.request, 'member', `Reader ${word}`);

  await page.goto('/staff/resources');
  const form = card(page, 'Add a resource');
  await form.getByLabel('Title').fill(`Invented page ${word}`);
  await form.getByLabel('What it is for').fill('Invented words for members');
  await form.getByLabel('Web address').fill('https://example.test/page');
  await form.getByLabel('Why members need it').fill('Members asked for this');
  await form.getByRole('button', { name: 'Send for approval' }).click();
  await expect(form.getByText('Sent for approval.')).toBeVisible();
  await fits(page);
  await reader.goto('/member/resources');
  await expect(reader.getByRole('main')).not.toContainText(word);

  await director.goto('/staff/resources');
  const row = director.getByRole('listitem').filter({ hasText: `Invented page ${word}` });
  await row.getByLabel('Decision').selectOption('approved');
  await row.getByLabel('Reason').first().fill('Checked');
  await row.getByRole('button', { name: 'Record decision' }).click();
  await expect(row).toContainText('Open to members');
  await fits(director);

  await reader.goto('/member');
  await reader.getByRole('link', { name: 'See the resources' }).click();
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Resources for members');
  await expect(reader.getByRole('link', { name: `Open Invented page ${word}` })).toHaveAttribute(
    'href',
    'https://example.test/page',
  );
  await fits(reader);

  await row.getByText('Take it away from members').click();
  await row.getByLabel('Reason').fill('No longer right');
  await row.getByRole('button', { name: 'Remove' }).click();
  await expect(row).toContainText('No longer right');
  await reader.reload();
  await expect(reader.getByRole('main')).not.toContainText(word);
});

test('the Board sees totals in four parts, and no way to a record, a notice or a file', async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await signInAs(page.request, 'board_member');
  await page.goto('/board');
  for (const part of ['Membership', 'Finance', 'Education', 'Governance'])
    await expect(page.getByRole('heading', { level: 2, name: part })).toBeVisible();
  const main = page.getByRole('main');
  await expect(main).toContainText('Decisions to carry out');
  await expect(main).toContainText('Handovers of an office');
  // Measures is the only page to go on to, and the only form chooses the days.
  await expect(main.getByRole('link')).toHaveCount(1);
  await expect(main.getByRole('button')).toHaveText(['Show']);
  await expect(main).not.toContainText(/@|INV-|Synthetic/);
  await fits(page);
  for (const path of [
    '/staff/notices',
    '/staff/resources',
    '/member/resources',
    '/staff/membership/members',
    '/staff/finance/invoices',
  ]) {
    await page.goto(path);
    await expect(main, path).not.toContainText('SAMPLE');
    await expect(page.getByRole('button', { name: /Download|Send|Save/ }), path).toHaveCount(0);
  }
});
