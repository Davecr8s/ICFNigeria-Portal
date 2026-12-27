import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import type { Page } from '@playwright/test';

/** Keeps a picture of what a journey really showed. Only `npm run uat` asks for them, and it says where they go. */
export async function shot(page: Page, name: string) {
  const folder = process.env.UAT_PICTURES;
  if (!folder) return;
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: path.join(folder, `${name}.png`), fullPage: true });
}

/** The same page on a phone, a tablet and a computer. */
export async function shotAt(page: Page, name: string) {
  if (!process.env.UAT_PICTURES) return;
  const before = page.viewportSize();
  for (const [device, width, height] of [
    ['phone', 390, 844],
    ['tablet', 768, 1024],
    ['desktop', 1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await shot(page, `${name}-${device}`);
  }
  if (before) await page.setViewportSize(before);
}
