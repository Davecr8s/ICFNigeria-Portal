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
