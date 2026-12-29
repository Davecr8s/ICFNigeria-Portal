import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member, memberProfile } from '../../src/platform/database/schema';
import { totp } from '../totp';
import { createAccount, signInAs } from './accounts';
import { emailsTo } from './mail';
import { openPage } from './open';
import { shot, shotAt } from './shot';

// Website step W08: the inner pages.
const closed = 'http://localhost:3211';
const inner = {
  about: ['/about', 'About ICF Nigeria'],
  leadership: ['/leadership', 'Leadership'],
  'membership-directory': ['/membership-directory', 'Membership Directory'],
  'news-and-articles': ['/news-and-articles', 'News & Articles'],
  events: ['/events', 'Events'],
  gallery: ['/gallery', 'Gallery'],
  album: ['/gallery/icw-2026', 'ICW 2026 Conference: From Authority to Influence'],
  shop: ['/shop', 'Shop'],
  'shop-item': ['/shop/the-world-of-coaching', 'The World of Coaching: An African Experience'],
  cart: ['/shop/cart', 'Your cart'],
  faqs: ['/faqs', 'Frequently Asked Questions'],
  contact: ['/contact', 'Contact Us'],
  'coaching-week': ['/international-coaching-week', 'International Coaching Week'],
  search: ['/search', 'Search'],
} as const;
const main = (page: Page) => page.getByRole('main');
/** Answers for Google, so that no test needs the internet, and none fails because a map did. */
const withoutGoogle = (page: Page) =>
  page.route('https://www.google.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>An invented map</p>' }),
  );
const hero = (page: Page) => page.locator('.website-page-hero');

