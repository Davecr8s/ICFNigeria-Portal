import { expect, test, type Page } from '@playwright/test';

const confirmed = 'http://localhost:3211';
const links = {
  'Apply for Membership': 'https://www.example.test/join',
  Renew: 'https://www.example.test/renew',
  Events: 'https://www.example.test/events',
};

async function internalLinks(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('a[href]')]
      .map((link) => link.href)
      .filter((href) => href.startsWith(location.origin)),
  );
}

test('Join leads to the open application, and stays closed where it is switched off', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await expect(page.getByText('once applications open')).toHaveCount(0);
  await page
    .getByRole('region', { name: 'Your membership' })
    .getByRole('link', { name: 'Apply for Membership' })
    .click();
  await expect(page.getByRole('button', { name: 'Send me a link' })).toBeVisible();

  await page.goto(`${confirmed}/join`);
  await expect(page.getByText('Applications are not open here yet')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  const answer = await request.post(`${confirmed}/api/join`, {
    data: { name: 'Ada Example', email: 'closed@example.test' },
    headers: { origin: confirmed },
  });
  expect(answer.status()).toBe(403);
});

test('Apply for Membership stands in the menu, on the home page and beside the sign-in form', async ({
  page,
}) => {
  await page.goto('/');
  const links = page.getByRole('link', { name: 'Apply for Membership' });
  await expect(
    page.locator('header').getByRole('link', { name: 'Apply for Membership' }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Apply for Membership' }),
  ).toHaveCount(2);
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'Apply for Membership' }),
  ).toHaveCount(1);
  for (const link of await links.all()) await expect(link).toHaveAttribute('href', '/join');
  await page.goto('/sign-in');
  const beside = page.getByRole('region', { name: 'New to ICF Nigeria?' });
  await expect(beside.getByRole('link', { name: 'Apply for Membership' })).toHaveAttribute(
    'href',
    '/join',
  );
  await expect(beside.getByRole('link', { name: 'Activate your account.' })).toHaveAttribute(
    'href',
    '/activate',
  );
  await expect(page.getByText('separate from ICF Global membership')).toBeVisible();
});

test('unconfirmed links are labelled and cannot be followed', async ({ page }) => {
  await page.goto('/');
  const panel = page.getByRole('region', { name: 'Your membership' });
  await expect(panel.getByRole('listitem').filter({ hasText: 'Renew' })).toContainText(
    'Not open yet',
  );
  await expect(page.getByRole('link', { name: 'Renew', exact: true })).toHaveCount(0);
  // Events are open on this server, so they lead to the portal's own calendar and never to another site.
  await expect(panel.getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/events');
  // The website of ICF Nigeria is not confirmed, so the footer does not name it.
  // The homepage has the footer of the website. This one stands on pages with one task, such as signing in.
  await page.goto('/sign-in');
  await expect(page.getByRole('contentinfo').getByRole('link')).toHaveText([
    'ICF Admin (opens in a new tab)',
    'Support',
    'Terms & Conditions',
    'Privacy',
  ]);
});

test('confirmed links open the configured addresses', async ({ page }) => {
  await page.goto(confirmed);
  const panel = page.getByRole('region', { name: 'Your membership' });
  for (const [label, href] of Object.entries(links))
    await expect(panel.getByRole('link', { name: label })).toHaveAttribute('href', href);
  await expect(page.getByText(/not (open|available) yet/i)).toHaveCount(0);
  await expect(page.getByText('once applications open')).toHaveCount(0);
  // The footer of the website leads to the configured addresses, and the small one names the website.
  const footer = page.getByRole('contentinfo');
  for (const label of ['Apply for Membership', 'Events'] as const)
    await expect(footer.getByRole('link', { name: label, exact: true })).toHaveAttribute(
      'href',
      links[label],
    );
  await page.goto(`${confirmed}/sign-in`);
  for (const label of ['ICF Nigeria website', 'Support', 'Privacy'])
    await expect(footer.getByRole('link', { name: label })).toBeVisible();
});

test('every internal link reaches a page and an existing section', async ({ page, request }) => {
  for (const path of [
    '/',
    '/sign-in',
    '/support',
    '/terms-and-conditions',
    '/privacy',
    '/missing-page',
  ]) {
    await page.goto(path);
    for (const href of new Set(await internalLinks(page))) {
      const samePage = new URL(href).pathname === path;
      if (!samePage) expect((await request.get(href)).status(), href).toBe(200);
      const id = new URL(href).hash.slice(1);
      if (!id) continue;
      await page.goto(href);
      await expect(page.locator(`[id="${id}"]`), href).toHaveCount(1);
      await page.goto(path);
    }
  }
});

test('the phone menu opens, closes on Escape and reaches its links', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/sign-in');
  const button = page.locator('header summary').first();
  await button.focus();
  await page.keyboard.press('Enter');
  const join = page.getByRole('navigation', { name: 'Main' }).getByRole('link', {
    name: 'How to join',
  });
  await expect(join).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(join).toBeHidden();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await join.press('Enter');
  await expect(page.getByRole('heading', { name: 'How to join' })).toBeInViewport();
});

test('the page and its menu work without scripts', async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto(process.env.APP_URL!);
  await page.locator('header summary').first().click();
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.locator('summary:visible', { hasText: 'Resources' }).click();
  await menu.getByRole('link', { name: 'Gallery' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gallery');
  await page.locator('header').getByRole('link', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back');
  await context.close();
});

test('a phone with a very sharp screen gets no heavier photograph', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
  });
  const page = await context.newPage();
  const files: string[] = [];
  page.on('request', (request) => files.push(new URL(request.url()).pathname));
  await page.goto(process.env.APP_URL!, { waitUntil: 'networkidle' });
  const [first, ...later] = files.filter((file) => file.startsWith('/hero/'));
  expect(first).toBe('/hero/networking-768.avif');
  // Those further down come in any order.
  expect(later.sort()).toEqual([
    '/hero/website/conversation-720.avif',
    '/hero/website/listening-780.avif',
  ]);
  await context.close();
});

test('a phone downloads phone-sized photographs and each font once', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const files: string[] = [];
  page.on('request', (request) => files.push(new URL(request.url()).pathname));
  await page.goto(process.env.APP_URL!, { waitUntil: 'networkidle' });
  const [first, ...later] = files.filter((file) => file.startsWith('/hero/'));
  expect(first).toBe('/hero/networking-768.avif');
  // Those further down come in any order.
  expect(later.sort()).toEqual([
    '/hero/networking-720.avif',
    '/hero/website/conversation-720.avif',
    '/hero/website/listening-780.avif',
  ]);
  const fonts = files.filter((file) => file.endsWith('.woff2'));
  expect(new Set(fonts).size).toBe(fonts.length);
  expect(fonts).toHaveLength(2);
  await expect(page.locator('link[rel="preload"][as="font"]')).toHaveCount(1);
  await context.close();
});

test('reduced motion removes transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const seconds = await page
    .getByRole('region', { name: 'Your membership' })
    .getByRole('link', { name: 'Sign in' })
    .evaluate((link) => parseFloat(getComputedStyle(link).transitionDuration));
  expect(seconds).toBeLessThan(0.001);
});
