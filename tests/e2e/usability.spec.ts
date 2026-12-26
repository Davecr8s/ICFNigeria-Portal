import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { accessTo, protectedRoutes } from '../../src/app/routes';
import { grants, type Permission } from '../../src/platform/permissions/policy';
import type { Role } from '../../src/platform/permissions/roles';
import { letters, signInAs } from './accounts';
import { openPage } from './open';

// Playbook step P35, as far as one computer can show it. Screen readers and real phones are not covered here.
const open = (role: Role) =>
  protectedRoutes
    .filter((route) => accessTo(route.path).some((one: Permission) => grants[role].includes(one)))
    .map((route) => route.path);
const roles = <Role[]>[
  'applicant',
  'member',
  'membership_director',
  'finance_director',
  'education_director',
  'president',
];

/** What sticks out sideways, or is cut off, at the present size. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });
/** What a box hides at its edge, or can only show by scrolling sideways. */
const cutOff = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main *')]
      .filter(
        (one) =>
          getComputedStyle(one).overflowX !== 'visible' &&
          one.clientWidth > 2 &&
          one.scrollWidth > one.clientWidth + 1 &&
          one.checkVisibility() &&
          !['INPUT', 'SELECT', 'TEXTAREA', 'PRE'].includes(one.tagName),
      )
      .map((one) => `${one.tagName} ${one.textContent?.slice(0, 60)}`),
  );
/** WCAG 2.2, 1.4.12: the reader's own spacing between lines, letters and words. */
const spaced = (page: Page, on: boolean) =>
  page.evaluate((wanted) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important }',
    );
    document.adoptedStyleSheets = wanted ? [sheet] : [];
  }, on);
/** WCAG 2.2, 2.5.8: at least 24 by 24 pixels, except links inside a sentence. */
const tooSmall = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, input, select, textarea, summary')]
      .filter((one) => (one as HTMLElement).checkVisibility({ visibilityProperty: true }))
      .map((one) => {
        // A label around a small box can be pressed too.
        const spot = one.closest('label') ?? one;
        const { width, height } = spot.getBoundingClientRect();
        return {
          what: `${one.tagName} ${one.getAttribute('name') ?? one.textContent}`,
          width,
          height,
        };
      })
      .filter(({ width, height }) => width > 1 && (width < 24 || height < 24))
      .map(({ what }) => what),
  );

