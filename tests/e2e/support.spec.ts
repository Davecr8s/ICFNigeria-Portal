import { expect, test } from '@playwright/test';
import { signInAs } from './accounts';
import { emailsTo } from './mail';
import { openPage } from './open';
import { shot, shotAt } from './shot';

// Playbook step P30-B: the look of the sign-in page, the footer, Support and the two legal drafts.
const closed = 'http://localhost:3211';
const publicPages = [
  ['Support', '/support', 'How can we help you?'],
  ['Terms & Conditions', '/terms-and-conditions', 'Terms & Conditions'],
  ['Privacy', '/privacy', 'Privacy Policy'],
] as const;

test('the photograph fills its half of the sign-in page under a shade of 70 percent', async ({
  page,
}) => {
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [430, 932],
    [390, 844],
    [375, 667],
    [320, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await openPage(page, '/sign-in');
    const image = page.locator('main picture img');
    await expect
      .poll(() => image.evaluate((one: HTMLImageElement) => one.complete && one.naturalWidth))
      .toBeGreaterThan(0);
    const seen = await image.evaluate((one: HTMLImageElement) => {
      const box = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return [left, top, width, height].map(Math.round);
      };
      const shade = document.querySelector('[data-shade]')!;
      const panel = one.closest('main > div > div')!;
      const beside = panel.nextElementSibling!;
      const heading = panel.querySelector('h1')!;
      let opacity = 1;
      for (let at: Element | null = heading; at; at = at.parentElement)
        opacity *= Number(getComputedStyle(at).opacity);
      const form = panel.querySelector('input')!.getBoundingClientRect();
      return {
        panel: box(panel),
        photo: box(one),
        shade: box(shade),
        beside: box(beside),
        fit: getComputedStyle(one).objectFit,
        dark: getComputedStyle(shade).backgroundColor,
        grey: getComputedStyle(beside).backgroundColor,
        opacity,
        file: new URL(one.currentSrc).pathname,
        // Nothing of the photograph or the shade lies over the form.
        reached: document
          .elementFromPoint(form.left + 20, form.top + form.height / 2)
          ?.tagName.toLowerCase(),
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        page: document.documentElement.scrollHeight,
      };
    });
    const at = `${width} by ${height}`;
    expect(seen.photo, at).toEqual(seen.panel);
    expect(seen.shade, at).toEqual(seen.panel);
    expect(seen, at).toMatchObject({
      fit: 'cover',
      dark: 'rgba(0, 0, 0, 0.7)',
      grey: 'rgb(36, 39, 43)',
      opacity: 1,
      reached: 'input',
      wide: 0,
    });
    expect(seen.file, at).toBe(`/hero/networking-${width < 640 ? 1080 : 1800}.avif`);
    expect(seen.page, at).toBeGreaterThanOrEqual(height);
    const [left, top, across, down] = seen.panel as [number, number, number, number];
    if (width >= 1024) {
      expect([left, across], at).toEqual([0, width / 2]);
      expect(seen.beside, at).toEqual([width / 2, top, width / 2, down]);
    } else {
      expect([left, across], at).toEqual([0, width]);
      expect(seen.beside.slice(0, 3), at).toEqual([0, top + down, width]);
    }
    const join = page.getByRole('region', { name: 'New to ICF Nigeria?' });
    for (const name of ['Apply for Membership', 'Activate your account.'])
      await expect(join.getByRole('link', { name }), at).toBeVisible();
    await expect(join, at).toHaveCSS('background-color', 'rgb(31, 40, 115)');
  }
  await shotAt(page, 'p30b-sign-in');
});

test('the password can be looked at, and the keyboard is easy to see on the photograph', async ({
  page,
}) => {
  await page.goto('/sign-in');
  const password = page.getByLabel('Password');
  await password.fill('an invented password');
  const show = page.getByRole('button', { name: 'Show password' });
  await expect(password).toHaveAttribute('type', 'password');
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await password.press('Tab');
  await expect(show).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(password).toHaveAttribute('type', 'text');
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  await expect(password).toHaveValue('an invented password');
  await page.keyboard.press('Enter');
  await expect(password).toHaveAttribute('type', 'password');
  await page.keyboard.press('Shift+Tab');
  await expect(password).toBeFocused();
  await expect(password).toHaveCSS('outline-color', 'rgb(0, 172, 199)');
});

