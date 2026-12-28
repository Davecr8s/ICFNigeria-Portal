import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './accounts';
import { shotAt } from './shot';

// Website step W02: the header with two rows, its menus, and the word "Portal" on one page only.
const header = (page: Page) => page.getByRole('banner');
const group = (page: Page, name: string) =>
  header(page).locator('summary:visible', { hasText: name });
const mainMenu = (page: Page) => page.getByRole('navigation', { name: 'Main' });

const social = [
  ['Facebook', 'https://web.facebook.com/icfnigeria'],
  ['X', 'https://x.com/ICFNigeria'],
  ['Instagram', 'https://www.instagram.com/icf_nigeria/'],
  ['LinkedIn', 'https://www.linkedin.com/company/icf-nigeria/'],
  ['YouTube', 'https://www.youtube.com/@icfnigeriachapter8917'],
] as const;
const groups = {
  'About Us': [
    ['ICF Nigeria', '/about'],
    ['Leadership', '/leadership'],
  ],
  Membership: [
    ['Membership Directory', '/membership-directory'],
    ['How to Become a Member', '/#how-to-join'],
    ['Apply for Membership', '/join'],
  ],
  Resources: [
    ['News & Articles', '/news-and-articles'],
    ['Events', '/events'],
    ['Gallery', '/gallery'],
    ['Shop', '/shop'],
  ],
} as const;
/** Open to a visitor, with the header of the website and without the word "Portal". */
const visitorPages = [
  '/',
  '/about',
  '/leadership',
  '/membership-directory',
  '/news-and-articles',
  '/news-and-articles/icw-2025',
  '/international-coaching-week',
  '/gallery',
  '/gallery/icw-2026',
  '/shop',
  '/shop/the-world-of-coaching',
  '/shop/cart',
  '/faqs',
  '/contact',
  '/search',
  '/join',
  '/activate',
  '/activate/confirm',
  '/events',
  '/events/place',
  '/email-change',
  '/support',
  '/terms-and-conditions',
  '/privacy',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/missing-page',
];

test('the blue row holds the social pages, the email address and four links, in the order asked for', async ({
  page,
}) => {
  await page.goto('/');
  const icons = page.getByRole('list', { name: 'ICF Nigeria on social media' }).getByRole('link');
  await expect(icons).toHaveCount(5);
  for (const [index, [name, href]] of social.entries()) {
    const icon = icons.nth(index);
    await expect(icon).toHaveAccessibleName(`ICF Nigeria on ${name} (opens in a new tab)`);
    await expect(icon).toHaveAttribute('href', href);
    await expect(icon).toHaveAttribute('target', '_blank');
    await expect(icon).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(icon).toHaveText('');
  }
  await expect(header(page).getByRole('link', { name: 'info@icfnigeria.org' })).toHaveAttribute(
    'href',
    'mailto:info@icfnigeria.org',
  );
  const quick = page.getByRole('navigation', { name: 'Quick links' }).getByRole('link');
  await expect(quick).toHaveText(['How to Join', 'Apply for Membership', 'Events', 'Sign In']);
  expect(await quick.evaluateAll((all) => all.map((one) => one.getAttribute('href')))).toEqual([
    '/#how-to-join',
    '/join',
    '/events',
    '/sign-in',
  ]);
});

test('the main menu has the order asked for, and every link in it opens a page', async ({
  page,
  request,
}) => {
  await page.goto('/');
  const entries = mainMenu(page).locator('ul:visible').first().locator('> li');
  expect(
    await entries.evaluateAll((all) =>
      all.map((one) => (one.querySelector('summary') ?? one).textContent),
    ),
  ).toEqual(['Home', 'About Us', 'Membership', 'Resources', 'Events', 'FAQs', 'Contact Us']);
  await expect(header(page).getByRole('link', { name: 'Search' })).toHaveAttribute(
    'href',
    '/search',
  );
  for (const [name, items] of Object.entries(groups)) {
    await group(page, name).click();
    const links = mainMenu(page).locator('details[open]').getByRole('link');
    await expect(links).toHaveText(items.map(([label]) => label));
    expect(await links.evaluateAll((all) => all.map((one) => one.getAttribute('href')))).toEqual(
      items.map(([, href]) => href),
    );
  }
  const addresses = await header(page)
    .locator('a[href^="/"]')
    .evaluateAll((all) => all.map((one) => one.getAttribute('href')!));
  for (const address of new Set(addresses))
    expect((await request.get(address)).status(), address).toBe(200);
});

