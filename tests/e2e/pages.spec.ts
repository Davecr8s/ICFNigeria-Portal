import { expect, test } from '@playwright/test';

for (const path of [
  '/',
  '/join',
  '/sign-in',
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
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}

test('keyboard users can skip to the content', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});
