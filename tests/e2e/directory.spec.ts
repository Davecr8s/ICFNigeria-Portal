import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { membershipTerm, member, memberProfile } from '../../src/platform/database/schema';
import { jpg } from '../sample-files';
import { createAccount, signInAs } from './accounts';
import { openPage } from './open';

const tag = () => randomBytes(4).toString('hex');
const directory = '/member/directory';

/** An invented member who appears in the directory. */
async function listed(name: string, profile: Partial<typeof memberProfile.$inferInsert> = {}) {
  const account = await createAccount('member', name);
  const db = getDatabase();
  const [row] = await db.select().from(member).where(eq(member.userId, account.id));
  await db.insert(memberProfile).values({ memberId: row!.id, showInDirectory: true, ...profile });
  return { ...account, memberId: row!.id, chapterId: row!.chapterId! };
}
/** A membership period that ended yesterday. */
const endTerm = (memberId: string) =>
  getDatabase()
    .update(membershipTerm)
    .set({
      endedEarlyOn: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
      endReason: 'Browser test',
    })
    .where(eq(membershipTerm.memberId, memberId));
async function search(page: Page, words: string) {
  await page.goto(directory);
  await page.getByLabel('Name or coaching niche').fill(words);
  await page.getByRole('button', { name: 'Search' }).click();
}

test('a member completes their profile, adds a photo and is found by another member', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const id = tag();
  const name = `Finder ${id} Example`;
  const { email } = await signInAs(page.request, 'member', name);
  await page.goto('/member');
  await page.getByRole('link', { name: 'Write a short biography' }).click();
  await expect(page).toHaveURL(/\/member\/profile#biography$/);
  await page.getByLabel('Biography').fill('First line\nSecond line');
  await page.getByLabel('Coaching niche').fill(`Niche ${id}`);
  await page.getByLabel('LinkedIn profile').fill('not a profile');
  await page.getByLabel('Phone', { exact: true }).fill('0803 000 0000');
  await page.getByLabel('Country').selectOption({ label: 'Nigeria' });
  await page.getByLabel('State', { exact: true }).selectOption('Lagos');
  await page.getByLabel('Birthday').fill('1980-02-29');
  await page.getByLabel('Show me in the member directory').check();
  await page.getByLabel('Also show the email I sign in with').check();
  await page.getByRole('button', { name: 'Save your details' }).click();
  // A mistake is named, and nothing typed is lost.
  await expect(page.getByRole('link', { name: /profile address/ })).toBeVisible();
  await expect(page.getByLabel('Coaching niche')).toHaveValue(`Niche ${id}`);
  await page.getByLabel('LinkedIn profile').fill(`linkedin.com/in/finder-${id}`);
  await page.getByRole('button', { name: 'Save your details' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByText('You chose to appear')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Write a short biography' })).toHaveCount(0);

  await page
    .getByLabel('Headshot')
    .setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await jpg() });
  await page.getByRole('button', { name: 'Add the photo' }).click();
  // Reloading before this would cut the upload off.
  await expect(page.getByText('Added. It appears once it has been checked.')).toBeVisible();
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole('img', { name: 'Photo of you' })).toBeVisible();
  }).toPass({ timeout: 20_000 });

  const other = await (await browser.newContext()).newPage();
  await signInAs(other.request, 'member');
  await other.goto('/member');
  await other.getByRole('link', { name: 'Search the directory' }).click();
  await other.getByLabel('Name or coaching niche').fill(`niche ${id}`);
  await other.getByRole('button', { name: 'Search' }).click();
  await expect(other.getByRole('heading', { name: '1 member', exact: true })).toBeVisible();
  await other.getByRole('link', { name }).click();
  await expect(other.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(other.getByText('Second line')).toBeVisible();
  await expect(other.getByRole('link', { name: email })).toBeVisible();
  const photo = other.getByRole('img', { name: `Photo of ${name}` });
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(400);
  // They did not tick the phone, and a birthday is never shown.
  const sent = await (await other.request.get(other.url())).text();
  expect(sent).toContain(`Niche ${id}`);
  for (const hidden of ['8030000000', '1980']) expect(sent).not.toContain(hidden);
});

