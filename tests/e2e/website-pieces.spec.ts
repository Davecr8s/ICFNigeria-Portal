import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A3.2: articles and albums, from the first word to the visitor and away again. All is invented, and dated
// before everything else, so that tests that run beside this one find the homepage and the lists as they were.
const content = '/admin/dashboard/content';
const status = (page: Page) => page.locator('.website-writing-bar').getByRole('status');
/** A button by its whole name. A space before the hidden part of a name does not matter. */
const button = (page: Page, name: string) => {
  const [start, ...rest] = name.replace(/[?.]/g, '\\$&').split(': ');
  return page.getByRole('button', { name: new RegExp(['^' + start, ...rest].join(' ?: ') + '$') });
};
test.use({ actionTimeout: 15_000 });

let problems: string[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await signInAs(page.request, 'it_admin');
});

const photo = (background: string) =>
  sharp({ create: { width: 1500, height: 1000, channels: 3, background } })
    .jpeg()
    .toBuffer();
async function publish(page: Page) {
  await button(page, 'Publish').click();
  await button(page, 'Publish now').click();
}
async function takeOff(page: Page, reason: string) {
  await button(page, 'Take it off').click();
  await page.getByLabel('Why?').fill(reason);
  await button(page, 'Take it off now').click();
  await expect(page.getByText('It is off the website.')).toBeVisible();
}
const picker = (page: Page) => page.getByRole('dialog', { name: /^Choose/ });
async function upload(page: Page, description: string, background: string) {
  const open = picker(page);
  const file = open.getByLabel('Picture', { exact: true });
  if (!(await file.isVisible())) await open.getByText('Add a new picture').click();
  await file.setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: await photo(background),
  });
  await open.getByLabel('What it shows').fill(description);
  await open.getByLabel(/^The people in it agree/).check();
  await open.getByRole('button', { name: 'Add picture' }).click();
  await expect(open.getByRole('button', { name: description })).toBeVisible({ timeout: 60_000 });
}

