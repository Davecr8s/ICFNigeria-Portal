import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A3.1: the lists and the pictures. Each test changes another list, because they run at the same time.
const editor = (list: string) => `/admin/dashboard/content?list=${list}`;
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

async function open(page: Page, list: string) {
  await openPage(page, editor(list));
  await expect(page.getByRole('heading', { name: 'Earlier versions' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}
const drawing = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#2f2a7c' } })
    .jpeg()
    .toBuffer();
async function publish(page: Page) {
  await button(page, 'Publish').click();
  await button(page, 'Publish now').click();
}

test('a new product with an uploaded cover goes from the editor to the cart, and away again', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const visitor = await (await browser.newContext()).newPage();
  const word = `Quokka ${randomBytes(3).toString('hex')}`;
  await openPage(page, '/admin/dashboard/content');
  await shotAt(page, 'a3-content');
  await page.getByRole('link', { name: 'Shop', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shop');
  await page.waitForLoadState('networkidle');

  // What is there today stands in the editor.
  await button(page, 'Edit: Impact Magazine 2026').click();
  await expect(page.getByLabel('Price in naira', { exact: true })).toHaveValue('4150');
  await button(page, 'Close: Impact Magazine 2026').click();

  await button(page, 'Add a product').click();
  await expect(page.getByLabel('Title')).toBeFocused();
  await page.getByLabel('Title').fill(word);
  await page.getByLabel('Category').selectOption('Book');
  await page.getByLabel('Price in naira', { exact: true }).fill('2,500');
  await page.getByLabel('Earlier price in naira').fill('2000');
  await page.getByLabel('In one sentence').fill('An invented book.');
  await page.getByRole('textbox', { name: 'Text on its own page' }).click();
  await page.keyboard.type('Only for this test.');

  // The cover: sent, checked by the worker, described, chosen.
  await button(page, 'Choose a picture').click();
  const picker = page.getByRole('dialog', { name: 'Choose a picture' });
  await expect(picker.getByRole('region', { name: 'Shop' })).toBeVisible();
  await picker.getByText('Add a new picture').click();
  await picker
    .getByLabel('Picture', { exact: true })
    .setInputFiles({ name: 'cover.jpg', mimeType: 'image/jpeg', buffer: await drawing(300, 400) });
  await picker.getByLabel('What it shows').fill(`A plain blue cover of ${word}`);
  await picker.getByLabel(/^The people in it agree/).check();
  await picker.getByRole('button', { name: 'Add picture' }).click();
  await expect(picker.getByText('Ready. You can use it on a page.')).toBeVisible({
    timeout: 60_000,
  });
  await picker.getByLabel('Search by what the pictures show').fill(word);
  await shotAt(page, 'a3-picker');
  await picker.getByRole('button', { name: `A plain blue cover of ${word}` }).click();
  await expect(picker).toBeHidden();
  await expect(page.getByLabel('What the cover shows')).toHaveValue(
    `A plain blue cover of ${word}`,
  );
  await expect(page.getByText('This picture is 300 pixels wide.')).toBeVisible();
  await shotAt(page, 'a3-product');

  // A reduction that is none is refused, at its place.
  await publish(page);
  await expect(page.getByText('An earlier price is not higher than the price.')).toBeVisible();
  await expect(page.getByLabel('Earlier price in naira')).toBeFocused();
  await page.getByLabel('Earlier price in naira').fill('3000');
  await button(page, 'Save draft').click();
  await expect(status(page)).toContainText('Draft saved at');

  await button(page, 'Preview').click();
  await expect(page.getByText('This is your draft.')).toBeVisible();
  await expect(page.getByRole('main').getByText('₦2,500')).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Pages of this preview' })
    .getByRole('link', { name: word })
    .click();
  await expect(page.getByRole('main').getByText('Only for this test.')).toBeVisible();
  const cover = page.getByRole('main').getByRole('img', { name: `A plain blue cover of ${word}` });
  await expect(cover).toHaveJSProperty('complete', true);
  expect(await cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const address = await cover.getAttribute('src');
  // Visitors see neither the product nor its picture.
  await visitor.goto('/shop');
  await expect(visitor.getByText(word)).toHaveCount(0);
  expect((await visitor.request.get(address!)).status()).toBe(404);

  await page.getByRole('link', { name: 'Back to the editor' }).click();
  await page.waitForLoadState('networkidle');
  await publish(page);
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  await visitor.goto('/shop');
  await visitor.getByRole('link', { name: word }).click();
  await expect(visitor).toHaveURL(/\/shop\/quokka-[0-9a-f]{6}$/);
  const own = visitor.url();
  expect((await visitor.request.get(address!)).headers()['content-type']).toBe('image/webp');
  await visitor.getByRole('button', { name: 'Add to cart' }).click();
  await visitor.getByRole('link', { name: 'View cart (1)' }).click();
  await expect(visitor.getByRole('region', { name: 'Payment' }).getByRole('status')).toHaveText(
    '₦2,500',
  );
  const found = await (
    await visitor.request.get(`/search/results?q=${encodeURIComponent(word)}`)
  ).json();
  expect(found.total).toBe(1);

  // In use, so it cannot be erased. Taken out, it leaves the shop, the search and the cart.
  await openPage(page, '/admin/dashboard/pictures');
  const card = page.getByRole('listitem').filter({ hasText: word });
  await expect(card).toContainText('Visitors see it: Shop.');
  await expect(card.getByRole('button', { name: 'Erase' })).toHaveCount(0);
  await open(page, 'products');
  await button(page, `Edit: ${word}`).click();
  await button(page, 'Remove this product').click();
  await expect(button(page, 'Bring it back')).toBeFocused();
  await button(page, 'Bring it back').click();
  await expect(button(page, `Edit: ${word}`)).toBeFocused();
  await button(page, `Edit: ${word}`).click();
  await button(page, 'Remove this product').click();
  await publish(page);
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  expect((await visitor.request.get(own)).status()).toBe(404);
  expect((await visitor.request.get(address!)).status()).toBe(404);
  await visitor.reload();
  await expect(visitor.getByText('Your cart is empty')).toBeVisible();

  await openPage(page, '/admin/dashboard/pictures');
  await page.waitForLoadState('networkidle');
  await shotAt(page, 'a3-pictures');
  await card.getByRole('button', { name: 'Erase' }).click();
  await page.getByLabel('Why?').fill('Only a test');
  await button(page, 'Erase it').click();
  await expect(card).toHaveCount(0);
  await openPage(page, '/admin/dashboard/history');
  await expect(page.getByRole('table')).toContainText('Website: picture erased');
  expect(problems).toEqual([]);
});

test('questions: another order, another topic and a new one, by keyboard', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'questions');
  const topic = (name: string) => page.getByRole('region', { name, exact: true });
  const first = topic('Understanding coaching');
  const names = () => first.getByRole('heading', { level: 3 }).allTextContents();
  const before = await names();
  const down = first.getByRole('button', { name: `Move down: ${before[0]}` });
  await down.focus();
  await page.keyboard.press('Enter');
  // The keyboard stays with the question that moved.
  await expect(down).toBeFocused();
  expect(await names()).toEqual([before[1], before[0], ...before.slice(2)]);
  await expect(status(page)).toHaveText('Not saved yet');
  const up = first.getByRole('button', { name: `Move up: ${before[1]}` });
  await expect(up).toHaveAttribute('aria-disabled', 'true');
  await up.click({ force: true });
  expect((await names())[0]).toBe(before[1]);

  await button(page, 'Add a topic').click();
  await expect(topic('New topic').getByLabel('Topic', { exact: true })).toBeFocused();
  await page.keyboard.type('Walrus matters');
  await button(page, `Edit: ${before[0]}`).click();
  await page.getByLabel('Topic that it stands in').selectOption('Walrus matters');
  await expect(topic('Walrus matters').getByRole('heading', { level: 3 })).toHaveText(before[0]!);
  // A link that leads nowhere opens the question it stands in.
  await button(page, `Close: ${before[0]}`).click();
  await button(page, `Edit: ${before[0]}`).click();
  await page.getByLabel('Words of the link below the answer').fill('More');
  await page.getByLabel('Where that link leads').fill('/no-such-page');
  await button(page, `Close: ${before[0]}`).click();
  await button(page, 'Save draft').click();
  await expect(page.getByText('leads to a page that this website does not have')).toBeVisible();
  await expect(page.getByLabel('Where that link leads')).toBeFocused();
  await page.getByLabel('Where that link leads').fill('/events');
  await button(page, 'Save draft').click();
  await expect(status(page)).toContainText('Draft saved at');
  await button(page, 'Preview').click();
  const shown = page.getByRole('region', { name: 'Walrus matters' });
  await shown.locator('summary').click();
  await expect(shown.getByRole('link', { name: 'More' })).toHaveAttribute('href', '/events');
  await page.getByRole('link', { name: 'Back to the editor' }).click();
  await page.waitForLoadState('networkidle');
  await button(page, 'Discard draft').click();
  await button(page, 'Discard it').click();
  await expect(page.getByText('The draft is gone.')).toBeVisible();
  expect(problems).toEqual([]);
});

test('slides, leaders and partners look right in the preview, on every screen', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, 'slides');
  await button(page, 'Edit: Empowering Coaches. Transforming Lives.').click();
  await page.getByLabel('Heading, first line').fill('A heading for a walrus');
  await button(page, 'Choose a picture').click();
  const picker = page.getByRole('dialog', { name: 'Choose a picture' });
  await picker.getByLabel('Search by what the pictures show').fill('full hall seen from the back');
  await picker.getByRole('button', { name: /^The full hall/ }).click();
  await expect(page.getByLabel('What the photograph shows')).toHaveValue(/^The full hall/);
  await expect(page.getByText('This picture is 1280 pixels wide.')).toBeVisible();
  await button(page, 'Save draft').click();
  await expect(status(page)).toContainText('Draft saved at');
  await button(page, 'Preview').click();
  await expect(page.getByRole('heading', { name: 'A heading for a walrus' })).toBeVisible();
  const photo = page.getByRole('img', { name: /^The full hall/ });
  await expect(photo).toBeVisible();
  await shotAt(page, 'a3-slide');

  for (const path of [
    editor('slides'),
    editor('leaders'),
    editor('partners'),
    '/admin/dashboard/pictures',
    '/admin/preview?page=leaders&version=0',
    '/admin/preview?page=partners&version=0',
    '/admin/preview?page=products&version=0&item=the-world-of-coaching',
  ]) {
    await openPage(page, path);
    await page.waitForLoadState('networkidle');
    if (path === editor('leaders')) {
      await button(page, 'Edit: Charles Okeibunor').click();
      await shotAt(page, 'a3-leaders');
    }
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  expect(problems).toEqual([]);
});

test('unsaved work is not lost by accident, and nobody else gets in', async ({ page }) => {
  await open(page, 'partners');
  await button(page, 'Edit: Huawei').click();
  await page.getByLabel('Name', { exact: true }).fill('Another name');
  let asked = 0;
  page.on('dialog', (dialog) => {
    asked++;
    return dialog.dismiss();
  });
  await page.getByRole('link', { name: 'All content' }).click();
  await expect.poll(() => asked).toBe(1);
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Another name');

  await signInAs(page.request, 'president');
  const send = await page.request.post('/api/website-picture', {
    headers: { origin: process.env.APP_URL! },
    multipart: {
      file: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await drawing(20, 20) },
      description: 'x',
      agreed: 'yes',
    },
  });
  expect(send.status()).toBe(403);
  const other = await page.context().newPage();
  for (const path of [
    '/admin/dashboard/content',
    editor('leaders'),
    '/admin/dashboard/pictures',
    '/admin/preview?page=leaders',
  ]) {
    await other.goto(path);
    await expect(other, path).toHaveURL(/\/no-access$/);
  }
});
