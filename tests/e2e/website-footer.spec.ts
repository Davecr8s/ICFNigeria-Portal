import { expect, test, type Page } from '@playwright/test';
import { signInAs } from './accounts';
import { shotAt } from './shot';

// Website step W09: one dark grey footer on every page, and the small one where somebody signs in, joins or orders.
const footer = (page: Page) => page.getByRole('contentinfo');
const graphite = 'rgb(36, 39, 43)';
const groups = {
  About: [
    ['ICF Nigeria', '/about'],
    ['Leadership', '/leadership'],
    ['Our Impact', '/#our-impact'],
    ['FAQs', '/faqs'],
    ['Contact Us', '/contact'],
  ],
  Membership: [
    ['Membership Directory', '/membership-directory'],
    ['How to Join', '/#how-to-join'],
    ['Apply for Membership', '/join'],
    ['Sign In', '/sign-in'],
    ['Membership Support', '/support'],
  ],
  Resources: [
    ['News & Articles', '/news-and-articles'],
    ['Events', '/events'],
    ['International Coaching Week', '/international-coaching-week'],
    ['Gallery', '/gallery'],
    ['Shop', '/shop'],
  ],
  'Legal and support': [
    ['Support', '/support'],
    ['Terms & Conditions', '/terms-and-conditions'],
    ['Privacy', '/privacy'],
  ],
} as const;
const copyright = '© 2027 ICF Nigeria Charter Chapter. | Developed by: Davecr8s Expressions UK';
const withGlobal = [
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
  '/faqs',
  '/contact',
  '/search',
  '/events',
  '/support',
  '/terms-and-conditions',
  '/privacy',
  '/missing-page',
];
const withSmall = [
  '/sign-in',
  '/join',
  '/forgot-password',
  '/activate',
  '/activate/confirm',
  '/reset-password',
  '/verify-email',
  '/email-change',
  '/events/place',
  '/shop/cart',
  '/admin',
];

test('the footer has the columns, words and links of the brief', async ({ page }) => {
  await page.goto('/');
  for (const [name, links] of Object.entries(groups)) {
    const list = footer(page).getByRole('navigation', { name, exact: true }).getByRole('link');
    await expect(list).toHaveText(links.map(([label]) => label));
    for (const [index, [, href]] of links.entries())
      await expect(list.nth(index)).toHaveAttribute('href', href);
  }
  const contact = footer(page).getByRole('region', { name: 'Contact' });
  await expect(contact.getByRole('link')).toHaveAttribute('href', 'mailto:info@icfnigeria.org');
  await expect(contact).toContainText('13A Elm St, Osborne 2');
  await expect(footer(page).locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(footer(page).getByText('ICF Nigeria, empowering coaches nationwide')).toBeVisible();
  await expect(footer(page).getByText(copyright, { exact: true })).toBeVisible();
  await expect(footer(page).getByText('Portal')).toHaveCount(0);
  const icons = footer(page).getByRole('list', { name: 'Follow ICF Nigeria' }).getByRole('link');
  await expect(icons).toHaveCount(5);
  for (const icon of await icons.all())
    await expect(icon).toHaveAttribute('rel', 'noopener noreferrer');
  const logo = footer(page).getByAltText('ICF Nigeria Chapter');
  await logo.scrollIntoViewIfNeeded();
  await expect
    .poll(() => logo.evaluate((one: HTMLImageElement) => one.naturalWidth / one.naturalHeight))
    .toBeCloseTo(106 / 44, 1);
});

test('every link of the footer reaches its page, or its place on the homepage', async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const [label, href] of Object.values(groups).flat()) {
    await page.goto('/about');
    await footer(page).getByRole('link', { name: label, exact: true }).click();
    await expect(page, label).toHaveURL(new RegExp(`${href.replace('?', '\\?')}$`));
    await expect(page.getByRole('heading', { level: 1 }), label).toBeVisible();
    const place = href.split('#')[1];
    if (place) await expect(page.locator(`#${place}`), label).toBeInViewport();
  }
});

test('one footer on every page, dark grey, and the small one only where it was asked for', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.route('https://www.google.com/**', (route) => route.fulfill({ body: '' }));
  for (const path of [...withGlobal, ...withSmall]) {
    await page.goto(path);
    await expect(footer(page), path).toHaveCount(1);
    await expect(footer(page), path).toHaveCSS('background-color', graphite);
    await expect(footer(page).getByText(copyright), path).toHaveCount(
      withGlobal.includes(path) ? 1 : 0,
    );
    // The way to the administrators stands on one page only.
    await expect(page.getByRole('link', { name: /ICF Admin/ }), path).toHaveCount(
      path === '/sign-in' ? 1 : 0,
    );
  }
  await signInAs(page.request, 'member');
  for (const path of ['/member', '/no-access', '/account/security']) {
    await page.goto(path);
    await expect(footer(page), path).toHaveCSS('background-color', graphite);
    await expect(footer(page).getByText(copyright), path).toHaveCount(0);
  }
});

test('the footer fits every screen, in five columns, three or two', async ({ page }) => {
  await page.goto('/about');
  for (const [width, columns] of [
    [1920, 5],
    [1440, 5],
    [1024, 5],
    [768, 3],
    [430, 2],
    [390, 2],
    [320, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const seen = await footer(page).evaluate((one) => {
      const grid = one.querySelector('.grid')!;
      const [words, legal] = [...grid.nextElementSibling!.children].map((part) =>
        part.getBoundingClientRect(),
      );
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cut: [...one.querySelectorAll('a, p, address')].filter(
          (part) => part.scrollWidth > part.clientWidth + 1 && part.clientWidth > 0,
        ).length,
        sameRow: legal!.top < words!.bottom,
        left: one.querySelector('img')!.getBoundingClientRect().left,
        above: document.querySelector('header img')!.getBoundingClientRect().left,
      };
    });
    expect(seen, `${width}`).toMatchObject({ columns, over: 0, cut: 0, sameRow: width >= 1024 });
    expect(seen.left, `${width}`).toBeCloseTo(seen.above, 0);
    if ([1440, 768, 390].includes(width)) {
      await footer(page).scrollIntoViewIfNeeded();
      await shotAt(page, `w09-footer-${width}`);
    }
  }
});

test('every link of the footer can be reached and seen by keyboard', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'Safari passes over links until its owner switches them on');
  await page.goto('/about');
  const links = footer(page).getByRole('link');
  await links.first().focus();
  const count = await links.count();
  for (let index = 0; index < count; index++) {
    await expect(links.nth(index)).toBeFocused();
    await expect(links.nth(index)).toHaveCSS('outline-color', 'rgb(0, 172, 199)');
    await page.keyboard.press('Tab');
  }
});
