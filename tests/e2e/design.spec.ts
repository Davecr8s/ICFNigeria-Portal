import { expect, test } from '@playwright/test';
import { openPage } from './open';

for (const width of [320, 390, 768, 1440]) {
  test(`nothing is clipped at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '/',
      '/sign-in',
      '/support',
      '/terms-and-conditions',
      '/privacy',
      '/style-guide',
    ]) {
      await openPage(page, path);
      const faults = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        return [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((element) => {
            const box = element.getBoundingClientRect();
            if (box.width <= 1 || element.closest('.sr-only')) return false;
            // Logos pass through their window on purpose. website-community.spec.ts checks them standing still.
            if (element.closest('.website-partners-track')) return false;
            return box.right > limit + 1 || box.left < -1;
          })
          .map((element) => `${element.tagName} ${element.textContent?.slice(0, 40)}`);
      });
      expect(faults, `${path} at ${width}px`).toEqual([]);
    }
  });
}

test('the logo and every hero photograph load', async ({ page }) => {
  await page.goto('/');
  const loaded = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;
  for (const area of ['banner', 'contentinfo'] as const) {
    const logo = page.getByRole(area).getByAltText('ICF Nigeria Chapter');
    await logo.scrollIntoViewIfNeeded();
    await expect.poll(() => logo.evaluate(loaded)).toBe(true);
  }

  const photo = page.getByRole('group', { name: 'Photographs' }).getByRole('img');
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) {
    await expect.poll(() => photo.evaluate(loaded)).toBe(true);
    seen.add((await photo.getAttribute('alt'))!);
    await page.getByRole('button', { name: 'Next photograph' }).click();
  }
  expect(seen.size).toBe(5);
  await page.getByRole('button', { name: 'Previous photograph' }).click();
  await expect(photo).toHaveAttribute('alt', 'Four people laughing together at a social event');
});

test('both logo versions load in the style guide', async ({ page }) => {
  await page.goto('/style-guide');
  const logos = page.locator('#logo').getByAltText('ICF Nigeria Chapter');
  await expect(logos).toHaveCount(3);
  for (const logo of await logos.all())
    await expect
      .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
});

test('a dialog holds focus, closes on Escape and returns focus', async ({ page }) => {
  await page.goto('/style-guide');
  const trigger = page.getByRole('button', { name: 'Decline application' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Decline this application?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await dialog.getByRole('button', { name: 'Keep open' }).click();
  await expect(dialog).toBeHidden();
});

test('a failed form names each error and links to its field', async ({ page }) => {
  await page.goto('/style-guide');
  await page.getByRole('button', { name: 'Check form' }).click();
  const summary = page.getByRole('group', { name: 'Check the following' });
  await expect(summary).toBeFocused();
  await summary.getByRole('link', { name: 'Enter a name' }).click();
  const field = page.getByLabel('Name', { exact: true });
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription('Enter a name');
});

test('the small-screen menu works by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/style-guide');
  const menu = page.getByRole('navigation', { name: 'Sections' });
  await menu.locator('summary').focus();
  await page.keyboard.press('Enter');
  await menu.getByRole('link', { name: 'Forms' }).press('Enter');
  await expect(menu.getByRole('link', { name: 'Forms' })).toBeHidden();
  await expect(page).toHaveURL(/#forms$/);
});