for (const width of [320, 390, 768, 1024, 1440, 1920])
  test(`every inner page has a hero of 200 pixels and nothing cut off at ${width} pixels`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${page.url()} ${message.text()}`);
    });
    await withoutGoogle(page);
    await page.setViewportSize({ width, height: 900 });
    for (const [path, title] of Object.values(inner)) {
      await openPage(page, path);
      await expect(page.getByRole('heading', { level: 1 }), path).toHaveText(title);
      const image = hero(page).locator('img');
      // Search has the blue of the brand only.
      await expect(image, path).toHaveCount(path === '/search' ? 0 : 1);
      if (path !== '/search')
        await expect
          .poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth), path)
          .toBeGreaterThan(0);
      const seen = await hero(page).evaluate((area) => {
        const { left, width, height } = area.getBoundingClientRect();
        const limit = document.documentElement.clientWidth;
        return {
          box: [left, width - limit],
          height,
          colour: getComputedStyle(area.querySelector('h1')!).color,
          outside: [...document.querySelectorAll('main *')]
            .filter((one) => {
              const box = one.getBoundingClientRect();
              return (
                box.width > 1 &&
                !one.closest('.sr-only') &&
                (box.right > limit + 1 || box.left < -1)
              );
            })
            .map((one) => `${one.tagName} ${one.textContent?.slice(0, 40)}`),
          scroll: document.documentElement.scrollWidth - limit,
        };
      });
      // Only the longest title may need one line more on the narrowest phones.
      if (width === 320 && title.length > 30) expect(seen.height, path).toBeLessThan(260);
      else expect(seen.height, path).toBe(200);
      expect(seen, path).toMatchObject({
        box: [0, 0],
        colour: 'rgb(255, 255, 255)',
        outside: [],
        scroll: 0,
      });
    }
    expect(problems).toEqual([]);
  });

test('every link of the pages opens, for a visitor who is not signed in', async ({ page }) => {
  test.setTimeout(120_000);
  const found = new Set<string>();
  for (const [path] of Object.values(inner)) {
    await page.goto(path);
    const links = await page.locator('a[href]').evaluateAll((all) =>
      all
        .map((one) => new URL((one as HTMLAnchorElement).href))
        .filter(({ origin }) => origin === location.origin)
        .map(({ pathname, search, hash }) => pathname + search + hash),
    );
    links.forEach((one) => found.add(one));
  }
  expect(found.size).toBeGreaterThan(60);
  const pages = new Map<string, string>();
  for (const link of found) {
    const [path, place] = link.split('#') as [string, string?];
    if (!pages.has(path)) {
      const answer = await page.request.get(path);
      expect(answer.status(), link).toBe(200);
      pages.set(path, await answer.text());
    }
    if (place) expect(pages.get(path), link).toContain(`id="${place}"`);
  }
  for (const missing of ['/gallery/none', '/shop/none', '/news-and-articles/none'])
    expect((await page.request.get(missing)).status(), missing).toBe(404);
});

test('pictures of every page', async ({ page }) => {
  test.skip(!process.env.UAT_PICTURES, 'Only when pictures are asked for');
  test.setTimeout(240_000);
  for (const [name, [path]] of Object.entries({
    ...inner,
    article: ['/news-and-articles/icw-2025'],
  })) {
    await openPage(page, path);
    // Pictures further down are fetched when somebody comes near.
    const height = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate((to) => window.scrollTo(0, to), y);
      await page.waitForTimeout(50);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await shotAt(page, `w08-${name}`);
  }
});

test('the directory: a member signs in and arrives there, and the public page shows nobody', async ({
  page,
}) => {
  const name = `Hidden ${randomBytes(4).toString('hex')} Example`;
  const person = await createAccount('member', name);
  const db = getDatabase();
  const [row] = await db.select().from(member).where(eq(member.userId, person.id));
  await db.insert(memberProfile).values({ memberId: row!.id, showInDirectory: true });

  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/membership-directory');
  expect(await page.content()).not.toContain(name);
  await page.getByRole('link', { name: 'Sign In to Access Member Directory' }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fmember%2Fdirectory$/);
  // Without its scripts the form of the portal only opens the page again.
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Email address').fill(person.email);
  await page.getByLabel('Password').fill(process.env.SEED_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/member\/directory$/);

  // Signed in already: straight there, and the public page still names nobody.
  await page.goto('/membership-directory');
  expect(await page.content()).not.toContain(name);
  await page.getByRole('link', { name: 'Sign In to Access Member Directory' }).click();
  await expect(page).toHaveURL(/\/member\/directory$/);
});

test('the way back survives the second step, and leads to no other address', async ({
  page,
  browser,
}) => {
  const other = await browser.newContext({ baseURL: process.env.APP_URL });
  const person = await signInAs(other.request, 'member');
  const headers = { origin: process.env.APP_URL! };
  const password = process.env.SEED_PASSWORD!;
  const enabled = await other.request.post('/api/auth/two-factor/enable', {
    data: { password },
    headers,
  });
  const { totpURI } = (await enabled.json()) as { totpURI: string };
  const done = await other.request.post('/api/auth/two-factor/verify-totp', {
    data: { code: totp(totpURI) },
    headers,
  });
  expect(done.status()).toBe(200);
  await other.close();

  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/go?next=/member/directory');
  await page.getByLabel('Email address').fill(person.email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('Code from your authenticator app').fill(totp(totpURI, 1));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/member\/directory$/);

  for (const next of [
    'https://bad.example.test',
    '//bad.example.test',
    '/\\bad.example.test',
    '/staff',
    '/member/directory?person=x',
  ]) {
    await page.goto(`/go?next=${encodeURIComponent(next)}`);
    await expect(page, next).toHaveURL(new RegExp(`^${process.env.APP_URL}/member$`));
  }
  await page.context().clearCookies();
  await page.goto('/go?next=https://bad.example.test');
  await expect(page).toHaveURL(`${process.env.APP_URL}/sign-in`);
});

test('an applicant who comes for the directory is still refused', async ({ page }) => {
  await signInAs(page.request, 'applicant');
  await page.goto('/go?next=/member/directory');
  await expect(page.getByLabel('Name or coaching niche')).toHaveCount(0);
});

test('the leaders: 14 portraits, and a profile opens by keyboard', async ({ page }) => {
  await page.goto('/leadership');
  await expect(main(page).getByRole('img', { name: /^Portrait of / })).toHaveCount(14);
  await expect(main(page).getByRole('heading', { level: 2 })).toHaveText([
    'Board of Trustees',
    'Executive leadership',
    'Directors',
  ]);
  const profile = page.locator('#charles-okeibunor details');
  const words = profile.locator('p').first();
  await expect(words).toBeHidden();
  await profile.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(words).toBeVisible();
});

test('news: the newest leads, and categories, words and pages work together', async ({ page }) => {
  await page.goto('/news-and-articles');
  const titles = main(page).getByRole('heading', { level: 3 });
  await expect(titles).toHaveCount(5);
  await main(page).getByRole('link', { name: 'Page 2' }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(titles).toHaveCount(2);
  await main(page).getByRole('link', { name: 'Member contributions' }).click();
  await expect(page).toHaveURL(/\?category=Member\+contributions$/);
  const all = await titles.count();
  expect(all).toBeGreaterThan(0);
  await expect(main(page).getByText(`${all} articles in Member contributions`)).toBeVisible();
  await page.getByLabel('Search the articles').fill('manager');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/category=Member\+contributions&words=manager$/);
  await expect(titles.first()).toContainText('The Manager as a Coach');
  await page.getByLabel('Search the articles').fill('<b id="x">xyzzy</b>');
  await page.getByLabel('Search the articles').press('Enter');
  await expect(main(page)).toContainText('No article fits');
  await expect(page.locator('#x')).toHaveCount(0);
  await main(page).getByRole('link', { name: 'see all articles' }).click();
  await expect(titles).toHaveCount(5);
});

test('gallery: the year filter, and an album by mouse and keyboard', async ({ page }) => {
  await page.goto('/gallery');
  const albums = main(page).getByRole('heading', { level: 2 });
  await expect(albums).toHaveCount(2);
  await main(page).getByRole('link', { name: '2025', exact: true }).click();
  await expect(albums).toHaveText(['International Coaching Week 2025 & ICFN@10']);
  await main(page).getByRole('link', { name: '2026', exact: true }).click();
  await albums.getByText('ICW 2026 Conference').click();
  await expect(page).toHaveURL(/\/gallery\/icw-2026$/);

  const third = main(page).getByRole('link', { name: 'Two hosts with microphones' });
  await third.click();
  const box = page.getByRole('dialog', { name: 'Photograph' });
  const status = box.getByRole('status');
  const image = box.getByRole('img');
  await expect(status).toHaveText('Photograph 3 of 24');
  await expect(box.getByRole('button', { name: 'Close' })).toBeFocused();
  await expect.poll(() => image.evaluate((one: HTMLImageElement) => one.naturalWidth)).toBe(1280);
  await shot(page, 'w08-photograph');
  await box.getByRole('button', { name: 'Next photograph' }).click();
  await expect(status).toHaveText('Photograph 4 of 24');
  await box.getByRole('button', { name: 'Previous photograph' }).click();
  for (const [key, at] of [
    ['ArrowRight', 4],
    ['ArrowLeft', 3],
    ['Home', 1],
    ['ArrowLeft', 24],
    ['ArrowRight', 1],
    ['End', 24],
  ] as const) {
    await page.keyboard.press(key);
    await expect(status, key).toHaveText(`Photograph ${at} of 24`);
  }
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(third).toBeFocused();
});

test('a photograph is whole on every screen, whatever its shape', async ({ page }) => {
  await page.goto('/gallery/icw-2026');
  const image = page.getByRole('dialog').getByRole('img');
  for (const [at, shape] of [
    [2, 1280 / 854],
    [4, 900 / 1350],
    [5, 1280 / 639],
  ] as const) {
    await page.locator('main ul a').nth(at).click();
    await expect
      .poll(() => image.evaluate((one: HTMLImageElement) => one.complete && one.naturalWidth))
      .toBeGreaterThan(0);
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [844, 390],
      [320, 640],
    ] as const) {
      await page.setViewportSize({ width, height });
      const box = (await image.boundingBox())!;
      const name = `photograph ${at + 1} at ${width} by ${height}`;
      expect(box.x, name).toBeGreaterThanOrEqual(0);
      expect(box.y, name).toBeGreaterThan(48);
      expect(box.x + box.width, name).toBeLessThanOrEqual(width);
      expect(box.y + box.height, name).toBeLessThan(height - 48);
      expect(Math.abs(box.width / box.height - shape), name).toBeLessThan(0.03);
    }
    await page.keyboard.press('Escape');
  }
});

test('a finger turns the photographs of an album', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test move a finger');
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/gallery/icw-2025');
  await page.locator('main ul a').first().tap();
  const status = page.getByRole('dialog').getByRole('status');
  await expect(status).toHaveText('Photograph 1 of 24');
  const wire = await context.newCDPSession(page);
  const swipe = async (from: [number, number], to: [number, number]) => {
    const touch = (type: string, at?: [number, number]) =>
      wire.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: at ? [{ x: at[0], y: at[1] }] : [],
      });
    await touch('touchStart', from);
    await touch('touchMove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
    await touch('touchMove', to);
    await touch('touchEnd');
  };
  await swipe([320, 420], [90, 430]);
  await expect(status).toHaveText('Photograph 2 of 24');
  await swipe([90, 420], [320, 430]);
  await expect(status).toHaveText('Photograph 1 of 24');
  // A short move and a move down are something else.
  await swipe([200, 420], [170, 420]);
  await swipe([200, 300], [260, 600]);
  await expect(status).toHaveText('Photograph 1 of 24');
  await shot(page, 'w08-photograph-phone');
  await context.close();
});

test('the shop: a cart up to the payment, and there nothing can be bought', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'GET') return;
    // Only that a page was opened (A5.2). Exactly these three, so nothing of the cart can be in it.
    const counted =
      /^\{"page":"\/(shop[a-z\/-]*|contact)","device":"computer","source":"(direct|site)"\}$/;
    if (request.url().endsWith('/api/page-view') && counted.test(request.postData() ?? '')) return;
    sent.push(request.url());
  });
  await page.goto('/shop');
  await expect(main(page)).toContainText('₦4,150');
  await page.getByRole('button', { name: /^Add to cart.*Impact Magazine 2026$/ }).click();
  await expect(main(page).getByText('Added. See your cart')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View cart (1)' })).toBeVisible();
  await page.getByRole('link', { name: 'The World of Coaching' }).first().click();
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('link', { name: 'View cart (2)' }).click();
  await expect(page).toHaveURL(/\/shop\/cart$/);
  const total = page.getByRole('region', { name: 'Payment' }).getByRole('status');
  await expect(total).toHaveText('₦14,110');
  await page.getByLabel('Quantity of Impact Magazine 2026').selectOption('3');
  await expect(total).toHaveText('₦22,410');
  await expect(main(page).getByText('Not available to buy here yet')).toBeVisible();
  await shotAt(page, 'w08-cart-with-items');
  // It is still there after a reload.
  await page.reload();
  await expect(total).toHaveText('₦22,410');
  // Nothing here can pay, and no link leaves this website.
  await expect(main(page).getByRole('button')).toHaveText([/^Remove/, /^Remove/]);
  await expect(main(page).locator('form')).toHaveCount(0);
  await expect(main(page).locator('a[href^="http"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove Impact Magazine 2026' }).click();
  await expect(total).toHaveText('₦9,960');
  await main(page).getByRole('link', { name: 'Contact Us' }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await page.goto('/shop/cart');
  await page.getByRole('button', { name: /^Remove/ }).click();
  await expect(main(page).getByText('Your cart is empty')).toBeVisible();
  expect(sent).toEqual([]);
});

test('the questions: a search as you type, and an answer that opens', async ({ page }) => {
  await page.goto('/faqs');
  const topics = main(page).getByRole('heading', { level: 2 });
  // Twelve topics, and the way to other help below them.
  await expect(topics).toHaveCount(13);
  const field = page.getByLabel('Search the questions');
  await field.fill('mentoring');
  await expect(page.getByRole('search', { name: 'Questions' }).getByRole('status')).toHaveText(
    /^\d+ questions? fits?$/,
  );
  const question = main(page).locator('summary').first();
  await question.click();
  await expect(main(page).locator('details p').first()).toBeVisible();
  await field.fill('xyzzy');
  await expect(main(page)).toContainText('No question fits');
  await expect(main(page).getByRole('link', { name: 'write to us' })).toBeVisible();
  await field.fill('');
  await expect(topics).toHaveCount(13);
});

test('the search of the questions counts what was typed before the scripts came', async ({
  page,
}) => {
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto('/faqs', { waitUntil: 'commit' });
  await page.getByLabel('Search the questions').fill('mentoring');
  await expect(page.getByRole('search', { name: 'Questions' }).getByRole('status')).toHaveText(
    /^\d+ questions? fits?$/,
    { timeout: 15_000 },
  );
  await expect(page.getByLabel('Search the questions')).toHaveValue('mentoring');
});

test('an enquiry names each mistake, goes once to the mailbox, and never to the visitor', async ({
  page,
}) => {
  const mark = randomBytes(4).toString('hex');
  const subject = `Enquiry ${mark}`;
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/contact');
  await expect(main(page).getByText('13A Elm St, Osborne 2')).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'info@icfnigeria.org' })).toHaveAttribute(
    'href',
    'mailto:info@icfnigeria.org',
  );
  await expect(main(page).locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(main(page).getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=13A\+Elm\+St/,
  );
  await page.getByLabel('Full name').fill('Ada Example');
  await page.getByLabel('Email address').fill(`ada-${mark}@example.test`);
  await page.getByLabel('Telephone (optional)').fill('call me');
  await page.getByLabel('What is it about?').selectOption({ label: 'Partnership and sponsorship' });
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Message').fill('An invented message.');
  await page.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(page.getByLabel('Telephone (optional)')).toHaveAttribute('aria-invalid', 'true');
  await expect(
    page.getByRole('link', { name: 'Check the telephone number, or leave it empty.' }),
  ).toBeVisible();
  // Nothing that was typed is lost.
  await expect(page.getByLabel('Subject')).toHaveValue(subject);
  await shot(page, 'w08-contact-mistake');
  await page.getByLabel('Telephone (optional)').fill('+234 000 000 0000');
  await page.getByRole('button', { name: 'Send enquiry' }).dblclick();
  await expect(page.getByText('Your enquiry is on its way to ICF Nigeria')).toBeVisible();
  const reference = await page.getByText(/^CE-/).innerText();
  await shot(page, 'w08-contact-sent');
  const to = async (address: string) =>
    (await emailsTo(address)).filter(({ text }) => text.includes(subject));
  await expect
    .poll(async () => (await to('contact@example.test')).length, { timeout: 20_000 })
    .toBe(1);
  const [message] = await to('contact@example.test');
  for (const words of [reference, '+234 000 000 0000', 'An invented message.'])
    expect(message!.text).toContain(words);
  expect(await to('support@example.test')).toEqual([]);
  expect(await to(`ada-${mark}@example.test`)).toEqual([]);
});

test('the map stands on the Contact page only, and nothing else comes from another website', async ({
  page,
}) => {
  const outside: string[] = [];
  // Answered here, so that the test needs no internet and tells Google nothing.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => {
    outside.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: '<p>An invented map</p>' });
  });
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  // The way of a visitor: from another page.
  await page.goto('/about');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Contact Us' })
    .click();
  await expect(page).toHaveURL(/\/contact$/);
  const map = page.locator('iframe');
  await expect(map).toHaveAttribute('title', /^Map: /);
  await map.scrollIntoViewIfNeeded();
  await expect(page.frameLocator('iframe').getByText('An invented map')).toBeVisible();
  expect(outside).toHaveLength(1);
  expect(outside[0]).toMatch(
    /^https:\/\/www\.google\.com\/maps\/embed\?.*13A\+Elm\+St,\+Osborne\+2/,
  );
  expect(problems).toEqual([]);
  // Elsewhere the browser refuses the same frame.
  await page.goto('/about');
  await page.evaluate((src) => {
    const frame = document.createElement('iframe');
    frame.src = src;
    document.body.append(frame);
  }, outside[0]!);
  await expect.poll(() => problems.join()).toMatch(/Content Security Policy|frame/i);
  expect(outside).toHaveLength(1);
});

test('without a mailbox the form is not there, and the server takes nothing', async ({ page }) => {
  await page.goto(`${closed}/contact`);
  await expect(page.getByText('This form is not open yet')).toBeVisible();
  await expect(main(page).getByRole('button')).toHaveCount(0);
  const answer = await page.request.post(`${closed}/api/contact`, {
    data: {
      name: 'Ada Example',
      email: 'a@example.test',
      category: 'other',
      subject: 'x',
      message: 'x',
    },
    headers: { origin: closed },
  });
  expect(answer.status()).toBe(403);
});

test('without scripts the pages still show everything that can work', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  await page.goto('/faqs');
  await expect(page.getByLabel('Search the questions')).toBeHidden();
  await main(page).locator('summary').first().click();
  await expect(main(page).locator('details p').first()).toBeVisible();
  await page.goto('/shop');
  await expect(main(page)).toContainText('₦9,960');
  await expect(page.getByRole('button', { name: /^Add to cart/ })).toHaveCount(0);
  await page.goto('/gallery/icw-2026');
  await expect(page.locator('main ul a').first()).toHaveAttribute('href', /01-large\.webp$/);
  await page.goto('/news-and-articles?words=manager');
  await expect(main(page).getByRole('heading', { level: 3 }).first()).toBeVisible();
  await context.close();
});
