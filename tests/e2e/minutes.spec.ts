import { readFile } from 'node:fs/promises';
import { and, eq } from 'drizzle-orm';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { auditEvent, storedFile } from '../../src/platform/database/schema';
import { pdf } from '../sample-files';
import { letters, signInAs } from './accounts';
import { card } from './invoices';
import { shot } from './shot';

// Every meeting, decision and name here is invented.
const db = getDatabase();
const phone = { width: 390, height: 844 };
const open = async (browser: Browser) => (await browser.newContext({ viewport: phone })).newPage();
const papers = (page: Page) => card(page, 'Send a file');

/** Sends a PDF and waits until the worker has let it out. */
async function sendPaper(page: Page, name: string) {
  await papers(page)
    .getByLabel('Minutes')
    .setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf(`/Title (${name})`) });
  await papers(page).getByRole('button', { name: 'Send file' }).click();
  await expect(papers(page).getByText('It is being checked')).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.locator('select[name=file] option', { hasText: name })).toHaveCount(1, {
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
}
const choose = async (page: Page, select: string, words: string) => {
  const value = await page
    .locator(`select[name=${select}] option`, { hasText: words })
    .getAttribute('value');
  await page.locator(`select[name=${select}]`).selectOption(value);
};

test('the Membership Director approves minutes while the President is away', async ({
  page,
  browser,
}) => {
  const word = letters();
  const title = `Invented meeting ${word}`;
  const [director, president] = [await open(browser), await open(browser)];
  await signInAs(page.request, 'secretary', `Secretary ${word}`);
  await signInAs(director.request, 'membership_director', `Director ${word}`);
  await signInAs(president.request, 'president', `President ${word}`);
  await page.goto('/staff/governance?meeting=new');
  await sendPaper(page, `minutes-${word}.pdf`);
  await page.getByLabel('Meeting', { exact: true }).fill(title);
  await page.getByLabel('Held on').fill('2026-02-03');
  await choose(page, 'file', `minutes-${word}`);
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await card(page, 'Send for approval').getByLabel('Reason').fill('Ready to read');
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(card(page, 'Who decides')).toContainText('Membership Director');

  await director.goto('/staff');
  await director.getByRole('link', { name: /Minutes waiting for the President/ }).click();
  const one = card(director, title);
  const download = director.waitForEvent('download');
  const address = director.waitForRequest((request) => request.url().includes('/api/files/'));
  await one.getByRole('button', { name: `Download the minutes of ${title}` }).click();
  await download;
  const link = (await address).url();
  for (const width of [320, 1440]) {
    await director.setViewportSize({ width, height: 900 });
    const overflow = await director.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
  }
  await one.getByLabel('Decision').selectOption('approved');
  await one.getByLabel('Reason').fill('Read and compared');
  await one.getByLabel('Why you stand in for the President').fill('The President travels');
  await one.getByRole('button', { name: 'Record the decision' }).click();
  await expect(card(director, title)).toHaveCount(0);
  expect((await director.request.get(link)).status()).toBe(404);

  await page.reload();
  await expect(card(page, 'Versions and approvals')).toContainText(
    'Standing in for the President: The President travels',
  );
  await president.goto('/account/messages');
  await expect(president.getByText('Someone stood in for you').first()).toBeVisible();
});

test('minutes go from the Secretary to the President to the Board, and to nobody else', async ({
  page,
  browser,
}) => {
  test.slow();
  const word = letters();
  const title = `Invented meeting ${word}`;
  const [president, board, member, finance] = [
    await open(browser),
    await open(browser),
    await open(browser),
    await open(browser),
  ];
  await signInAs(page.request, 'secretary', `Secretary ${word}`);
  await signInAs(president.request, 'president');
  await signInAs(board.request, 'board_member', `Reader ${word}`);
  await signInAs(member.request, 'member');
  await signInAs(finance.request, 'finance_director');

  await page.goto('/staff/governance');
  await page.getByRole('link', { name: 'Add minutes' }).click();
  await sendPaper(page, `minutes-${word}.pdf`);
  await sendPaper(page, `private-${word}.pdf`);
  await page.getByLabel('Meeting', { exact: true }).fill(title);
  await page.getByLabel('Held on').fill('2026-02-03');
  await page.locator('select[name=audience]').selectOption('board');
  await choose(page, 'file', `minutes-${word}`);
  await choose(page, 'attach', `private-${word}`);
  await page.getByLabel('Name of the new attachment').fill('Private paper');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  const meeting = page.url();

  // A draft is the Secretary's alone.
  await president.goto(meeting);
  await expect(president.getByRole('main')).not.toContainText(title);
  await card(page, 'Send for approval').getByLabel('Reason').fill('Ready to read');
  await page.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText('Waiting for approval').first()).toBeVisible();
  await board.goto('/board/minutes');
  await expect(board.getByRole('main')).not.toContainText(title);

  await president.goto('/staff/governance?status=waiting');
  await president.getByRole('link', { name: title }).click();
  const decide = card(president, 'Your decision');
  await decide.getByLabel('Decision').selectOption('approved');
  await decide.getByLabel('Reason').fill('Read and compared');
  await decide.getByRole('button', { name: 'Record the decision' }).click();
  await expect(president.getByText('Open to the Board')).toBeVisible();

  // The Board finds it by a word, reads the minutes, and sees nothing of the private paper.
  await board.goto('/board/minutes');
  await board.getByRole('searchbox', { name: 'Search' }).fill(word);
  await board.getByRole('button', { name: 'Search' }).click();
  await expect(board.getByRole('row').filter({ hasText: title })).toBeVisible();
  await shot(board, 'minutes-for-the-board');
  await expect(board.getByRole('main')).not.toContainText('Private paper');
  const address = board.waitForRequest((request) => request.url().includes('/api/files/'));
  const download = board.waitForEvent('download');
  await board.getByRole('button', { name: `Download the minutes of ${title}` }).click();
  const saved = await download;
  expect(await readFile(await saved.path())).toEqual(pdf(`/Title (minutes-${word}.pdf)`));
  const link = (await address).url();

  // The direct address, bare or copied, opens for no one else.
  const [paper] = await db
    .select({ id: storedFile.id })
    .from(storedFile)
    .where(eq(storedFile.originalName, `private-${word}.pdf`));
  const visitor = await browser.newContext();
  for (const request of [member.request, finance.request, visitor.request])
    for (const to of [link, link.split('?')[0]!, `/api/files/${paper!.id}`])
      expect((await request.get(to)).status()).toBe(404);
  expect((await board.request.get(`/api/files/${paper!.id}`)).status()).toBe(404);
  for (const other of [member, finance])
    for (const to of [meeting, '/board/minutes', '/staff/governance/decisions']) {
      await other.goto(to);
      await expect(other.getByRole('main')).not.toContainText(word);
    }

  // A decision from these minutes.
  await page.goto('/staff/governance/decisions?decision=new');
  await choose(page, 'minutes', title);
  await page.getByLabel('Summary').fill(`Invented decision ${word}`);
  await page.getByLabel('Decided on').fill('2026-02-03');
  await page.getByRole('button', { name: 'Record it' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^DEC-\d{5}$/);
  await board.reload();
  await expect(
    board.getByRole('row').filter({ hasText: `Invented decision ${word}` }),
  ).toBeVisible();
  await page.goto(`/staff/governance/decisions?q=${word}&from=2026-02-03&to=2026-02-03`);
  const box = card(page, 'Download the register');
  await box.getByLabel('Reason for the download').fill('Browser test');
  const file = page.waitForEvent('download');
  await box.getByRole('button', { name: 'Download the file' }).click();
  expect(await readFile(await (await file).path(), 'utf8')).toContain(`Invented decision ${word}`);

  // Closed at once: even the link that worked a moment ago is refused.
  await page.goto(meeting);
  await card(page, 'What the Board can read').getByLabel('Reason').fill('Names a member');
  await page.getByRole('button', { name: 'Close it to the Board' }).click();
  await expect(page.getByText('The Board cannot read these minutes')).toBeVisible();
  expect((await board.request.get(link)).status()).toBe(404);
  await board.reload();
  await expect(board.getByRole('main')).not.toContainText(title);

  // The President sees who opened it, and who was refused.
  await president.goto(meeting);
  const openings = president.getByRole('table', { name: /^Who opened these papers/ });
  await expect(openings.getByRole('row').filter({ hasText: `Reader ${word}` })).toHaveCount(3);
  await expect(openings).toContainText('Downloaded');
  await expect(openings).toContainText('Refused');
  const [viewed] = await db
    .select({ id: auditEvent.id })
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.action, 'minutes.viewed'),
        eq(auditEvent.targetId, new URL(meeting).searchParams.get('meeting')!),
      ),
    )
    .limit(1);
  expect(viewed).toBeDefined();
  for (const width of [320, 390, 768, 1440])
    for (const reader of [page, president]) {
      await reader.setViewportSize({ width, height: 900 });
      const overflow = await reader.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
    }
});