test('a new article goes from the first word to the visitor, and is taken off and brought back', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const visitor = await (await browser.newContext()).newPage();
  const word = `Wombat ${randomBytes(3).toString('hex')}`;
  const address = `/news-and-articles/${word.toLowerCase().replace(' ', '-')}`;
  await openPage(page, content);
  await page.getByRole('link', { name: 'News & Articles', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('News & Articles');
  await expect(page.getByRole('listitem').filter({ hasText: 'Published' }).first()).toBeVisible();
  await shotAt(page, 'a32-articles');
  await page.getByRole('link', { name: 'Write a new article' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('New article');
  await expect(status(page)).toHaveText('New. Nothing is saved yet.');
  await page.waitForLoadState('networkidle');
  await expect(button(page, 'Take it off')).toHaveCount(0);

  // Not without what every article needs.
  await page.getByLabel('Title').fill(word);
  await publish(page);
  await expect(page.getByLabel('Category')).toBeFocused();
  await page.getByLabel('Category').selectOption('Chapter news');
  await page.getByLabel('Day of publication').fill('2020-02-29');
  await page.getByLabel('Short introduction').fill('An invented introduction.');
  await button(page, 'Choose a picture').click();
  await upload(page, `A plain green wall for ${word}`, '#2f7c4a');
  await picker(page)
    .getByRole('button', { name: `A plain green wall for ${word}` })
    .click();
  await expect(page.getByLabel('What the photograph shows')).toHaveValue(
    `A plain green wall for ${word}`,
  );
  await page.getByRole('textbox', { name: 'Article' }).click();
  await page.keyboard.type('The first paragraph about a burrow.');
  await page.keyboard.press('Enter');
  await page.keyboard.type('And a second one.');
  await button(page, 'Save draft').click();
  await expect(status(page)).toContainText('Draft saved at');
  await shotAt(page, 'a32-article');

  await button(page, 'Preview').click();
  await expect(page.getByText('This is your draft.')).toBeVisible();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(word);
  await expect(main.getByText('The first paragraph about a burrow.')).toBeVisible();
  await expect(main.getByText('29 February 2020')).toBeVisible();
  await shotAt(page, 'a32-article-preview');
  await page
    .getByRole('navigation', { name: 'Pages of this preview' })
    .getByRole('link', { name: 'News & Articles' })
    .click();
  await expect(main.getByRole('link', { name: word }).first()).toBeVisible();
  // Visitors see neither the article nor its photograph.
  const picture = await main
    .getByRole('img', { name: `A plain green wall for ${word}` })
    .getAttribute('src');
  expect((await visitor.request.get(address)).status()).toBe(404);
  expect((await visitor.request.get(picture!)).status()).toBe(404);

  await page.getByRole('link', { name: 'Back to the editor' }).click();
  await page.waitForLoadState('networkidle');
  await button(page, 'Publish').click();
  await expect(
    page.getByText('The address of the article is made from its title now.'),
  ).toBeVisible();
  await button(page, 'Publish now').click();
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  await expect(page.getByText(`Its address: ${address}`)).toBeVisible();
  // Nobody approved it, and the live website would hide it.
  await expect(page.getByText('The live website does not show this article yet')).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`piece=article:wombat-[0-9a-f]{6}&now=published$`));

  // It is older than the others, so it stands on the last page.
  await visitor.goto('/news-and-articles?page=99');
  await visitor.getByRole('link', { name: word }).first().click();
  await expect(visitor).toHaveURL(new RegExp(`${address}$`));
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(word);
  expect((await visitor.request.get(picture!)).status()).toBe(200);
  const found = async () =>
    (await (await visitor.request.get(`/search/results?q=${encodeURIComponent(word)}`)).json())
      .results as { href: string }[];
  expect((await found()).map(({ href }) => href)).toEqual([address]);

  // The title changes and the address stays. What was typed but not saved is kept when it is taken off.
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Title').fill(`${word} again`);
  await takeOff(page, 'Only a test');
  await expect(page.getByLabel('Title')).toHaveValue(`${word} again`);
  await expect(button(page, 'Take it off')).toHaveCount(0);
  await shotAt(page, 'a32-article-off');
  expect((await visitor.request.get(address)).status()).toBe(404);
  expect((await visitor.request.get(picture!)).status()).toBe(404);
  expect(await found()).toEqual([]);
  await page.waitForLoadState('networkidle');
  await publish(page);
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  await visitor.goto(address);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(`${word} again`);

  await page.waitForLoadState('networkidle');
  await takeOff(page, 'The test is over');
  await openPage(page, `${content}?kind=article`);
  await expect(page.getByRole('listitem').filter({ hasText: word })).toContainText(
    'Off the website',
  );
  await openPage(page, '/admin/dashboard/history');
  await expect(page.getByRole('table')).toContainText(
    `website article: ${address.split('/')[2]!.replace('-', ' ')}`,
  );
  await expect(page.getByRole('table')).toContainText('The test is over');
  expect(problems).toEqual([]);
});

test('a new album takes several photographs at once, in the order that is chosen', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const visitor = await (await browser.newContext()).newPage();
  const word = `Numbat ${randomBytes(3).toString('hex')}`;
  await openPage(page, `${content}?kind=album`);
  await shotAt(page, 'a32-albums');
  await page.getByRole('link', { name: 'Make a new album' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Title').fill(word);
  await page.getByLabel('Year').fill('2001');
  await page.getByLabel('Place').fill('Nowhere');
  await page.getByLabel('In one or two sentences').fill('Three invented photographs.');
  // An album without a photograph is none.
  await publish(page);
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();

  await button(page, 'Add photographs').click();
  const one = `Orange wall of ${word}`;
  const two = `Blue wall of ${word}`;
  await upload(page, one, '#c86414');
  await upload(page, two, '#1b2a8c');
  await picker(page).getByRole('button', { name: one }).click();
  await picker(page).getByRole('button', { name: two }).click();
  await expect(picker(page).getByRole('button', { name: one })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await shotAt(page, 'a32-picker');
  await picker(page)
    .getByRole('button', { name: /^Add 2/ })
    .click();
  await expect(picker(page)).toHaveCount(0);
  const names = () =>
    page
      .getByRole('region', { name: 'Photograph', exact: true })
      .getByRole('heading', { level: 3 })
      .allTextContents();
  expect(await names()).toEqual([one, two]);
  await button(page, `Move down: ${one}`).click();
  expect(await names()).toEqual([two, one]);
  await button(page, 'Save draft').click();
  await expect(status(page)).toContainText('Draft saved at');
  await shotAt(page, 'a32-album');
  await button(page, 'Preview').click();
  await expect(page.getByRole('main').getByRole('img')).toHaveCount(2);
  await shotAt(page, 'a32-album-preview');
  await page.getByRole('link', { name: 'Back to the editor' }).click();
  await page.waitForLoadState('networkidle');
  await publish(page);
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();

  await visitor.goto('/gallery');
  await visitor.getByRole('link', { name: word }).first().click();
  await expect(visitor).toHaveURL(/\/gallery\/numbat-[0-9a-f]{6}$/);
  await visitor.waitForLoadState('networkidle');
  const shown = visitor.getByRole('main').getByRole('img');
  expect(await shown.evaluateAll((all) => all.map((image) => image.getAttribute('alt')))).toEqual([
    two,
    one,
  ]);
  await visitor.getByRole('link', { name: two }).click();
  const large = visitor.getByRole('dialog');
  await expect(large.getByRole('img', { name: two })).toHaveJSProperty('complete', true);
  expect(
    await large
      .getByRole('img', { name: two })
      .evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(1000);
  await shotAt(visitor, 'a32-album-open');

  await page.waitForLoadState('networkidle');
  await takeOff(page, 'The test is over');
  expect((await visitor.request.get(visitor.url().split('#')[0]!)).status()).toBe(404);
  expect(problems).toEqual([]);
});

test('unsaved words are not lost, what does not exist is not found, and every screen fits', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const own = `${content}?piece=article:icw-2025`;
  await openPage(page, own);
  await page.waitForLoadState('networkidle');
  const title = page.getByLabel('Title');
  const before = await title.inputValue();
  expect(before).not.toBe('');
  await title.fill('Other words');
  let asked = 0;
  page.once('dialog', (dialog) => {
    asked++;
    return dialog.dismiss();
  });
  await page.getByRole('link', { name: 'News & Articles', exact: true }).first().click();
  await expect.poll(() => asked).toBe(1);
  await expect(title).toHaveValue('Other words');
  page.on('dialog', (dialog) => dialog.accept());

  for (const path of [
    own,
    `${content}?piece=album:icw-2026`,
    `${content}?kind=article`,
    `${content}?kind=album`,
    '/admin/preview?page=article:icw-2025&version=0',
    '/admin/preview?page=album:icw-2026&version=0&item=all',
  ]) {
    await openPage(page, path);
    await page.waitForLoadState('networkidle');
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  expect(problems).toEqual([]);
  // A browser writes an answer of 404 into its console, so these come after the look at it.
  await page.goto(`${content}?piece=article:nobody-wrote-this`);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/New article/);
  await expect(button(page, 'Publish')).toHaveCount(0);
  await page.goto('/admin/preview?page=article:nobody-wrote-this');
  await expect(page.getByText('There is nothing to preview here')).toBeVisible();

  await signInAs(page.request, 'president');
  const other = await page.context().newPage();
  for (const path of [
    own,
    `${content}?kind=album`,
    `${content}?new=article`,
    '/admin/preview?page=article:icw-2025',
  ]) {
    await other.goto(path);
    await expect(other, path).toHaveURL(/\/no-access$/);
  }
});
