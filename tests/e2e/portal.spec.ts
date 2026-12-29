import { expect, test } from '@playwright/test';
import { protectedRoutes } from '../../src/app/routes';
import { roles, type Role } from '../../src/platform/permissions/roles';
import { signInAs } from './accounts';
import { openPage } from './open';

// Written out by hand from docs/role-matrix.md, so that a mistake in the policy file is caught.
const paying = ['/payment', '/payment/receipts', '/payment/history', '/payment/practice'];
const member = [
  '/member',
  '/member/profile',
  '/member/renewal',
  '/member/billing',
  '/member/directory',
  '/member/events',
  '/member/certificates',
  '/member/resources',
  ...paying,
];
const allowed: Record<Role, string[]> = {
  applicant: ['/application', '/application/form', ...paying],
  member,
  membership_director: [
    '/staff/minutes',
    '/staff/notices',
    '/staff/resources',
    '/staff/handovers',
    '/staff/support',
    '/staff',
    '/staff/membership',
    '/staff/membership/imports',
    '/staff/membership/members',
    '/staff/membership/renewals',
    '/staff/membership/reviews',
    '/staff/membership/activation',
    '/staff/membership/privacy',
    '/staff/register',
    '/staff/finance/fees',
    '/staff/attendance',
    '/staff/events',
    '/measures',
  ],
  membership_support: [
    '/staff',
    '/staff/notices',
    '/staff/resources',
    '/staff/membership',
    '/staff/membership/imports',
    '/staff/membership/members',
    '/staff/membership/renewals',
    '/staff/membership/reviews',
    '/staff/membership/activation',
    '/staff/membership/privacy',
  ],
  finance_director: [
    '/staff',
    '/staff/finance',
    '/staff/finance/fees',
    '/staff/finance/invoices',
    '/staff/finance/invoices/new',
    '/staff/finance/payments',
    '/staff/finance/notices',
    '/staff/finance/exceptions',
    '/staff/finance/corrections',
    '/staff/finance/history',
    '/staff/finance/accounts',
    '/staff/finance/accounts/payment',
    '/staff/finance/transfers',
    '/staff/finance/evidence',
    '/staff/finance/statements',
    '/staff/finance/statements/columns',
    '/staff/finance/payouts',
    '/staff/finance/differences',
    '/staff/finance/reports',
    '/staff/finance/renewals',
    '/staff/transfers',
    '/staff/register',
    '/staff/events',
    '/measures',
    '/payment/receipts',
  ],
  finance_support: [
    '/staff',
    '/staff/finance',
    '/staff/finance/history',
    '/staff/finance/transfers',
    '/staff/finance/evidence',
    '/staff/finance/statements',
    '/staff/finance/statements/columns',
    '/staff/register',
  ],
  education_director: [
    '/staff',
    '/staff/education',
    '/staff/education/events',
    '/staff/education/attendance',
    '/staff/education/results',
    '/staff/education/rules',
    '/staff/education/designs',
    '/staff/education/certificates',
    '/staff/education/reports',
    '/staff/education/attention',
    '/staff/education/zoom',
    '/staff/events',
    '/measures',
  ],
  education_team: [
    '/staff',
    '/staff/education',
    '/staff/education/events',
    '/staff/education/attendance',
    '/staff/education/results',
    '/staff/education/rules',
    '/staff/education/designs',
    '/staff/education/certificates',
    '/staff/education/reports',
    '/staff/education/attention',
    '/staff/education/zoom',
  ],
  president: [
    '/board',
    '/measures',
    '/staff',
    '/staff/governance',
    '/staff/governance/decisions',
    '/staff/governance/approvals',
    '/staff/status',
    '/staff/corrections',
    '/staff/transfers',
    '/staff/fees',
    '/staff/renewals',
    '/staff/attendance',
    '/staff/notices',
    '/staff/resources',
    '/staff/access',
    '/staff/handovers',
    '/staff/support',
    '/staff/audit',
  ],
  vice_president: ['/board', '/board/minutes', '/measures'],
  board_member: ['/board', '/board/minutes', '/measures'],
  secretary: [
    '/staff',
    '/staff/minutes',
    '/staff/governance',
    '/staff/governance/decisions',
    '/staff/governance/approvals',
    '/staff/notices',
    '/staff/resources',
    '/staff/access',
    '/staff/handovers',
    '/staff/support',
  ],
  it_admin: [
    '/admin/dashboard',
    '/admin/dashboard/pages',
    '/admin/dashboard/content',
    '/admin/dashboard/pictures',
    '/admin/dashboard/members',
    '/admin/dashboard/applications',
    '/admin/dashboard/enquiries',
    '/admin/dashboard/page-views',
    '/admin/preview',
    '/admin/dashboard/history',
    '/staff',
    '/staff/access',
    '/staff/handovers',
    '/staff/support',
    '/staff/audit',
    '/staff/jobs',
    '/staff/events',
  ],
};

