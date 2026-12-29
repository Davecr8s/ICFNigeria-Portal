import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { and, eq, sql } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { pageView } from '../../src/platform/database/schema';
import { signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A5.2: counting how often public pages are opened. Other tests open pages meanwhile, so totals only grow.
const path = '/admin/dashboard/page-views';
const db = getDatabase();
let problems: string[];
let sent: { body: string; cookie: string | undefined }[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${[...randomBytes(3)].join('.')}` });
  problems = [];
  sent = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('request', async (request) => {
    if (!request.url().endsWith('/api/page-view')) return;
    const body = request.postData()!;
    sent.push({ body, cookie: (await request.allHeaders()).cookie });
  });
});
const views = async (page: string, source?: 'site' | 'search') => {
  const [row] = await db
    .select({ all: sql<number>`coalesce(sum(${pageView.views}), 0)::int` })
    .from(pageView)
    .where(and(eq(pageView.page, page), source && eq(pageView.source, source)));
  return row!.all;
};
const settled = (page: Page) => page.waitForLoadState('networkidle');

test('a visit is counted once for each page, without a cookie, and says only three things', async ({
  page,
  browserName,
}) => {
  await signInAs(page.request, 'it_admin');
  const before = await views('/leadership', 'search');
  await page.goto('/leadership', { referer: 'https://www.google.com/search?q=private' });
  await expect.poll(() => views('/leadership', 'search')).toBeGreaterThan(before);
  await settled(page);
  await page.goto('/about?email=ada@example.test');
  await settled(page);
  await page.reload();
  await settled(page);
  expect(sent.map(({ body }) => JSON.parse(body) as object)).toEqual([
    { page: '/leadership', device: 'computer', source: 'search' },
    { page: '/about', device: 'computer', source: 'direct' },
    { page: '/about', device: 'computer', source: 'site' },
  ]);
  // The person is signed in, and still nothing says who it was.
  // Safari's engine adds the cookie against the wish of the page. That the server never reads it has its own test.
  if (browserName !== 'webkit')
    expect(sent.map(({ cookie }) => cookie)).toEqual([undefined, undefined, undefined]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(problems).toEqual([]);
});

test('pages of the portal, of signing in and of administrators send nothing', async ({ page }) => {
  await signInAs(page.request, 'it_admin');
  for (const address of [
    '/admin/dashboard',
    path,
    '/staff',
    '/activate',
    '/forgot-password',
    '/shop/cart',
    '/search',
  ]) {
    await page.goto(address);
    await settled(page);
  }
  await page.goto('/no-such-page');
  await settled(page);
  expect(sent).toEqual([]);
});

test('the super admin reads the totals, one page and each day', async ({ page }) => {
  await db
    .insert(pageView)
    .values(
      Array.from({ length: 24 }, (_, index) => ({
        day: sql<string>`(now() at time zone 'Africa/Lagos')::date - ${index + 1}::int`,
        page: index % 3 ? '/about' : '/gallery',
        device: index % 2 ? ('phone' as const) : ('computer' as const),
        source: (['search', 'social', 'direct', 'site', 'other'] as const)[index % 5]!,
        views: 20 + ((index * 37) % 60),
      })),
    )
    .onConflictDoNothing();
  await signInAs(page.request, 'it_admin');
  await openPage(page, '/admin/dashboard');
  await page.getByRole('article').getByRole('link', { name: 'Page views' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page views');
  await expect(page.getByText('in the last 30 days, today included')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Most read pages' })).toContainText('/about');

  // Pointing at a day says what the table says.
  await page.locator('[data-day]').nth(20).hover();
  const readout = page.locator('[data-readout]');
  await expect(readout).toContainText(/\d+ views?/);
  const said = await readout.innerText();
  await page.getByText('Show each day as a table').click();
  const [number, day] = [said.match(/^[\d,]+/)![0], said.split('\n').at(-1)!];
  await expect(page.getByRole('row', { name: day }).getByRole('cell')).toHaveText(number);
  await expect(page.getByRole('row')).toHaveCount(31);
  await page.getByText('Show each day as a table').click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => scrollTo(0, 0));
  await shotAt(page, 'a52-all');

  await page.getByRole('link', { name: '7 days' }).click();
  await expect(page.getByText('in the last 7 days, today included')).toBeVisible();
  await page.getByRole('link', { name: 'About ICF Nigeria' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page views: About ICF Nigeria');
  await expect(page.getByRole('list', { name: 'Most read pages' })).toHaveCount(0);
  await expect(page.getByText('in the last 7 days, today included')).toBeVisible();
  await shotAt(page, 'a52-page');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const days of [7, 30, 90]) {
      await openPage(page, `${path}?days=${days}`);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `${width} ${days}`).toBeLessThanOrEqual(0);
    }
  }
  expect(problems).toEqual([]);
});

test('where it is not open, nothing is sent and nothing shows', async ({ page }) => {
  await page.goto('http://localhost:3211/about');
  await settled(page);
  expect(sent).toEqual([]);
  await signInAs(page.request, 'it_admin');
  await page.goto(`http://localhost:3211${path}`);
  await expect(page.getByText('This part is not open yet')).toBeVisible();
  await expect(page.locator('[data-total]')).toHaveCount(0);
});
