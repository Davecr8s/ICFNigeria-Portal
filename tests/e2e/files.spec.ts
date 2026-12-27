import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { pdf, testVirus } from '../sample-files';
import { largestFile } from '../../src/platform/files/kinds';
import { signInAs } from './accounts';

const origin = process.env.APP_URL!;
const document = (name: string, buffer: Buffer = pdf()) => ({
  name,
  mimeType: 'application/pdf',
  buffer,
});
const entry = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

/** Sends a file through the page and waits until the worker has decided. */
async function add(page: Page, name: string, buffer: Buffer, result: string) {
  await page.goto('/style-guide/files');
  await page.getByLabel('Credential or supporting document').setInputFiles(document(name, buffer));
  await page.getByRole('button', { name: 'Send file' }).first().click();
  await expect(page.getByText('It is being checked')).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(entry(page, name).getByText(result)).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test('a file is checked, downloaded by its owner only, and announced in Messages', async ({
  page,
  browser,
}) => {
  await signInAs(page.request, 'member');
  await add(page, 'cv.pdf', pdf(), 'Ready');

  const address = page.waitForRequest((request) => request.url().includes('/api/files/'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download cv.pdf' }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe('cv.pdf');
  expect(await readFile(await saved.path())).toEqual(pdf());

  // The link itself: for this session, and not once it has been changed.
  const link = (await address).url();
  const answer = await page.request.get(link);
  expect(answer.status()).toBe(200);
  expect(answer.headers()).toMatchObject({
    'content-disposition': expect.stringMatching(/^attachment/),
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, no-store',
    'content-security-policy': "default-src 'none'; sandbox",
  });
  const refused = await page.request.get(
    link.replace(/key=./, (start) => (start === 'key=-' ? 'key=A' : 'key=-')),
  );
  const bare = await page.request.get(link.split('?')[0]!);
  const missing = await page.request.get(
    `${origin}/api/files/00000000-0000-4000-8000-000000000000`,
  );
  const visitor = await (await browser.newContext()).request.get(link);
  const other = await browser.newContext();
  await signInAs(other.request, 'member');
  const copied = await other.request.get(link);
  const staff = await browser.newContext();
  await signInAs(staff.request, 'it_admin');
  const admin = await staff.request.get(link);
  const words = await missing.text();
  for (const response of [refused, bare, missing, visitor, copied, admin]) {
    expect(response.status()).toBe(404);
    expect(await response.text()).toBe(words);
  }

  await page.getByRole('link', { name: 'Messages (1 new)' }).click();
  await expect(page.getByText('Your file is ready')).toBeVisible();
  await page.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(page.getByRole('link', { name: 'Messages', exact: true })).toBeVisible();
});

test('a file with the test virus is refused, erased and explained', async ({ page }) => {
  await signInAs(page.request, 'applicant');
  await add(page, 'bad.pdf', Buffer.concat([pdf(), Buffer.from(testVirus)]), 'Not accepted');
  await expect(entry(page, 'bad.pdf')).toContainText('did not pass the safety check');
  await expect(page.getByRole('button', { name: /Download/ })).toHaveCount(0);
  await page.goto('/account/messages');
  await expect(page.getByText('A file you added was not accepted')).toBeVisible();
});

test('a renamed program is refused on the spot', async ({ page }) => {
  await signInAs(page.request, 'member');
  await page.goto('/style-guide/files');
  await page
    .getByLabel('Credential or supporting document')
    .setInputFiles(document('cv.pdf', Buffer.from('MZ program')));
  await page.getByRole('button', { name: 'Send file' }).first().click();
  await expect(page.getByText('the file is not what its name says')).toBeVisible();
  await expect(page.getByText('You have not added a file.')).toBeVisible();
});

test('the upload address refuses visitors, other sites, wrong roles and enormous files', async ({
  page,
  browser,
}) => {
  const send = (
    context: Pick<Page, 'request'>,
    { from = origin, kind = 'credential', buffer = pdf() as Buffer } = {},
  ) =>
    context.request.post('/api/files', {
      headers: { origin: from },
      multipart: { kind, file: document('cv.pdf', buffer) },
    });
  const visitor = await browser.newPage({ baseURL: origin });
  expect((await send(visitor)).status()).toBe(401);
  await signInAs(page.request, 'member');
  expect((await send(page, { from: 'https://evil.example' })).status()).toBe(403);
  for (const kind of ['minutes', 'finance_evidence', 'receipt', 'certificate'])
    expect((await send(page, { kind })).status(), kind).toBe(403);
  expect((await send(page, { kind: 'anything' })).status()).toBe(400);
  expect((await send(page, { buffer: Buffer.alloc(11 * 1024 * 1024) })).status()).toBe(413);
  expect((await send(page)).status()).toBe(201);
  // The largest one allowed arrives whole. The framework would cut a larger request off without an error.
  const largest = Buffer.concat([pdf(), Buffer.alloc(largestFile - pdf().length, ' ')]);
  expect((await send(page, { buffer: largest })).status()).toBe(201);
});

test('Background jobs shows the super admin counts, never people', async ({ page }) => {
  await signInAs(page.request, 'it_admin');
  await page.goto('/staff/jobs');
  await expect(page.getByRole('heading', { name: 'Background jobs' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Send a message/ })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(/@|Synthetic|http/);
});