test('the footer leads to three pages that need no sign-in, from every part of the portal', async ({
  page,
}) => {
  const footer = page.getByRole('contentinfo');
  const visit = async (from: string) => {
    for (const [label, path, heading] of publicPages) {
      await page.goto(from);
      await footer.getByRole('link', { name: label, exact: true }).click();
      await expect(page, `${label} from ${from}`).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await page.getByRole('link', { name: 'Back to Sign In' }).first().click();
      await expect(page).not.toHaveURL(new RegExp(`${path}$`));
    }
  };
  for (const from of ['/', '/sign-in', '/missing-page']) await visit(from);
  await page.goto('/sign-in');
  await expect(footer).toContainText(`© ${new Date().getFullYear()} ICF Nigeria`);
  await signInAs(page.request, 'member');
  await visit('/member');
});

test('the terms and the privacy policy say that they are drafts, and are easy to move through', async ({
  page,
}) => {
  for (const [, path] of publicPages.slice(1)) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await expect(page.getByText('Draft for review. Not approved, and not in force')).toBeVisible();
    await expect(page.getByText('Last updated')).toHaveCount(0);
    const list = page.getByRole('navigation', { name: 'On this page' });
    const links = list.getByRole('link').locator('visible=true');
    const headings = page.getByRole('main').getByRole('heading', { level: 2 });
    expect(await links.allInnerTexts()).toEqual(await headings.allInnerTexts());
    await links.nth(9).click();
    await expect(headings.nth(9)).toBeInViewport();
    // The list stays beside the text.
    await expect(links.nth(9)).toBeInViewport();
    await page.getByRole('link', { name: 'Back to top', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(links).toHaveCount(0);
    await list.locator('summary').click();
    await links.nth(4).click();
    await expect(headings.nth(4)).toBeInViewport();
    await expect(links).toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    // From the top, as a visitor first sees it.
    await page.goto(path);
    await shotAt(page, `p30b${path.replace('/', '-')}`);
  }
});

test('Support answers questions by keyboard, and sends a question once', async ({ page }) => {
  await page.goto('/support');
  await shotAt(page, 'p30b-support');
  const question = page.locator('summary', { hasText: 'Is an invoice a receipt?' });
  await expect(page.getByText('An invoice says what is due.')).toBeHidden();
  await question.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('An invoice says what is due.')).toBeVisible();

  const subject = `Invented question ${Date.now()}`;
  await page.getByLabel('Full name').fill('Ada Example');
  // The browser accepts this address, and the server does not.
  await page.getByLabel('Email address').fill('ada@example');
  await page.getByLabel('Support category').selectOption({ label: 'Payments and receipts' });
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Message').fill('First line\nSecond line');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await expect(page.getByRole('group', { name: 'Check the following' })).toBeFocused();
  await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Subject')).toHaveValue(subject);
  await expect(page.getByText('on its way to support')).toHaveCount(0);

  await page.getByLabel('Email address').fill('ada@example.test');
  await page.getByRole('button', { name: 'Submit request' }).dblclick();
  await expect(page.getByText('Your question is on its way to support')).toBeVisible();
  const reference = await page.getByText(/^SR-/).innerText();
  await shot(page, 'p30b-support-sent');
  const mine = async () =>
    (await emailsTo('support@example.test')).filter(({ text }) => text.includes(subject));
  await expect.poll(async () => (await mine()).length, { timeout: 20_000 }).toBe(1);
  expect((await mine())[0]!.text).toContain(reference);
  // The address was typed by a stranger, so nothing is sent to it.
  expect((await emailsTo('ada@example.test')).filter(({ text }) => text.includes(subject))).toEqual(
    [],
  );
});

test('without a mailbox Support has answers and no form', async ({ page }) => {
  await page.goto(`${closed}/support`);
  await expect(page.getByText('This form is not open yet')).toBeVisible();
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  const answer = await page.request.post(`${closed}/api/support`, {
    data: {
      name: 'Ada Example',
      email: 'a@example.test',
      category: 'other',
      subject: 'x',
      message: 'x',
    },
    headers: { origin: closed },
  });
  expect(answer.status()).toBe(403);
});
