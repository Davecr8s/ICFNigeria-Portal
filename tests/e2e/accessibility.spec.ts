import { expect, test, type Browser, type Page } from '@playwright/test';
import { letters, signInAs } from './accounts';
import { openPage } from './open';

// Playbook step P35. What a scan cannot see: where the keyboard is after an answer, and what is said aloud.
// These run in Chromium and in WebKit, the engine of Safari. A person with a screen reader has not tried them yet.

/** The words of an element, and what a screen reader is told about it. */
const isPresent = (page: Page, role: 'alert' | 'status') =>
  page
    .getByRole('main')
    .locator(`form [role=${role}], [role=${role}]:has(+ form)`)
    .evaluateAll((all) => all.map((one) => getComputedStyle(one).display !== 'none'));

test('places for messages exist before there is a message', async ({ page }) => {
  // A screen reader follows a place it knows. One that appears together with its words can stay silent.
  for (const [path, role] of [
    ['/sign-in', 'alert'],
    ['/join', 'alert'],
    ['/join', 'status'],
    ['/activate', 'alert'],
    ['/activate', 'status'],
    ['/forgot-password', 'status'],
  ] as const) {
    await page.goto(path);
    const places = await isPresent(page, role);
    expect(places.length, `${path} ${role}`).toBeGreaterThan(0);
    expect(places, `${path} ${role}`).not.toContain(false);
  }
});

test('a refused form goes to the field, says why, and keeps the button within reach', async ({
  page,
}) => {
  await signInAs(page.request, 'member');
  await page.goto('/account/security');
  await page.getByLabel('Current password').fill('not-the-real-password');
  await page.getByLabel('New password', { exact: true }).fill('a completely new password');
  await page.getByLabel('New password again').fill('a different new password');
  // Sent from another field, so that the keyboard has to move.
  await page.getByLabel('Current password').press('Enter');
  const again = page.getByLabel('New password again');
  await expect(again).toBeFocused();
  await expect(again).toHaveAttribute('aria-invalid', 'true');
  await expect(again).toHaveAccessibleDescription(/The two new passwords are not the same/);
  // Nothing that was typed is lost, and the mark goes once it is right.
  await expect(again).toHaveValue('a different new password');
  await again.fill('a completely new password');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Those details are not right')).toBeVisible();
  await expect(again).not.toHaveAttribute('aria-invalid');
});

test('a button that is busy keeps the keyboard and sends once', async ({ page }) => {
  await signInAs(page.request, 'member');
  await page.goto('/account/security');
  let sent = 0;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/account/security', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    sent += 1;
    await held;
    await route.continue();
  });
  await page.getByLabel('Current password').fill('not-the-real-password');
  await page.getByLabel('New password', { exact: true }).fill('a completely new password');
  await page.getByLabel('New password again').fill('a completely new password');
  await page.getByRole('button', { name: 'Change password' }).focus();
  await page.keyboard.press('Enter');
  const busy = page.getByRole('button', { name: 'Please wait…' });
  await expect(busy).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await page.getByLabel('Current password').press('Enter');
  release();
  await expect(page.getByText('Those details are not right')).toBeVisible();
  expect(sent).toBe(1);
});

test('a lost connection never claims that nothing was saved, and loses no words', async ({
  page,
}) => {
  await signInAs(page.request, 'member');
  await page.goto('/account/security');
  await page.route('**/account/security', (route) =>
    route.request().method() === 'POST' ? route.abort('connectionreset') : route.continue(),
  );
  await page.getByLabel('New email').fill('new-address@example.test');
  await page.getByRole('button', { name: 'Send the link' }).click();
  await expect(page.getByText('We could not tell whether this was saved.')).toBeVisible();
  await expect(page.getByLabel('New email')).toHaveValue('new-address@example.test');
});

/** WebKit on Windows took 5.8 seconds once, beside heavy tests. The redraw was waiting for the processor. */
const redraw = { timeout: 15_000 };

/** Somebody adds an invented guide, and an officer has its decision filled in and ready to send. */
async function readyDecision(page: Page, browser: Browser) {
  const title = `Invented guide ${letters()}`;
  await signInAs(page.request, 'membership_support');
  await page.goto('/staff/resources');
  const form = page.locator('form').filter({ has: page.getByLabel('Title') });
  await form.getByLabel('Title').fill(title);
  await form.getByLabel('What it is for').fill('Invented words about the first weeks');
  await form.getByLabel('Web address').fill('https://example.test/guide');
  await form.getByLabel('Why members need it').fill('New members ask for it');
  await form.getByRole('button', { name: 'Send for approval' }).click();
  await expect(page.getByText(title).first()).toBeVisible(redraw);

  const director = await (await browser.newContext()).newPage();
  await signInAs(director.request, 'membership_director');
  await director.goto('/staff/resources');
  const item = director.getByRole('listitem').filter({ hasText: title });
  await item.getByLabel('Decision').selectOption('returned');
  await item.getByLabel('Reason').first().fill('Not needed at present');
  return {
    director,
    item,
    send: item.getByRole('button', { name: `Record decision on ${title}` }),
  };
}

test('after a decision the page says what happened, and the keyboard goes there', async ({
  page,
  browser,
}) => {
  const { director, item, send } = await readyDecision(page, browser);
  await send.press('Enter');
  // The form has left the page, and its own message with it.
  await expect(item.getByLabel('Decision')).toHaveCount(0, redraw);
  const said = director.getByRole('main').getByRole('status').filter({ hasText: /\w/ });
  await expect(said).toBeVisible();
  await expect(said).toBeFocused();
  // It belongs to this page only.
  await director.goto('/staff');
  await expect(said).toHaveCount(0);
});