test('visitors are refused every protected page', async ({ request }) => {
  for (const { path } of protectedRoutes) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toBe('/sign-in');
  }
});

for (const role of roles) {
  test(`${role} opens only its own pages, and its menu matches`, async ({ page }) => {
    await signInAs(page.request, role);
    // A page inside a workspace is reached from it, not from staff home.
    const workspaces = protectedRoutes
      .filter((route) => route.path.startsWith('/staff/') && route.inMenu)
      .map((route) => route.path)
      .filter((path) => allowed[role].includes(path));
    for (const { path } of protectedRoutes) {
      const response = await page.request.get(path, { maxRedirects: 0 });
      const location = response.headers().location;
      if (!allowed[role].includes(path)) {
        expect([response.status(), location], `${role} ${path}`).toEqual([307, '/no-access']);
      } else if (path === '/payment/practice') {
        // Exists only for a payment that was started. See payments.spec.ts.
        expect(response.status(), `${role} ${path}`).toBe(404);
      } else if (path === '/staff' && workspaces.length === 1) {
        expect([response.status(), location]).toEqual([307, workspaces[0]]);
      } else {
        expect(response.status(), `${role} ${path}`).toBe(200);
      }
    }

    await page.goto('/go');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const menu = page.getByRole('navigation', { name: 'Your areas' });
    await expect(menu.locator('[aria-current="page"]:visible')).toHaveCount(1);
    for (const link of await menu.getByRole('link').all())
      expect(allowed[role]).toContain(await link.getAttribute('href'));
  });
}

// Also written out by hand from docs/role-matrix.md. A form without its details is an error only for those who may ask.
const downloads: [method: 'get' | 'post', path: string, allowed: Role[], answer: number][] = [
  ['post', '/api/member-list', ['membership_director'], 400],
  ['post', '/api/renewals', ['membership_director'], 400],
  ['post', '/api/imports', ['membership_director', 'finance_director'], 400],
  ['post', '/api/finance-reports', ['finance_director'], 400],
  ['post', '/api/education-reports', ['education_director'], 400],
  ['post', '/api/decision-register', ['secretary'], 400],
  ['get', '/api/attendance-template', ['education_director', 'education_team'], 200],
  // The approver of a design reads a sample too. None is named here, so there is none to show.
  [
    'get',
    '/api/certificate-sample',
    ['education_director', 'education_team', 'membership_director', 'president'],
    404,
  ],
];
test('every download answers only the right roles, and sends everyone else away', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const origin = process.env.APP_URL!;
  for (const role of [null, ...roles]) {
    const view = await browser.newContext();
    if (role) await signInAs(view.request, role);
    for (const [method, path, may, answer] of downloads) {
      const response = await view.request[method](path, {
        headers: { origin },
        ...(method === 'post' && { form: { reason: '' } }),
        maxRedirects: 0,
      });
      const expected =
        role && may.includes(role)
          ? [answer, undefined]
          : [303, `${origin}${role ? '/no-access' : '/sign-in'}`];
      expect([response.status(), response.headers().location], `${role} ${path}`).toEqual(expected);
    }
    await view.close();
  }
});