for (const role of roles) {
  test(`every page of ${role} fits five sizes, and has a title of its own`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    await signInAs(page.request, role);
    const titles = new Map<string, string>();
    for (const path of open(role)) {
      // 1280 pixels at 400% zoom leave 320, and at 200% they leave 640.
      await page.setViewportSize({ width: 320, height: 640 });
      await openPage(page, path);
      await expect(page.getByRole('heading', { level: 1 }), path).toHaveCount(1);
      // A screen reader jumps to the main region, so there is one, also on a page that was not found.
      await expect(page.locator('main'), path).toHaveCount(1);
      for (const width of [320, 390, 640, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect.soft(await tooWide(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
        expect.soft(await cutOff(page), `${path} at ${width}`).toEqual([]);
      }
      await page.setViewportSize({ width: 320, height: 640 });
      await spaced(page, true);
      expect.soft(await tooWide(page), `${path} with wide spacing`).toBeLessThanOrEqual(0);
      await spaced(page, false);
      expect.soft(await tooSmall(page), `${path}: too small to press`).toEqual([]);
      // Someone with one workspace is sent straight to it.
      if (new URL(page.url()).pathname !== path) continue;
      const title = await page.title();
      expect.soft(title, path).toBeTruthy();
      // Several browser tabs must be told apart by their names.
      expect.soft(titles.get(title), `${path}: same title`).toBeUndefined();
      titles.set(title, path);
    }
    expect(problems).toEqual([]);
  });

  test(`the pages of ${role} work by keyboard, with a visible focus`, async ({ page }) => {
    test.setTimeout(240_000);
    await signInAs(page.request, role);
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const path of open(role)) {
      await openPage(page, path);
      const all = await page.evaluate(
        () =>
          [
            ...document.querySelectorAll<HTMLElement>(
              'a[href], button, input, select, textarea, summary',
            ),
          ].filter(
            (one) =>
              one.checkVisibility({ visibilityProperty: true }) &&
              one.tabIndex >= 0 &&
              !(one as HTMLButtonElement).disabled &&
              (one as HTMLInputElement).type !== 'hidden' &&
              // The arrow keys move inside a group of choices, so it is one stop.
              ((one as HTMLInputElement).type !== 'radio' || (one as HTMLInputElement).checked),
          ).length,
      );
      const reached = new Set<string>();
      let last = '';
      for (let step = 0; step < all * 6; step += 1) {
        await page.keyboard.press('Tab');
        const spot = await page.evaluate(() => {
          const one = document.activeElement as HTMLElement;
          if (!one || one === document.body) return null;
          one.dataset.reached ??= String(document.querySelectorAll('[data-reached]').length);
          const box = one.getBoundingClientRect();
          const style = getComputedStyle(one);
          const x = Math.min(Math.max(box.left + box.width / 2, 0), innerWidth - 1);
          const y = Math.min(Math.max(box.top + box.height / 2, 0), innerHeight - 1);
          const top = document.elementFromPoint(x, y);
          return {
            key: one.dataset.reached,
            what: `${one.tagName} ${one.getAttribute('name') ?? one.textContent}`.slice(0, 60),
            shown: style.outlineStyle !== 'none' || style.boxShadow !== 'none',
            inView: box.bottom > 0 && box.top < innerHeight,
            covered: !(
              one.contains(top) ||
              top?.contains(one) ||
              top?.closest('label')?.contains(one)
            ),
          };
        });
        if (!spot) break;
        // A date has a stop for each of its parts.
        if (spot.key === last) continue;
        last = spot.key;
        if (reached.has(spot.key)) break;
        reached.add(spot.key);
        expect
          .soft(
            { shown: spot.shown, inView: spot.inView, covered: spot.covered },
            `${path}: ${spot.what}`,
          )
          .toEqual({ shown: true, inView: true, covered: false });
      }
      expect.soft(reached.size, `${path}: everything can be reached`).toBeGreaterThanOrEqual(all);
    }
  });
}

test('a member can use the portal on a slow connection', async ({ page }) => {
  test.setTimeout(180_000);
  const person = await signInAs(page.request, 'member', `Slow ${letters()} Example`);
  await page.context().clearCookies();
  const wire = await page.context().newCDPSession(page);
  await wire.send('Network.enable');
  // 400 kbit/s each way with 400 ms of delay, which browsers call "Slow 3G".
  await wire.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: 50_000,
    uploadThroughput: 50_000,
  });
  // A phone is slower than this computer.
  await wire.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  wire.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.9.${letters().charCodeAt(0)}.7` });

  const measured: { page: string; headingMs: number; usableMs: number; kilobytes: number }[] = [];
  const visit = async (name: string, go: () => Promise<unknown>, ready: () => Promise<unknown>) => {
    bytes = 0;
    const start = Date.now();
    const going = go();
    await ready();
    const headingMs = Date.now() - start;
    await going;
    await page.waitForLoadState('networkidle');
    measured.push({
      page: name,
      headingMs,
      usableMs: Date.now() - start,
      kilobytes: Math.round(bytes / 1024),
    });
  };
  const heading = (name?: string | RegExp) =>
    page.getByRole('heading', { level: 1, name }).waitFor({ timeout: 60_000 });
  await visit(
    'Home, first visit',
    () => page.goto('/', { waitUntil: 'commit' }),
    () => heading(),
  );
  await visit(
    'Sign in',
    () => page.goto('/sign-in', { waitUntil: 'commit' }),
    () => heading(),
  );
  await page.getByLabel('Email').fill(person.email);
  await page.getByLabel('Password').fill(process.env.SEED_PASSWORD!);
  const button = page.getByRole('button', { name: 'Sign in' });
  await visit(
    'After signing in: your membership',
    async () => {
      await button.click();
      await page.waitForURL('**/member', { timeout: 60_000, waitUntil: 'commit' });
    },
    async () => {
      // The person must see at once that something happens.
      await expect(page.getByRole('button', { name: 'Please wait…' })).toBeVisible({
        timeout: 2_000,
      });
      // It must not look ready again while the next page is on its way.
      const again = button.waitFor({ timeout: 60_000 }).then(
        () => 'ready again',
        () => 'gone',
      );
      expect(
        await Promise.race([
          again,
          page.waitForURL('**/member', { timeout: 60_000, waitUntil: 'commit' }),
        ]),
      ).toBeUndefined();
      await page.waitForURL('**/member', { timeout: 60_000, waitUntil: 'commit' });
      await heading();
    },
  );
  for (const [name, path] of [
    ['Your profile', '/member/profile'],
    ['Renew', '/member/renewal'],
    ['Your invoices', '/member/billing'],
  ] as const)
    await visit(
      name,
      () => page.goto(path, { waitUntil: 'commit' }),
      () => heading(),
    );

  if (process.env.MEASURE_TO)
    writeFileSync(process.env.MEASURE_TO, `${JSON.stringify(measured, null, 2)}\n`);
  console.log(measured);
  // Our own limits, set to notice a page that grows. ICF Nigeria has not agreed any.
  for (const one of measured) {
    expect(one.kilobytes, one.page).toBeLessThan(700);
    expect(one.headingMs, one.page).toBeLessThan(15_000);
  }
});