test('an answer that arrives before the page is redrawn is told in words', async ({
  page,
  browser,
}) => {
  test.slow();
  const { director, item, send } = await readyDecision(page, browser);
  // The server sends the outcome first and the new page after it. Here the end is kept back.
  await director.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...call) => {
      const response = await original(...call);
      if (call[1]?.method !== 'POST') return response;
      const { status, headers, url } = response;
      const bytes = new Uint8Array(await response.arrayBuffer());
      const body = new ReadableStream({
        start(stream) {
          stream.enqueue(bytes.slice(0, -1_500));
          window.addEventListener('test:rest', () => {
            stream.enqueue(bytes.slice(-1_500));
            stream.close();
          });
        },
      });
      return Object.defineProperty(new Response(body, { status, headers }), 'url', { value: url });
    };
  });
  await send.press('Enter');
  const late = item.getByRole('status').filter({ hasText: 'This page does not show it yet.' });
  await expect(late).toContainText('Your decision has been recorded.', { timeout: 10_000 });
  await expect(late.getByRole('link', { name: 'Reload the page' })).toBeVisible();
  // It goes when the page catches up. WebKit needs seconds for that beside other tests.
  await director.evaluate(() => window.dispatchEvent(new Event('test:rest')));
  await expect(item.getByLabel('Decision')).toHaveCount(0, { timeout: 15_000 });
  await expect(late).toHaveCount(0);
  // However late that was, the top of the page then says what happened, and the keyboard is there.
  const said = director.getByRole('main').getByRole('status').filter({ hasText: /\w/ });
  await expect(said).toContainText('Your decision has been recorded.');
  await expect(said).toBeFocused();
});

test('a slow page says that it is loading, and later offers to try again', async ({ page }) => {
  await signInAs(page.request, 'member');
  await page.goto('/member');
  // Until the scripts have run, a link opens the browser's own way.
  await page.waitForLoadState('networkidle');
  await page.clock.install();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/member/profile**', async (route) => {
    await held;
    await route.continue().catch(() => undefined);
  });
  const menu = page.getByRole('navigation', { name: 'Your areas' });
  const summary = menu.locator('summary');
  if (await summary.isVisible()) await summary.click();
  await menu.getByRole('link', { name: 'Your profile' }).locator('visible=true').click();
  await page.clock.runFor(1_000);
  await expect(page.getByText('Loading…')).toBeVisible();
  await page.clock.runFor(12_000);
  await expect(page.getByRole('link', { name: 'Try again' })).toHaveAttribute(
    'href',
    /\/member\/profile$/,
  );
  release();
  await expect(page).toHaveURL(/\/member\/profile$/);
  await expect(page.getByText('This is taking long')).toHaveCount(0);
});

test('high contrast colours leave every button an edge', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can imitate the high contrast of Windows');
  await signInAs(page.request, 'finance_director');
  await page.emulateMedia({ forcedColors: 'active' });
  for (const path of ['/', '/account/security', '/staff/finance', '/staff/finance/evidence']) {
    await page.goto(path);
    const bare = await page
      .locator('button:visible')
      .evaluateAll((all) =>
        all
          .filter((one) => parseFloat(getComputedStyle(one).borderTopWidth) < 1)
          .map((one) => one.getAttribute('aria-label') ?? one.textContent),
      );
    expect(bare, path).toEqual([]);
  }
});

// The style guide always has filled tables, whatever other tests left behind.
for (const [path, role] of [
  ['/board', 'president'],
  ['/style-guide', undefined],
] as const)
  test(`text at double size, and long names with accents, still fit on ${path}`, async ({
    page,
  }) => {
    // WebKit on Windows needs seconds to draw the very long style guide. More time, the same checks.
    test.slow();
    if (role) await signInAs(page.request, role);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openPage(page, path);
    const double = await page.evaluate(() => {
      const root = document.documentElement;
      root.style.setProperty('font-size', '200%');
      const over = root.scrollWidth - root.clientWidth;
      root.style.removeProperty('font-size');
      return over;
    });
    expect(double, 'at double size').toBe(0);
    const names = await page.locator('main :is(td, th, dd):visible').evaluateAll((all) => {
      const plain = all.filter((one) => !one.children.length);
      for (const one of plain)
        one.textContent = 'Olúwafúnmiláyọ̀ Chukwuemeka-Ọláńrewájú Adébáyọ̀-Ogunbanjo';
      return plain.length;
    });
    expect(names).toBeGreaterThan(3);
    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `at ${width}`).toBe(0);
    }
  });

test('one long line never makes the boxes around it wider than the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/sign-in');
  // A waiting refund or access request once pushed its whole page sideways in this way.
  const [outer, column] = await page.locator('main').evaluate((main) => {
    const box = document.createElement('div');
    box.className = 'grid';
    const line = document.createElement('p');
    line.className = 'whitespace-nowrap';
    line.textContent = 'Invented words '.repeat(20);
    const inner = document.createElement('div');
    inner.className = 'grid';
    inner.append(line);
    box.append(inner);
    main.append(box);
    return [main.clientWidth, inner.getBoundingClientRect().width];
  });
  expect(column).toBeLessThanOrEqual(outer!);
});

test('only the logo and approved photographs may be kept by the browser', async ({ page }) => {
  await signInAs(page.request, 'member');
  for (const path of ['/brand/icf-nigeria-318.webp', '/hero/networking-390.avif']) {
    const kept = (await page.request.get(path)).headers()['cache-control'];
    expect(kept, path).toContain('public, max-age=86400');
  }
  for (const path of ['/', '/events', '/member', '/member/profile', '/member/directory'])
    expect((await page.request.get(path)).headers()['cache-control'], path).toMatch(/no-store/);
});