test('a menu opens by mouse, and closes by a press elsewhere, another menu and a choice', async ({
  page,
}) => {
  await page.goto('/support');
  const open = mainMenu(page).locator('details[open]');
  await group(page, 'Resources').click();
  await expect(header(page).getByRole('link', { name: 'Gallery' })).toBeInViewport();
  await group(page, 'Membership').click();
  await expect(open).toHaveCount(1);
  await expect(header(page).getByRole('link', { name: 'Gallery' })).toBeHidden();
  await page.mouse.click(700, 500);
  await expect(open).toHaveCount(0);
  // Also where nothing can take the keyboard: between the two halves of the blue row.
  await group(page, 'Membership').click();
  await expect(open).toHaveCount(1);
  await page.mouse.click(640, 22);
  await expect(open).toHaveCount(0);
  // The menu lies above the page, so its links can be pressed.
  await group(page, 'About Us').click();
  await header(page).getByRole('link', { name: 'Leadership' }).click();
  await expect(page).toHaveURL(/\/leadership$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Leadership');
  await expect(group(page, 'About Us')).toHaveAttribute('data-here', 'true');
  await group(page, 'About Us').click();
  await expect(header(page).getByRole('link', { name: 'Leadership' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('a menu works by keyboard alone, and the keyboard can always be seen', async ({ page }) => {
  await page.goto('/faqs');
  const summary = group(page, 'Membership');
  await summary.focus();
  await page.keyboard.press('Enter');
  const first = header(page).getByRole('link', { name: 'Membership Directory' });
  await expect(first).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await expect(first).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  await expect(first).toBeHidden();
  await expect(summary).toBeFocused();
  await expect(summary).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Space');
  await expect(first).toBeVisible();
  // Moving on past the last link of the row leaves no menu open behind.
  await header(page).getByRole('link', { name: 'Search' }).focus();
  await page.keyboard.press('Tab');
  await expect(first).toBeHidden();
  const icon = header(page).getByRole('link', { name: /Facebook/ });
  await icon.focus();
  await expect(icon).toHaveCSS('outline-color', 'rgb(0, 172, 199)');
});

test('both rows stay in view, fit every screen and never cover a heading', async ({ page }) => {
  for (const width of [1920, 1440, 1366, 1024, 768, 430, 390, 375, 320]) {
    for (const path of ['/', '/sign-in']) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const at = `${path} at ${width}`;
      const rows = header(page).locator('> div');
      await page.evaluate(() => window.scrollTo(0, 400));
      const boxes = await rows.evaluateAll((all) =>
        all.map((one) => {
          const { top, height, width } = one.getBoundingClientRect();
          return { top, height, width };
        }),
      );
      expect(boxes, at).toEqual([
        { top: 0, height: 44, width },
        { top: 44, height: width >= 1024 ? 81 : 69, width },
      ]);
      const faults = await header(page).evaluate((element) => {
        const seen = [...element.querySelectorAll('a, summary')].filter(
          (one) => one.checkVisibility() && one.getBoundingClientRect().width > 2,
        );
        const boxes = seen.map((one) => one.getBoundingClientRect());
        const found = boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .flatMap((b, j) =>
              a.left < b.right - 0.5 &&
              b.left < a.right - 0.5 &&
              a.top < b.bottom - 0.5 &&
              b.top < a.bottom - 0.5
                ? [`${seen[i]!.textContent} meets ${seen[i + 1 + j]!.textContent}`]
                : [],
            ),
        );
        if (boxes.some((box) => box.right > document.documentElement.clientWidth || box.left < 0))
          found.push('outside the screen');
        const logo = element.querySelector('img')!.getBoundingClientRect().left;
        const mark = element.querySelector('svg')!.getBoundingClientRect().left;
        if (Math.abs(logo - mark) > 1)
          found.push(`the first icon is ${mark - logo}px off the logo`);
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth)
          found.push('the page scrolls sideways');
        return found;
      });
      expect(faults, at).toEqual([]);
    }
    await page.goto('/support');
    await page.goto('/#how-to-join');
    const join = page.getByRole('heading', { name: 'How to join' });
    await expect(join).toBeInViewport();
    const below = await join.evaluate(
      (one) =>
        one.getBoundingClientRect().top -
        document.querySelector('header')!.getBoundingClientRect().bottom,
    );
    expect(below, `heading below the header at ${width}`).toBeGreaterThanOrEqual(0);
  }
});

test('a field that the keyboard reaches is not hidden behind the header', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/support');
  await page.getByLabel('Message').focus();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab');
    // Safari scrolls a moment after the keyboard has moved.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const bottom = document.querySelector('header')!.getBoundingClientRect().bottom;
          return document.activeElement!.getBoundingClientRect().top < bottom - 1;
        }),
      )
      .toBe(false);
  }
});

