import { expect, type Page } from '@playwright/test';

/**
 * Opens a page and waits until every part of it is there. Totals are sent after the page and first show a
 * placeholder, so measuring straight after `goto` can measure an unfinished page.
 */
export async function openPage(page: Page, path: string) {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible();
  await expect(page.locator('main').getByText(/^Loading(: | your )/), path).toHaveCount(0);
}
