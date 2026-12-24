import { expect, test, type Page } from '@playwright/test';
import { sql } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { signInAs } from './accounts';

/** Moves the server's end of the session, and the browser's clock to just before its own warning. */
async function nearlyIdle(
  page: Page,
  userId: string,
  secondsLeft: number,
  startedAgo = '1 minute',
) {
  await getDatabase().execute(sql`
    update session set expires_at = now() + make_interval(secs => ${secondsLeft}),
      created_at = now() - ${startedAgo}::interval where user_id = ${userId}`);
  await page.clock.fastForward('18:05');
}
async function secondsLeft(userId: string) {
  const { rows } = await getDatabase().execute<{ left: string }>(
    sql`select extract(epoch from expires_at - now()) as left from session where user_id = ${userId}`,
  );
  return Number(rows[0]?.left ?? 0);
}
async function open(page: Page, path: string) {
  await page.clock.install();
  const first = page.waitForResponse('**/api/session');
  await page.goto(path);
  await first;
}
const warning = (page: Page) =>
  page.getByRole('alertdialog', { name: 'Your session is about to time out' });

test('a warning appears before an idle session ends, and one click keeps it', async ({ page }) => {
  const { id } = await signInAs(page.request, 'member');
  await open(page, '/member');
  await expect(warning(page)).toBeHidden();
  await nearlyIdle(page, id, 110);
  await expect(warning(page)).toBeVisible();
  await expect(warning(page)).toContainText('20 minutes without activity');
  await expect(page.getByRole('timer')).toHaveText(/^1:[0-5]\d$/);
  await expect(page.getByRole('button', { name: 'Stay signed in' })).toBeFocused();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    const box = (await warning(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  expect(await secondsLeft(id)).toBeLessThan(111);

  await page.keyboard.press('Enter');
  await expect(warning(page)).toBeHidden();
  expect(await secondsLeft(id)).toBeGreaterThan(1190);
});

test('without an answer the person is signed out and told why', async ({ page }) => {
  const { id } = await signInAs(page.request, 'member');
  await open(page, '/member');
  await nearlyIdle(page, id, 6);
  await expect(warning(page)).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in\?ended=1$/, { timeout: 15_000 });
  await expect(page.getByText('You have been signed out')).toBeVisible();
  await page.goto('/member');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('typing in a form keeps the session open', async ({ page }) => {
  const { id } = await signInAs(page.request, 'member');
  await open(page, '/account/security');
  await getDatabase().execute(
    sql`update session set expires_at = now() + interval '5 minutes' where user_id = ${id}`,
  );
  await page.clock.fastForward('02:00');
  expect(await secondsLeft(id)).toBeLessThan(301);
  await page.getByLabel('Current password').pressSequentially('some words');
  await expect.poll(() => secondsLeft(id)).toBeGreaterThan(1190);
  await expect(page.getByLabel('Current password')).toHaveValue('some words');
});

test('activity in another tab closes the warning, and eight hours cannot be extended', async ({
  page,
}) => {
  const { id } = await signInAs(page.request, 'member');
  await open(page, '/member');
  await nearlyIdle(page, id, 110);
  await expect(warning(page)).toBeVisible();
  await page.request.post('/api/session', { headers: { origin: process.env.APP_URL! } });
  await expect(warning(page)).toBeHidden({ timeout: 10_000 });

  await nearlyIdle(page, id, 100, '7 hours 58 minutes 20 seconds');
  await expect(warning(page)).toContainText('8 hours');
  await expect(page.getByRole('button', { name: 'Stay signed in' })).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(warning(page)).toBeHidden();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('the session address answers only for the caller', async ({ page, request }) => {
  const origin = process.env.APP_URL!;
  expect((await request.get('/api/session')).status()).toBe(401);
  expect((await request.post('/api/session', { headers: { origin } })).status()).toBe(401);
  await signInAs(page.request, 'member');
  const refused = await page.request.post('/api/session', {
    headers: { origin: 'https://elsewhere.example.test' },
  });
  expect(refused.status()).toBe(403);
  const response = await page.request.get('/api/session');
  expect(Object.keys(await response.json()).sort()).toEqual(['canExtend', 'secondsLeft']);
  expect(response.headers()['cache-control']).toBe('no-store');
});