test('a member sees their own account and no invented figures', async ({ page }) => {
  await signInAs(page.request, 'member');
  await page.goto('/member');
  await expect(page.getByRole('main')).toContainText('not open here yet');
  await expect(page.getByRole('main')).not.toContainText(/\d/);
  await page.getByRole('link', { name: 'View your profile' }).click();
  await expect(page.getByText('Synthetic member', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Your profile' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('the Board page holds totals and no names', async ({ page }) => {
  await signInAs(page.request, 'board_member');
  await page.goto('/board');
  for (const name of [
    'Members now',
    'Growth',
    'Membership applications',
    'Dues and balances',
    'Money received',
    'Open finance exceptions',
    'Event participation',
    'Certificate completion',
    'Handovers of an office',
    'Decisions to carry out',
  ])
    await expect(page.getByRole('article').filter({ hasText: name }).first()).toBeVisible();
  // Every visible value is a number, an amount, a share with both of its numbers, or says that there is none or too few.
  const totals = page.locator('article > dl > div > dd');
  await expect(totals).toHaveCount(33);
  for (const total of await totals.allInnerTexts())
    expect(total).toMatch(
      /^(-?\d[\d,]*|None|No records yet|Too few to show|[\d.]+% \(\d+ of \d+\)|([A-Z]{3} [\d,]+\.\d\d\s*)+)$/,
    );
  // Nothing that points to one person: no name, address, reference or link.
  await expect(page.getByRole('main')).not.toContainText(/@|Synthetic|Example|APP-/);
  await expect(
    page
      .getByRole('main')
      .locator('a:not([href="/board"], [href="/board/minutes"], [href="/measures"])'),
  ).toHaveCount(0);
  // There is nothing to download, and asking for a file directly is refused.
  await expect(page.getByRole('button', { name: /Download/ })).toHaveCount(0);
  for (const path of [
    '/api/member-list',
    '/api/finance-reports',
    '/api/renewals',
    '/api/education-reports',
    '/api/decision-register',
  ]) {
    const response = await page.request.post(path, {
      headers: { origin: process.env.APP_URL! },
      form: { report: 'invoices', reason: 'Browser test' },
      maxRedirects: 0,
    });
    expect(response.status(), path).toBe(303);
    expect(response.headers().location, path).toMatch(/\/no-access$/);
  }
});

test('protected pages fit every screen size', async ({ page }) => {
  await signInAs(page.request, 'president');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '/board',
      '/measures',
      '/staff',
      '/staff/governance',
      '/staff/governance/decisions',
      '/staff/governance/approvals',
      '/staff/access',
      '/staff/notices',
      '/staff/resources',
      '/staff/handovers',
      '/staff/support',
      '/staff/membership/activation',
      '/staff/status',
      '/staff/audit',
      '/account/security',
      '/account/messages',
      '/account/privacy',
      '/account/confirm',
      '/join',
      '/activate',
      '/style-guide/queue',
      '/style-guide/files',
    ]) {
      await openPage(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test('the queue searches, filters, pages and opens a record by keyboard', async ({ page }) => {
  await page.goto('/style-guide/queue');
  await expect(page.getByText('23 results')).toBeVisible();
  await page.getByRole('link', { name: 'Next' }).press('Enter');
  await expect(page.getByText('Page 2 of 3')).toBeVisible();

  await page.getByLabel('Search').fill('ada');
  await page.getByLabel('Status').selectOption('New');
  await page.getByLabel('Search').press('Enter');
  await expect(page).toHaveURL(/\?q=ada&status=New$/);
  await expect(page.getByText('2 results')).toBeVisible();

  await page.getByRole('link', { name: 'SAMPLE-001' }).press('Enter');
  const heading = page.getByRole('heading', { name: 'Ada Example 1' });
  await expect(heading).toBeFocused();
  await page.getByRole('link', { name: 'Back to the list' }).press('Enter');
  await expect(heading).toBeHidden();
  await expect(page.getByLabel('Search')).toHaveValue('ada');

  await page.goto('/style-guide/queue?q=zzz');
  await expect(page.getByText('No matches')).toBeVisible();
  await page.goto('/style-guide/queue?item=SAMPLE-999');
  await expect(page.getByRole('heading', { name: 'Record not found' })).toBeVisible();
});