test('an old window cannot save over a newer one', async ({ page, context }) => {
  await signInAs(page.request, 'member');
  const second = await context.newPage();
  await page.goto('/member/profile');
  await second.goto('/member/profile');
  await page.getByLabel('City or town').fill('First City');
  await page.getByRole('button', { name: 'Save your details' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await second.getByLabel('City or town').fill('Second City');
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await second.getByRole('button', { name: 'Save your details' }).click();
    await expect(second.getByText('changed in another window')).toBeVisible();
  }
  // The window that saved can go on.
  await page.getByLabel('City or town').fill('Third City');
  await page.getByRole('button', { name: 'Save your details' }).click();
  await expect(page.getByText('Third City').first()).toBeVisible();
  await second.reload();
  await expect(second.getByLabel('City or town')).toHaveValue('Third City');
});

test('hidden details and people never leave the server, however they are asked for', async ({
  page,
}) => {
  const id = tag();
  const phone = '+2348035550199';
  const shown = await listed(`Shown ${id} Example`, { phone, birthday: '1971-03-04' });
  const quiet = await listed(`Quiet ${id} Example`, { showInDirectory: false });
  const left = await listed(`Left ${id} Example`);
  await endTerm(left.memberId);
  await signInAs(page.request, 'member');
  const get = async (address: string, headers: Record<string, string> = {}) => {
    const response = await page.request.get(address, { headers });
    return { status: response.status(), text: await response.text(), headers: response.headers() };
  };
  const asked: Record<string, string>[] = [
    {},
    { RSC: '1' },
    { Accept: 'application/json' },
    { Accept: 'text/csv' },
  ];
  for (const headers of asked) {
    const list = await get(`${directory}?q=${id}`, headers);
    const entry = await get(`${directory}?person=${shown.memberId}`, headers);
    for (const { text } of [list, entry]) {
      for (const hidden of [phone, '1971', shown.email, shown.chapterId, quiet.name, left.name])
        expect(text).not.toContain(hidden);
    }
    expect(entry.text).toContain(shown.name);
  }
  expect((await get(`${directory}?person=${shown.memberId}`)).text).toMatch(
    /<meta name="robots" content="noindex, nofollow"/,
  );
  for (const person of [quiet.memberId, left.memberId, 'x'])
    expect((await get(`${directory}?person=${person}`)).text).toContain('is not in the directory');
  // There is nothing to export or list in bulk.
  for (const address of [
    '/api/directory',
    '/api/members',
    '/api/directory/export',
    `${directory}/export`,
    `${directory}.csv`,
    `${directory}.json`,
    '/api/photo',
    `/api/photo/${shown.memberId}`,
  ])
    expect((await get(address)).status, address).toBe(404);
});

test('visitors, staff and members out of date cannot search or see a photo', async ({
  browser,
}) => {
  const target = await listed(`Target ${tag()} Example`);
  const address = `${directory}?person=${target.memberId}`;
  const visitor = await browser.newContext();
  const refused = await visitor.request.get(address, { maxRedirects: 0 });
  expect([refused.status(), refused.headers().location]).toEqual([307, '/sign-in']);
  expect((await visitor.request.get(`/api/photo/${target.memberId}`)).status()).toBe(404);

  const staff = await browser.newContext();
  await signInAs(staff.request, 'membership_director');
  expect((await staff.request.get(address, { maxRedirects: 0 })).headers().location).toBe(
    '/no-access',
  );

  // Signed in as a member, but the term has ended.
  const ended = await browser.newContext();
  const person = await signInAs(ended.request, 'member');
  const db = getDatabase();
  const [row] = await db.select().from(member).where(eq(member.userId, person.id));
  await endTerm(row!.id);
  expect((await ended.request.get(address, { maxRedirects: 0 })).headers().location).toBe(
    '/no-access?reason=membership',
  );
  const page = await ended.newPage();
  await page.goto('/member');
  await expect(page.getByRole('link', { name: 'Search the directory' })).toHaveCount(0);
});

test('filters, pages and an empty search work on a phone and without scripts', async ({
  browser,
}) => {
  const id = tag();
  for (let index = 0; index < 13; index += 1)
    await listed(`Many ${id} ${String(index).padStart(2, '0')}`, {
      country: index ? 'NG' : 'GH',
      region: index ? 'Lagos' : 'Ashanti',
    });
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 640 },
  });
  await signInAs(context.request, 'member');
  const page = await context.newPage();
  await search(page, id);
  await expect(page.getByRole('heading', { name: '13 members' })).toBeVisible();
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  await expect(page.getByRole('link', { name: `Many ${id} 12` })).toBeVisible();
  await page.getByText('Filters').click();
  await page.getByLabel('Country').selectOption({ label: 'Ghana' });
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('heading', { name: '1 member', exact: true })).toBeVisible();
  await expect(page.getByText('Filters (1 in use)')).toBeVisible();
  await page.getByLabel('Name or coaching niche').fill(`${id} nobody`);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Nobody matches this search')).toBeVisible();
  await page.getByRole('link', { name: 'Clear search' }).click();
  await expect(page).toHaveURL(new RegExp(`${directory}$`));
  const measured = await browser.newContext({ viewport: { width: 320, height: 640 } });
  await signInAs(measured.request, 'member');
  const phone = await measured.newPage();
  for (const address of [`${directory}?q=${id}&country=NG`, '/member', '/member/profile']) {
    await openPage(phone, address);
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
      address,
    ).toBeLessThanOrEqual(0);
  }
});

