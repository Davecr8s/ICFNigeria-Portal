import { expect, test, type Page } from '@playwright/test';
import { letters, signInAs } from './accounts';
import { shotAt } from './shot';

// Website step W03: search in the header, and the page with all results.
const icon = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Search' });
const panel = (page: Page) => page.getByRole('search', { name: 'Website' });
const field = (page: Page) => panel(page).getByRole('textbox', { name: 'Search the website' });
const results = (page: Page) => panel(page).getByRole('listitem').getByRole('link');
const says = (page: Page) => panel(page).getByRole('status');

/** Answers of our own, to see what the panel does with them. */
const answer = (title: string) => ({
  json: {
    results: [{ title, category: 'Example', href: '/about', description: 'An invented answer.' }],
    total: 1,
  },
});

test('the icon opens search on the same page, ready to type, with results as you type', async ({
  page,
}) => {
  await page.goto('/leadership');
  await expect(panel(page)).toHaveCount(0);
  await icon(page).click();
  await expect(icon(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveAttribute(
    'placeholder',
    'What are you looking for? Search all of icfnigeria.org',
  );
  await page.keyboard.type('receipt', { delay: 30 });
  await expect(says(page)).toHaveText(/^\d+ results$/);
  const first = results(page).first();
  await expect(first).toContainText('I have paid. Why is there no receipt yet?');
  await expect(first).toContainText('FAQs');
  await expect(first).toContainText('A receipt appears once the payment is confirmed.');
  // The help of the portal is still found too.
  await expect(results(page).filter({ hasText: 'I paid, but there is no receipt.' })).toHaveCount(
    1,
  );
  await expect(page).toHaveURL(/\/leadership$/);
  await first.click();
  await expect(page).toHaveURL(/\/faqs#payments$/);
  await expect(page.getByRole('heading', { name: 'Payments', exact: true })).toBeInViewport();
});

test('a result further down the same page closes search and shows its place', async ({ page }) => {
  await page.goto('/');
  await icon(page).click();
  await field(page).fill('HOW TO JOIN');
  await results(page).first().click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/#how-to-join$/);
  await expect(page.getByRole('heading', { name: 'How to join' })).toBeInViewport();
});

test('search closes with its button, Escape, the icon and a press outside', async ({ page }) => {
  await page.goto('/about');
  const open = async () => {
    await icon(page).click();
    await expect(field(page)).toBeFocused();
  };
  await open();
  await panel(page).getByRole('button', { name: 'Close search' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(icon(page)).toBeFocused();
  await open();
  await page.keyboard.type('member');
  await expect(results(page).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(icon(page)).toBeFocused();
  await expect(icon(page)).toHaveAttribute('aria-expanded', 'false');
  await open();
  await icon(page).click();
  await expect(panel(page)).toHaveCount(0);
  await open();
  // Where nothing can take the keyboard: between the two halves of the blue row.
  await page.mouse.click(640, 22);
  await expect(panel(page)).toHaveCount(0);
  // Search and a menu are never open together.
  await open();
  await page.getByRole('banner').locator('summary:visible', { hasText: 'Resources' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Gallery' })).toBeVisible();
  await icon(page).click();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Gallery' })).toBeHidden();
});

test('search works by keyboard alone, and the keyboard can always be seen', async ({ page }) => {
  await page.goto('/about');
  await icon(page).focus();
  await page.keyboard.press('Enter');
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.type('membership');
  await expect(results(page)).not.toHaveCount(0);
  // Enter searches again at once, and stays here.
  await page.keyboard.press('Enter');
  await expect(results(page)).not.toHaveCount(0);
  await expect(page).toHaveURL(/\/about$/);
  await page.keyboard.press('ArrowDown');
  await expect(results(page).first()).toBeFocused();
  await expect(results(page).first()).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowDown');
  await expect(results(page).nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(field(page)).toBeFocused();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
  await expect(panel(page).getByRole('link', { name: /^See all/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=membership$/);
  await expect(page.getByRole('heading', { name: /results for “membership”/ })).toBeVisible();
});

test('typing asks once it pauses, and an old answer never replaces a new one', async ({ page }) => {
  const asked: string[] = [];
  const cancelled: string[] = [];
  const wordsOf = (url: string) => new URL(url).searchParams.get('q')!;
  page.on('requestfailed', (request) => cancelled.push(wordsOf(request.url())));
  await page.route('**/search/results?*', async (route) => {
    const words = wordsOf(route.request().url());
    asked.push(words);
    // The first answer is slow, and would arrive after the second.
    if (words === 'first') await new Promise((done) => setTimeout(done, 1500));
    await route.fulfill(answer(`Answer to ${words}`)).catch(() => undefined);
  });
  await page.goto('/about');
  await icon(page).click();
  await page.keyboard.type('first', { delay: 20 });
  await expect(says(page)).toHaveText('Searching…');
  await expect.poll(() => asked).toEqual(['first']);
  await field(page).fill('second');
  await expect(results(page)).toContainText('Answer to second');
  await expect(says(page)).toHaveText('1 result');
  await expect.poll(() => cancelled).toEqual(['first']);
  await page.waitForTimeout(1500);
  await expect(results(page)).toContainText('Answer to second');
  expect(asked).toEqual(['first', 'second']);
  // One letter is not a search yet.
  await field(page).fill('s');
  await expect(results(page)).toHaveCount(0);
  await expect(says(page)).toBeEmpty();
});

test('search says when nothing fits, when it fails and when it was too much', async ({ page }) => {
  await page.goto('/about');
  await icon(page).click();
  await field(page).fill('xyzzy');
  await expect(says(page)).toContainText(
    'We could not find a match. Try another keyword or explore our frequently asked questions.',
  );
  await expect(
    says(page).getByRole('link', { name: 'frequently asked questions' }),
  ).toHaveAttribute('href', '/faqs');
  await expect(results(page)).toHaveCount(0);
  await field(page).fill('??');
  await expect(says(page)).toContainText('We could not find a match.');
  const alert = panel(page).getByRole('alert');
  await page.route('**/search/results?*', (route) => route.fulfill({ status: 500, body: '' }));
  await field(page).fill('member');
  await expect(alert).toContainText('Search is not working at the moment.');
  await page.unroute('**/search/results?*');
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(results(page)).not.toHaveCount(0);
  await expect(field(page)).toBeFocused();
  await page.route('**/search/results?*', (route) => route.fulfill({ status: 429, body: '{}' }));
  await field(page).fill('members');
  await expect(alert).toContainText('Wait a minute, then try again.');
  await page.unroute('**/search/results?*');
  await page.route('**/search/results?*', (route) => route.abort());
  await field(page).fill('membership');
  await expect(alert).toContainText('Check your connection');
});

test('a signed-in administrator finds what a visitor finds, and no person', async ({
  page,
  browser,
}) => {
  const name = `Person ${letters()}`;
  const admin = await signInAs(page.request, 'it_admin', name);
  const visitor = await (await browser.newContext({ baseURL: process.env.APP_URL })).newPage();
  for (const who of [page, visitor]) {
    await who.goto('/about');
    await icon(who).click();
    for (const secret of [name, admin.email, admin.email.slice(0, 12)]) {
      await field(who).fill(secret);
      await expect(says(who)).toContainText('We could not find a match.');
      await expect(results(who)).toHaveCount(0);
    }
  }
  for (const query of ['member', 'certificate', 'invoice', 'minutes']) {
    const address = `/search/results?q=${query}`;
    const [a, b] = [await page.request.get(address), await visitor.request.get(address)];
    expect(a.status()).toBe(200);
    expect(await a.text(), query).toBe(await b.text());
  }
  await visitor.context().close();
});

test('the icon is white on a blue circle, and the panel lets the page show through, its field does not', async ({
  page,
}) => {
  await page.goto('/');
  await expect(icon(page)).toHaveCSS('background-color', 'rgb(43, 55, 155)');
  await expect(icon(page)).toHaveCSS('color', 'rgb(255, 255, 255)');
  await icon(page).click();
  await expect(panel(page)).toHaveCSS('height', '400px');
  /** The colour as the browser paints it: red, green, blue and how solid it is. */
  const painted = (of: ReturnType<typeof panel>) =>
    of.evaluate((element) => {
      const canvas = document.createElement('canvas').getContext('2d')!;
      canvas.fillStyle = getComputedStyle(element).backgroundColor;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      return { rgb: [r!, g!, b!], solid: Math.round((a! / 255) * 100) };
    });
  const dark = await painted(panel(page));
  expect(dark.solid).toBe(80);
  for (const [i, value] of [36, 39, 43].entries())
    expect(Math.abs(dark.rgb[i]! - value)).toBeLessThanOrEqual(2);
  // The field is solid white, so it stands out from the dark panel.
  expect(await painted(field(page))).toEqual({ rgb: [255, 255, 255], solid: 100 });
  await expect(field(page)).toHaveCSS('text-align', 'center');
  await expect(field(page)).toHaveCSS('color', 'rgb(15, 23, 41)');
  /** How far the middle of the field is from the middle of the panel. */
  const offCentre = () =>
    page.evaluate(() => {
      const [a, b] = ['#website-search', '#website-search-words'].map((one) =>
        document.querySelector(one)!.getBoundingClientRect(),
      );
      return [
        Math.abs(a!.left + a!.width / 2 - b!.left - b!.width / 2),
        Math.abs(a!.top + a!.height / 2 - b!.top - b!.height / 2),
      ].map(Math.round);
    });
  expect(await offCentre()).toEqual([0, 0]);
  const wide = async () => Math.round((await field(page).boundingBox())!.width);
  await page.setViewportSize({ width: 1920, height: 1080 });
  expect(await wide()).toBe(1382);
  expect(await offCentre()).toEqual([0, 0]);
  // The close icon stays below the search icon.
  const middle = async (of: ReturnType<typeof icon>) => {
    const box = (await of.boundingBox())!;
    return Math.round(box.x + box.width / 2);
  };
  expect(await middle(panel(page).getByRole('button', { name: 'Close search' }))).toBe(
    await middle(icon(page)),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(await wide()).toBe(1344);
  // Answers stand on solid white, as wide as the field.
  await field(page).fill('member');
  await expect(results(page)).not.toHaveCount(0);
  const card = panel(page).locator('div:has(> [role=status])');
  expect(await painted(card)).toEqual({ rgb: [255, 255, 255], solid: 100 });
  expect(Math.round((await card.boundingBox())!.width)).toBe(1344);
  // On a computer the field does not move when answers come.
  expect(await offCentre()).toEqual([0, 0]);
  await page.setViewportSize({ width: 390, height: 844 });
  await field(page).fill('');
  expect(await offCentre()).toEqual([0, 0]);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(panel(page)).toHaveCSS('height', '400px');
});

test('the panel fits every screen and can be scrolled to its end', async ({ page }) => {
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 640],
    [320, 568],
    [740, 360],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of ['/about', '/sign-in']) {
      await page.goto(path);
      await icon(page).click();
      await field(page).fill('membership');
      const last = panel(page).getByRole('link', { name: /^See all/ });
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      const at = await page.evaluate(() => ({
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        gap:
          document.querySelector('#website-search')!.getBoundingClientRect().top -
          document.querySelector('.website-header')!.getBoundingClientRect().bottom,
      }));
      expect(at.sideways, `${path} at ${width}`).toBeLessThanOrEqual(0);
      expect(Math.abs(at.gap), `${path} at ${width}`).toBeLessThanOrEqual(1.5);
    }
  }
});

test('search works by touch on a phone', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    viewport: { width: 390, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/contact');
  await icon(page).tap();
  await expect(field(page)).toBeFocused();
  await field(page).fill('privacy');
  await results(page).first().tap();
  await expect(page).toHaveURL(/\/privacy$/);
  await icon(page).tap();
  await page.touchscreen.tap(200, 22);
  await expect(panel(page)).toHaveCount(0);
  await context.close();
});

test('the search page works without scripts, and shows words as words', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  // Not the way back at the top of the page.
  const found = page.getByRole('main').locator('li:not(nav li)');
  await page.goto('/about');
  await icon(page).click();
  await expect(page).toHaveURL(/\/search$/);
  const main = page.getByRole('main');
  await main.getByLabel('Search the website').fill('refund');
  await main.getByRole('button', { name: 'Search' }).click();
  await expect(main.getByRole('heading', { level: 2 })).toHaveText(/^\d+ results? for “refund”$/);
  await expect(found.first()).toContainText('Refund and cancellation policies');
  await expect(found.first()).toContainText('Draft');
  await main.getByLabel('Search the website').fill('<b id="x">xyzzy</b>');
  await main.getByRole('button', { name: 'Search' }).click();
  await expect(main).toContainText('We could not find a match.');
  await expect(page.locator('#x')).toHaveCount(0);
  for (const query of ['?q=', '?q=a&q=b', `?q=${'a'.repeat(300)}`, '?q=%3F%3F'])
    expect((await page.goto(`/search${query}`))!.status(), query).toBe(200);
  await context.close();
});

test('pictures of search', async ({ page }) => {
  await page.goto('/');
  await icon(page).click();
  await panel(page).evaluate((one) => Promise.all(one.getAnimations().map((a) => a.finished)));
  await shotAt(page, 'w03-open');
  await field(page).fill('membership');
  await expect(results(page)).not.toHaveCount(0);
  await shotAt(page, 'w03-results');
  await field(page).fill('xyzzy');
  await expect(says(page)).toContainText('We could not find a match.');
  await shotAt(page, 'w03-nothing');
  await page.goto('/search?q=certificate');
  await shotAt(page, 'w03-page');
});
