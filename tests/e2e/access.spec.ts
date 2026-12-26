import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

async function signIn(page: Page, role: string, password = process.env.SEED_PASSWORD!) {
  // Each person has their own address, so the sign-in limit stays on and is not reached.
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(`${role}@example.test`);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('visitors are sent to sign in', async ({ page }) => {
  for (const path of ['/member', '/staff', '/board']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test('a member reaches only the member area, and sign-out ends access', async ({ page }) => {
  await signIn(page, 'member');
  await expect(page).toHaveURL(/\/member$/);
  for (const path of ['/staff', '/board']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/no-access$/);
  }
  await page.goto('/member');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto('/member');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('staff without two-step verification are held back', async ({ page }) => {
  await signIn(page, 'finance-director');
  await expect(page).toHaveURL(/\/no-access\?reason=mfa$/);
  // Our own messages only: the framework also reads out the title of each new page.
  await expect(page.locator('main [role=alert]').filter({ hasText: /\S/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Two-step verification needed');
});

test('a wrong password shows an error', async ({ page }) => {
  await signIn(page, 'member', 'not-the-password');
  await expect(page.getByRole('alert').filter({ hasText: 'do not match' })).toBeVisible();
});

test('health and security headers', async ({ request }) => {
  const health = await request.get('/api/health');
  expect(await health.json()).toEqual({ status: 'ok', database: 'ok' });
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toMatch(
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic';/,
  );
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-powered-by']).toBeUndefined();
});

test('the server refuses to start with unsafe settings', () => {
  const result = spawnSync(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', '3199'],
    {
      env: { ...process.env, PAYSTACK_SECRET_KEY: 'sk_live_not_a_real_key' },
      encoding: 'utf8',
      timeout: 20_000,
    },
  );
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('PAYSTACK_SECRET_KEY');
  expect(result.stderr).not.toContain('not_a_real_key');
});