test('a privacy request is assigned, answered and read by the person who sent it', async ({
  page,
  browser,
}) => {
  const id = tag();
  const { name } = await signInAs(page.request, 'member', `Asker ${id} Example`);
  await page.goto('/account/security');
  await page.getByRole('link', { name: 'Your privacy' }).click();
  await page.getByLabel('What do you need?').selectOption({ label: 'Correct something' });
  await page.getByLabel('Details').fill('My tier is recorded wrongly.');
  await page.getByRole('button', { name: 'Send the request' }).click();
  await expect(page.getByText('Received', { exact: true })).toBeVisible();

  const staff = await (await browser.newContext()).newPage();
  const director = await signInAs(staff.request, 'membership_director', `Director ${id}`);
  await staff.goto('/staff/membership');
  await staff.getByRole('link', { name: /Privacy requests/ }).click();
  await expect(staff.getByRole('heading', { level: 1, name: 'Privacy requests' })).toBeVisible();
  await staff.getByLabel('Search').fill(name);
  await staff.getByRole('button', { name: 'Search' }).click();
  await staff.getByRole('row').nth(1).getByRole('link').click();
  await expect(staff.getByText('Give the request to someone first.')).toBeVisible();
  await staff.getByLabel('Owner').selectOption(director.id);
  await staff.getByLabel('Note').fill(`Private note ${id}`);
  await staff.getByRole('button', { name: 'Give the request' }).click();
  await staff.getByLabel('Outcome').selectOption({ label: 'Done' });
  await staff.getByLabel('Answer to the person').fill('We have looked at it with you.');
  await staff.getByRole('button', { name: 'Send the answer' }).click();
  await expect(staff.getByText('Done', { exact: true }).first()).toBeVisible();

  await page.reload();
  await expect(page.getByText('We have looked at it with you.')).toBeVisible();
  await expect(page.getByText(`Private note ${id}`)).toHaveCount(0);
});

test('a name correction waits for review', async ({ page }) => {
  const { name } = await signInAs(page.request, 'member', `Name ${tag()} Example`);
  await page.goto('/member/profile');
  await page.getByText('Correct your name').click();
  const visible = (label: string) => page.getByLabel(label).locator('visible=true');
  await page.getByLabel('Correct full name').fill('Corrected Example');
  await visible('Reason').fill('A letter was missing');
  await visible('Credential or supporting document').setInputFiles({
    name: 'proof.jpg',
    mimeType: 'image/jpeg',
    buffer: await jpg(),
  });
  await page.getByRole('button', { name: 'Send to Membership' }).locator('visible=true').click();
  await expect(page.getByText('Name: Corrected Example')).toBeVisible();
  await expect(page.getByText('Waiting for Membership.')).toBeVisible();
  await page.goto('/member/profile');
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
});