test('a phone held sideways keeps its room for the page', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('/');
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(header(page)).not.toBeInViewport();
});

test('the phone menu works by touch, stays inside the screen and closes step by step', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: process.env.APP_URL,
    viewport: { width: 390, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/leadership');
  await expect(
    page.getByRole('navigation', { name: 'Quick links' }).getByRole('link', { name: 'Sign In' }),
  ).toBeInViewport();
  const button = group(page, 'Menu');
  // Where a finger would press. `tap` first scrolls the page by itself, and here it must not move.
  for (const name of ['Menu', 'Resources']) {
    const { x, y, width, height } = (await group(page, name).boundingBox())!;
    await page.touchscreen.tap(x + width / 2, y + height / 2);
  }
  await expect(header(page).getByRole('link', { name: 'Gallery' })).toBeVisible();
  const last = header(page).getByRole('link', { name: 'info@icfnigeria.org' });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await group(page, 'Resources').focus();
  await page.keyboard.press('Escape');
  await expect(header(page).getByRole('link', { name: 'Gallery' })).toBeHidden();
  await expect(group(page, 'Resources')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(group(page, 'Resources')).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.tap();
  await header(page).getByRole('link', { name: 'How to Join', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'How to join' })).toBeInViewport();
  await context.close();
});

test('the word "Portal" stands beside the logo on the sign-in page and on no other public page', async ({
  page,
}) => {
  const word = header(page).getByText('Portal', { exact: true });
  await page.goto('/sign-in');
  await expect(word).toBeVisible();
  for (const path of visitorPages) {
    await page.goto(path);
    await expect(header(page).getByAltText('ICF Nigeria Chapter'), path).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Quick links' }), path).toBeVisible();
    await expect(word, path).toHaveCount(0);
  }
});

test('signed-in pages keep the header of the portal', async ({ page }) => {
  await signInAs(page.request, 'member');
  for (const path of ['/member', '/account/security']) {
    await page.goto(path);
    await expect(header(page).getByText('Portal', { exact: true }), path).toBeVisible();
    await expect(page.locator('.website-header'), path).toHaveCount(0);
    await expect(header(page).getByRole('button', { name: 'Sign out' }), path).toBeVisible();
    await expect(header(page), path).toHaveCSS('position', 'relative');
    expect(
      await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingTop),
      path,
    ).toBe('24px');
  }
});

test('pictures of the header', async ({ page }) => {
  await page.goto('/about');
  await shotAt(page, 'w02-page');
  await page.goto('/');
  await shotAt(page, 'w02-home');
});
