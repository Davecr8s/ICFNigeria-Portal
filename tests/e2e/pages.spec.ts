import { expect, test } from '@playwright/test';

for (const path of [
  '/',
  '/about',
  '/leadership',
  '/membership-directory',
  '/news-and-articles',
  '/news-and-articles/icw-2025',
  '/international-coaching-week',
  '/events',
  '/gallery',
  '/gallery/icw-2026',
  '/shop',
  '/shop/the-world-of-coaching',
  '/shop/cart',
  '/faqs',
  '/contact',
  '/search',
  '/search?q=membership',
  '/join',
  '/activate',
  '/activate/confirm',
  '/sign-in',
  '/admin',
  '/support',
  '/terms-and-conditions',
  '/privacy',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/no-access',
  '/missing-page',
]) {
  test(`${path} loads cleanly and fits the screen`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      // The browser itself reports the intended 404 for the missing page.
      if (message.type() === 'error' && !message.text().includes('status of 404'))
        problems.push(message.text());
    });
    // The map on the Contact page. No test needs the internet, or fails because a map did.
    await page.route('https://www.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>An invented map</p>' }),
    );
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

test('keyboard users can skip to the content', async ({ page, browserName }) => {
  await page.goto('/');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  // Safari passes over links until its owner switches them on, so there the link itself is tried.
  if (browserName === 'webkit') await skip.focus();
  else await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});
