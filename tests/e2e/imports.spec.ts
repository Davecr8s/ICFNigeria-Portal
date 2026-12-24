import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './accounts';

const path = '/staff/membership/imports';
const tag = () => randomBytes(4).toString('hex').toUpperCase();
const showing = (page: Page, name: string) =>
  expect(page.getByRole('heading', { name, exact: false }).first()).toBeVisible({
    timeout: 30_000,
  });
const count = (page: Page, name: string) =>
  page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name, exact: true }) })
    .locator('span');

/** Sends a file, and opens the new import. */
async function add(page: Page, source: string, version: string, text: string) {
  await page.goto(path);
  await page.getByLabel('What the file is').selectOption(source);
  await page.getByLabel('Version').fill(version);
  await page.getByLabel('Date of the file').fill('2026-11-01');
  await page
    .getByLabel('File to import')
    .setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: 'Send file' }).click();
}
async function openImport(page: Page, version: string) {
  await expect(page.getByText('Received. Open it below')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: version });
  await row.getByRole('link').click();
  await showing(page, 'Which column is which?');
  return /IMP-[A-Z0-9-]+/.exec(page.url())![0];
}

test('support prepares a list, the Director decides, approves and downloads the log', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const supportPage = await (await browser.newContext()).newPage();
  await signInAs(supportPage.request, 'membership_support');
  await signInAs(page.request, 'membership_director');
  const id = tag();
  const rows = [
    'Member No,Member Name,Email address,Private notes',
    `T-${id},Import ${id},${id}@example.test,do not copy`,
    `T-A${id},Twin ${id},,do not copy`,
    `T-B${id},Twin ${id},,do not copy`,
    `T-C${id},,,do not copy`,
    `,Nobody ${id},,do not copy`,
  ].join('\n');

  await add(supportPage, 'Chapter Master List', `List ${id}`, rows);
  const reference = await openImport(supportPage, `List ${id}`);
  // The portal suggests columns, and a person confirms them.
  await expect(supportPage.getByLabel('Full name')).toHaveValue('Member Name');
  await supportPage.getByLabel('Chapter ID').selectOption('Member No');
  await supportPage.getByRole('button', { name: 'Check the file' }).click();
  await showing(supportPage, 'Totals: 5 rows');
  for (const [name, number] of [
    ['Ready', '1'],
    ['Possible duplicate', '2'],
    ['Rejected', '1'],
    ['Held', '1'],
    ['Conflict', '0'],
  ] as const)
    await expect(count(supportPage, name)).toHaveText(number);
  await expect(supportPage.getByText('Not copied: Private notes')).toBeVisible();
  await expect(supportPage.getByText('Only the Membership Director can approve')).toBeVisible();
  for (const name of ['Approve and commit', 'Download the log', 'Download list.csv'])
    await expect(supportPage.getByRole('button', { name })).toHaveCount(0);

  await page.goto(`${path}?item=${reference}&list=duplicate`);
  await expect(page.getByText('2 possible duplicates have no decision')).toBeVisible();
  await page.getByText('Decide about row 3').click();
  await page.getByLabel('Decision').first().selectOption('new_person');
  await page.getByLabel('Reason', { exact: true }).first().fill('Two people, confirmed by phone');
  await page.getByRole('button', { name: 'Record decision for row 3' }).click();
  await expect(page.getByText('1 possible duplicate has no decision')).toBeVisible();

  await page.locator('#approve-reason').fill('Checked against the list');
  const sent = page.waitForRequest((request) => 'next-action' in request.headers());
  await page.getByRole('button', { name: 'Approve and commit' }).click();
  await expect(page.getByText('After the approval')).toBeVisible();
  const outcome = (name: string) =>
    page.locator('dl > div').filter({ hasText: name }).getByRole('definition');
  await expect(outcome('New member records')).toHaveText('2');
  await expect(outcome('Left out')).toHaveText('3');

  await page.getByLabel('Reason for the download').fill('Test handover');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the log' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`${reference}.csv`);
  const log = await readFile(await file.path(), 'utf8');
  expect(log).toContain('member_created');
  expect(log).toContain(`T-${id}`);
  for (const secret of [`Import ${id}`, `Twin ${id}`, 'example.test', 'do not copy'])
    expect(log).not.toContain(secret);

  // The approval, sent again by support, is refused.
  const action = await sent;
  const again = await supportPage.request.post(path, {
    headers: {
      'next-action': action.headers()['next-action']!,
      'content-type': action.headers()['content-type']!,
      origin: process.env.APP_URL!,
    },
    data: action.postDataBuffer()!,
  });
  expect(await again.text()).toContain('Your role does not allow this');

  // The same file cannot come in twice.
  await add(supportPage, 'Chapter Master List', `Again ${id}`, rows);
  await expect(supportPage.getByText('This exact file is already here')).toBeVisible();
});

test('a report asks for the order of dates, and its sender cannot approve it', async ({ page }) => {
  test.setTimeout(90_000);
  await signInAs(page.request, 'membership_director');
  const id = tag();
  await add(
    page,
    'ICF Global report',
    `Report ${id}`,
    `Membership ID,Name,Expiry Date\nG${id},Stranger ${id},31/12/2027\n1.23E+11,Short ${id},31/12/2027`,
  );
  await openImport(page, `Report ${id}`);
  await page.getByLabel('ICF Global ID').selectOption('Membership ID');
  await page.getByLabel('Membership end date').selectOption('Expiry Date');
  await page.getByLabel('Order of day and month').selectOption('dmy');
  await page.getByRole('button', { name: 'Check the file' }).click();
  await showing(page, 'Totals: 2 rows');
  await expect(page.getByText('You uploaded this file, so another')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and commit' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Rejected' }).click();
  await expect(page.getByText('The spreadsheet shortened a long number')).toBeVisible();
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  }
  await page.getByText('Cancel this import').click();
  await page.locator('#cancel-reason').fill('Only a test');
  await page.getByRole('button', { name: 'Cancel import' }).click();
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
});

test('the log address refuses visitors, other sites and wrong roles', async ({ browser }) => {
  const origin = process.env.APP_URL!;
  const send = async (role: Parameters<typeof signInAs>[1] | null, from = origin) => {
    const { request } = await browser.newContext();
    if (role) await signInAs(request, role);
    const response = await request.post('/api/imports', {
      headers: { origin: from },
      form: { reference: 'IMP-AAAA-2222', reason: 'A good reason' },
      maxRedirects: 0,
    });
    expect(response.headers()['content-disposition'] ?? '').not.toContain('attachment');
    return response.status();
  };
  expect(await send(null)).not.toBe(200);
  expect(await send('membership_director', 'https://evil.example')).toBe(403);
  for (const role of ['membership_support', 'finance_director', 'member'] as const)
    expect(await send(role), role).not.toBe(200);
});
