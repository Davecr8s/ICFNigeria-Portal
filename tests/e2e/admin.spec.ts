import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { totp } from '../totp';
import { createAccount, signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Website step W09: the administrators' sign-in and the first page behind it.
// Each test has its own network address, so the limit on sign-ins stays on and is not reached.
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
});

const banner = (page: Page) => page.getByRole('banner');
const dashboard = 'Administrator Control Dashboard';
const quick = ['How to Join', 'Apply for Membership', 'Events', 'Sign In'];
const fill = async (page: Page, email: string) => {
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Administrative Username').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(process.env.SEED_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
};
/** The blue row holds the social pages and the email address, and nothing for joining or signing in. */
async function expectNoQuickLinks(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Quick links' })).toHaveCount(0);
  const bar = banner(page).locator('> div').first();
  for (const label of quick)
    await expect(bar.getByRole('link', { name: label, exact: true })).toHaveCount(0);
  await expect(bar.getByRole('link')).toHaveCount(6);
}

test('ICF Admin stands before Support on the sign-in page and opens a new tab', async ({
  page,
  context,
}) => {
  await page.goto('/sign-in');
  const links = page.getByRole('contentinfo').getByRole('link');
  await expect(links.nth(0)).toHaveText('ICF Admin (opens in a new tab)');
  await expect(links.nth(1)).toHaveText('Support');
  const [tab] = await Promise.all([context.waitForEvent('page'), links.nth(0).click()]);
  await expect(tab).toHaveURL(/\/admin$/);
  await expect(tab.getByRole('heading', { level: 1 })).toHaveText('Administrator sign in');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('the sign-in for administrators has the header without quick links, and an eye', async ({
  page,
}) => {
  await openPage(page, '/admin');
  await page.waitForLoadState('networkidle');
  await expectNoQuickLinks(page);
  await expect(banner(page).getByText('Portal')).toHaveCount(0);
  await expect(banner(page).getByRole('button', { name: 'Sign Out' })).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link')).toHaveText([
    'Support',
    'Terms & Conditions',
    'Privacy',
  ]);
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('an invented password');
  const eye = page.getByRole('button', { name: 'Show password' });
  await expect(password).toHaveAttribute('type', 'password');
  await eye.click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(eye).toHaveAttribute('aria-pressed', 'true');
  await eye.click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(password).toHaveValue('an invented password');
  await shotAt(page, 'w09-admin');
});

test('an administrator signs in with a password and a code, and signs out again', async ({
  page,
}) => {
  const { email, uri } = await signInAs(page.request, 'it_admin');
  await page.context().clearCookies();
  await page.goto('/admin');
  await fill(page, email);
  await page.getByLabel('Code from your authenticator app').fill(totp(uri, 1));
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(dashboard);
  await expect(page).toHaveTitle(new RegExp(dashboard));
  await expectNoQuickLinks(page);
  await shotAt(page, 'w09-dashboard');
  // Each tile leads to a page that opens.
  for (const link of await page.getByRole('main').getByRole('link').all()) {
    const href = (await link.getAttribute('href'))!;
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  // Somebody who is signed in does not see the form again.
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await page.waitForLoadState('networkidle');

  const phone = page.viewportSize()!.width < 640;
  if (phone) await banner(page).locator('summary:visible', { hasText: 'Menu' }).click();
  await banner(page).locator('button:visible', { hasText: 'Sign Out' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByLabel('Administrative Username')).toBeVisible();
  await page.goto('/admin/dashboard');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('Sign Out stands right after the main menu, and everything fits', async ({ page }) => {
  await signInAs(page.request, 'it_admin');
  await page.goto('/admin/dashboard');
  for (const width of [1920, 1440, 1280, 1024, 768, 640, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const over = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await over(), `${width}`).toBeLessThanOrEqual(0);
    const button = banner(page).locator('button:visible', { hasText: 'Sign Out' });
    if (width < 640) {
      await expect(button, `${width}`).toHaveCount(0);
      continue;
    }
    const menu = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
    const own = (await button.boundingBox())!;
    const search = (await banner(page).getByRole('link', { name: 'Search' }).boundingBox())!;
    const logo = (await banner(page).locator('img').boundingBox())!;
    expect(own.x, `${width}`).toBeGreaterThanOrEqual(menu.x + menu.width);
    expect(own.x + own.width, `${width}`).toBeLessThanOrEqual(search.x);
    expect(menu.x, `${width}`).toBeGreaterThan(logo.x + logo.width);
    // On one line.
    expect(own.height, `${width}`).toBeLessThan(50);
  }
});

test('without two-step verification an administrator first has to set it up', async ({ page }) => {
  const { email } = await createAccount('it_admin');
  await page.goto('/admin');
  await fill(page, email);
  await expect(page).toHaveURL(/\/no-access\?reason=mfa$/);
  await expect(page.getByRole('link', { name: 'Set it up now' })).toBeVisible();
});

test('nobody else gets in: visitors, members, other staff, and a wrong password', async ({
  page,
}) => {
  await page.goto('/admin/dashboard');
  await expect(page).toHaveURL(/\/sign-in$/);

  await page.goto('/admin');
  await fill(page, 'nobody@example.test');
  await expect(page.getByRole('alert').first()).toContainText(
    'That username and password do not match an active account.',
  );

  const { email } = await createAccount('member');
  await fill(page, email);
  await expect(page).toHaveURL(/\/no-access$/);
  await page.goto('/admin');
  await expect(page.getByText('an account that is not an administrator')).toBeVisible();
  await expect(page.getByLabel('Administrative Username')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
  await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Administrative Username')).toBeVisible();

  for (const role of ['president', 'membership_director'] as const) {
    await signInAs(page.request, role);
    await page.goto('/admin/dashboard');
    await expect(page, role).toHaveURL(/\/no-access$/);
    await expect(page.getByText(dashboard), role).toHaveCount(0);
  }
});
