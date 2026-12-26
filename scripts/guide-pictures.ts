/**
 * Takes the pictures of the guides in docs/guides/pictures, with invented people only.
 *
 * npm run guides:pictures                       a new database on this computer, the last build, the sample records
 * npm run guides:pictures -- --at <address>     another copy of the portal, such as staging. Sign in first, once for
 *                                               each guide: npx playwright open <address> --save-storage=.data/pictures/<guide>.json
 * npm run guides:pictures -- --only finance     one guide
 *
 * It reads pages and changes nothing. It stops if the portal does not say that its data is invented.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser, type BrowserContext } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import sharp from 'sharp';
import { needsMfa } from '../src/platform/permissions/policy';
import type { Role } from '../src/platform/permissions/roles';
import { totp } from '../tests/totp';
import { pictures, type Picture } from './guide-pages';
import { createStage } from './stage';
import { throwawayDatabases } from './throwaway';

const { values } = parseArgs({ options: { at: { type: 'string' }, only: { type: 'string' } } });
const timezoneId = 'Africa/Lagos';
const target = 'docs/guides/pictures';
const mark = 'Invented data. This is not the live portal.';
const wanted = pictures.filter((one) => !values.only || one.guide === values.only);
if (!wanted.length) throw new Error(`No guide has the name ${values.only}`);
mkdirSync(target, { recursive: true });

async function take(context: BrowserContext, one: Picture) {
  const page = await context.newPage();
  const [width, height] = one.phone ? [390, 1100] : [1400, 1000];
  await page.setViewportSize({ width, height });
  await page.goto(one.path);
  const main = page.locator('main').first();
  await main.getByRole('heading', { level: 1 }).first().waitFor();
  if (one.record) {
    // The sample records have known names. Elsewhere the first of the list will do.
    const named = main.getByRole('link', { name: one.record });
    const link = (await named.count()) ? named : main.locator('table a');
    await link.first().click();
    await page.waitForLoadState('networkidle');
  }
  // Totals arrive after the page.
  await main
    .getByText(/^Loading(: | your )/)
    .first()
    .waitFor({ state: 'hidden' });
  if (one.from) {
    const top = await page.getByText(one.from, { exact: true }).first().boundingBox();
    if (!top) throw new Error(`${one.name}: "${one.from}" is not on the page`);
    await page.evaluate((y) => window.scrollTo(0, y - 24), top.y);
  }
  const shown = await page.screenshot({ type: 'png' });
  await page.close();
  const bar = 34;
  const label = Buffer.from(
    `<svg width="${width}" height="${bar}"><rect width="100%" height="100%" fill="#17171c"/><text x="14" y="22" font-family="Arial" font-size="14" fill="#fff">Practice portal. Every name and amount is invented.</text></svg>`,
  );
  await sharp(shown)
    .extend({ top: bar, background: '#17171c' })
    .composite([{ input: label, top: 0, left: 0 }])
    .webp({ quality: 78 })
    .toFile(path.join(target, `${one.name}.webp`));
  console.log(`${one.name}: done`);
}

/** One browser window for each person, at most four at a time. */
async function takeAll(open: (role: Role, guide: string) => Promise<BrowserContext>) {
  const people = new Map<string, Picture[]>();
  for (const one of wanted) {
    const key = `${one.guide} ${one.role}`;
    people.set(key, [...(people.get(key) ?? []), one]);
  }
  const groups = [...people.values()];
  const next = async (): Promise<void> => {
    const group = groups.pop();
    if (!group) return;
    const context = await open(group[0]!.role, group[0]!.guide);
    try {
      const start = await context.newPage();
      await start.goto('/go');
      await start.getByRole('heading', { level: 1 }).waitFor();
      if (!(await start.getByText(mark).count()))
        throw new Error(`${group[0]!.guide}: the portal does not say that its data is invented`);
      await start.close();
      for (const one of group) await take(context, one);
    } finally {
      await context.close();
    }
    return next();
  };
  await Promise.all([next(), next(), next(), next()]);
}

async function elsewhere(browser: Browser, address: string) {
  await takeAll((_, guide) => {
    const storageState = `.data/pictures/${guide}.json`;
    if (!existsSync(storageState)) throw new Error(`Sign in first: ${storageState} is missing`);
    return browser.newContext({ baseURL: address, storageState, timezoneId });
  });
}

async function here(browser: Browser) {
  const databases = throwawayDatabases();
  await databases.admin.connect();
  const port = '3220';
  const password = `invented-${randomUUID()}`;
  process.env.APP_URL = `http://localhost:${port}`;
  const root = process.cwd();
  const stage = createStage({ root, folder: root, port, appAt: databases.appAt, password });
  try {
    const name = await databases.create('guides_test');
    const { migrateDatabase } = await import('./migrate-database');
    await migrateDatabase(databases.ownerAt(name), databases.appAt(name));
    process.env.DATABASE_URL = databases.appAt(name);
    const { getDatabase } = await import('../src/platform/database/client');
    const { createSampleAccounts, createSampleRecords } = await import('./sample-data');
    const db = getDatabase();
    await createSampleAccounts(db, await hashPassword(password));
    await createSampleRecords(db);
    await db.$client.end();
    stage.startApp(name);
    await stage.until('The portal starts', 60, stage.healthy);
    let number = 0;
    await takeAll(async (role) => {
      const context = await browser.newContext({ baseURL: stage.site, timezoneId });
      const headers = { origin: stage.site, 'x-forwarded-for': `10.60.0.${++number}` };
      const post = async (to: string, data: object) => {
        const answer = await context.request.post(`/api/auth${to}`, { data, headers });
        if (!answer.ok()) throw new Error(`${role}: sign-in answered ${answer.status()}`);
        return answer.json();
      };
      await post('/sign-in/email', {
        email: `${role.replaceAll('_', '-')}@example.test`,
        password,
      });
      if (needsMfa(role)) {
        const { totpURI } = await post('/two-factor/enable', { password });
        await post('/two-factor/verify-totp', { code: totp(totpURI) });
      }
      return context;
    });
  } finally {
    await stage.endAll();
    await databases.dropAll();
  }
}

const browser = await chromium.launch();
try {
  await (values.at ? elsewhere(browser, values.at) : here(browser));
} finally {
  await browser.close();
}
