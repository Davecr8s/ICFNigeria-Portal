import { randomBytes } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { signInAs } from './accounts';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A2: the page editor. Each test changes another page, because they run at the same time.
const editor = (page: string) => `/admin/dashboard/pages?page=${page}`;
const box = (page: Page | Locator, name: string) =>
  page.getByRole('textbox', { name, exact: true });
const part = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const status = (page: Page) => page.getByRole('main').getByRole('status').last();

let problems: string[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  await signInAs(page.request, 'it_admin');
});

async function open(page: Page, name: string) {
  await openPage(page, editor(name));
  await expect(page.getByRole('heading', { name: 'Earlier versions' })).toBeVisible();
  await page.waitForLoadState('networkidle');
}
async function paste(page: Page, target: string, html: string) {
  await box(page, target).evaluate((element, value) => {
    const data = new DataTransfer();
    data.setData('text/html', value);
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, html);
}

test('words go from a draft to the public page and back again', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const visitor = await (await browser.newContext()).newPage();
  const seen = async () => {
    await visitor.goto('/membership-directory');
    return part(visitor, 'Not a member yet?').or(part(visitor, 'Become one of us'));
  };
  const before = await (await seen()).innerHTML();

  await openPage(page, '/admin/dashboard/pages');
  const row = page.getByRole('listitem').filter({ hasText: 'Membership Directory' });
  await expect(row.getByText('Published', { exact: true })).toBeVisible();
  await shotAt(page, 'a2-pages');
  await row.getByRole('link', { name: 'Membership Directory' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Membership Directory');
  await page.waitForLoadState('networkidle');

  // The text of today stands in the editor.
  const area = part(page, 'Not a member yet');
  await expect(box(area, 'Heading')).toHaveValue('Not a member yet?');
  const text = area.getByRole('textbox', { name: 'Text' });
  await expect(text).toHaveText('Apply online, and follow your application in the portal.');

  await box(area, 'Heading').fill('Become one of us');
  await text.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Steps with quokka:');
  await page.keyboard.press('Enter');
  await area.getByRole('button', { name: 'List with dots' }).click();
  await page.keyboard.type('Apply');
  await page.keyboard.press('Enter');
  await area.getByRole('button', { name: 'Bold', exact: true }).click();
  await page.keyboard.type('Pay');
  await expect(area.getByRole('button', { name: 'Bold', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(status(page)).toHaveText('Not saved yet');
  await shotAt(page, 'a2-editor');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(status(page)).toContainText('Draft saved at');
  // Visitors and search know nothing of it.
  expect(await (await seen()).innerHTML()).toBe(before);
  const search = async () =>
    (await (await visitor.request.get('/search/results?q=quokka')).json()).total as number;
  expect(await search()).toBe(0);

  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page).toHaveURL(/\/admin\/preview\?page=directory$/);
  await expect(page.getByText('This is your draft.')).toBeVisible();
  const shown = part(page, 'Become one of us');
  await expect(shown.getByRole('listitem')).toHaveText(['Apply', 'Pay']);
  await expect(shown.locator('strong')).toHaveText('Pay');
  await shotAt(page, 'a2-preview');
  const [phone] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('button', { name: 'Show at phone width' }).click(),
  ]);
  await expect(part(phone, 'Become one of us')).toBeVisible();
  await phone.close();
  expect((await visitor.request.get('/admin/preview?page=directory')).url()).toMatch(/sign-in$/);

  await page.getByRole('link', { name: 'Back to the editor' }).click();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByLabel('What did you change?').fill('Two clear steps');
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  await expect((await seen()).getByRole('listitem')).toHaveText(['Apply', 'Pay']);
  expect(await search()).toBe(1);
  await expect(page.getByText('Two clear steps')).toBeVisible();

  // Back to the first words.
  const first = page.getByRole('listitem').filter({ hasText: 'Before the first change' });
  await first.getByRole('button', { name: 'Restore' }).click();
  await page.getByRole('button', { name: 'Put it back as a draft' }).click();
  await expect(page.getByText('The earlier words are back as a draft.')).toBeVisible();
  await expect(await seen()).toContainText('quokka');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Published. Visitors read these words now.')).toBeVisible();
  expect(await (await seen()).innerHTML()).toBe(before);

  await openPage(page, '/admin/dashboard/history');
  const table = page.getByRole('table');
  await expect(table).toContainText('Website: page published');
  await expect(table).toContainText('Website: page restored');
  await expect(table).toContainText('Two clear steps');
  expect(problems).toEqual([]);
});

test('a second window never overwrites the first, and its words stay on the screen', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await open(page, 'leadership');
  await open(other, 'leadership');
  const field = 'Words above the button';
  await page.getByLabel(field).fill('First window');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(status(page)).toContainText('Draft saved at');
  await other.getByLabel(field).fill('Second window');
  await other.getByRole('button', { name: 'Save draft' }).click();
  await expect(other.getByText('This page was changed in another window')).toBeVisible();
  await expect(other.getByLabel(field)).toHaveValue('Second window');
  // The first one saves again without trouble, and throws the draft away.
  await page.getByLabel(field).fill('First window again');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(status(page)).toContainText('Draft saved at');
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await page.getByRole('button', { name: 'Discard it' }).click();
  await expect(page.getByText('The draft is gone.')).toBeVisible();
  await expect(page.getByLabel(field)).toHaveValue('Would you like to reach the chapter?');
});

test('text from Word keeps its headings and lists, and no code comes with it', async ({ page }) => {
  await open(page, 'faqs');
  const text = box(page, 'Text');
  await text.click();
  await page.keyboard.press('ControlOrMeta+a');
  const item = (words: string) =>
    `<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'>·<span>&nbsp;&nbsp;</span></span><![endif]>${words}</p>`;
  await paste(
    page,
    'Text',
    `<html xmlns:o="urn:x"><head><style>p{color:red}</style></head><body><h1 style="color:red">A title</h1><p class=MsoNormal style="margin:0"><b><span style="font-size:20pt">Strong</span></b> <a href="javascript:window.hit=1">bad</a> <a href="https://example.test/">good</a><img src=x onerror="window.hit=1"><script>window.hit=1</script><iframe src="https://example.test/"></iframe></p>${item('one')}${item('two')}</body></html>`,
  );
  await expect(text.getByRole('heading', { level: 3 })).toHaveText('A title');
  await expect(text.locator('strong')).toHaveText('Strong');
  await expect(text.getByRole('listitem')).toHaveText(['one', 'two']);
  await expect(text.locator('a')).toHaveText('good');
  await expect(text.locator('img, script, iframe, [style], [onerror]')).toHaveCount(0);
  expect(await page.evaluate(() => 'hit' in window)).toBe(false);
  // The security policy had nothing to stop.
  expect(problems).toEqual([]);

  // Links: refused with a reason, completed where only the beginning is missing.
  await text.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  const address = page.getByLabel('Where the link leads');
  await expect(address).toBeFocused();
  await address.fill('javascript:alert(1)');
  await page.keyboard.press('Enter');
  await expect(page.getByText('This address cannot be used.')).toBeVisible();
  await address.fill('/no-such-page');
  await page.getByRole('button', { name: 'Set link' }).click();
  await expect(text.getByRole('link', { name: '/no-such-page' })).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByText('leads to a page that this website does not have')).toBeVisible();
  await expect(text).toBeFocused();
  await expect(page.getByText('A link in here leads to a page that does not exist.')).toBeVisible();
  await expect(status(page)).toHaveText('Not saved yet');

  // With a page that exists, every kind of formatting arrives in the preview.
  await page.keyboard.press('ControlOrMeta+End');
  for (let left = '/no-such-page'.length; left > 0; left--) await page.keyboard.press('Backspace');
  const quote = page.getByRole('button', { name: 'Quote', exact: true });
  await expect(quote).toHaveAttribute('aria-disabled', 'true');
  // Enter on an empty point ends the list.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Said by somebody');
  await quote.click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(status(page)).toContainText('Draft saved at');
  await page.getByRole('button', { name: 'Preview' }).click();
  const shown = part(page, 'Is your question not here?');
  await expect(shown.getByRole('heading', { level: 3 })).toHaveText('A title');
  await expect(shown.locator('strong')).toHaveText('Strong');
  await expect(shown.getByRole('link', { name: 'good' })).toHaveAttribute(
    'href',
    'https://example.test/',
  );
  await expect(shown.getByRole('listitem')).toHaveText(['one', 'two']);
  await expect(shown.locator('blockquote')).toHaveText('Said by somebody');
});

test('the buttons work by keyboard alone, and unsaved words are not lost by accident', async ({
  page,
}) => {
  await open(page, 'contact');
  await box(page, 'Heading').focus();
  await page.keyboard.press('Tab');
  const tool = (name: string) => page.getByRole('button', { name, exact: true });
  // One stop for the whole row; arrows move inside it.
  await expect(tool('Heading')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(tool('Bold')).toBeFocused();
  await page.keyboard.press('End');
  await expect(tool('Redo')).toBeFocused();
  await expect(tool('Redo')).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Tab');
  const text = box(page, 'Text');
  await expect(text).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+b');
  await expect(text.locator('strong')).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(text.locator('strong')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(' More.');

  // A tab of the dashboard: stay, then leave.
  const questions: string[] = [];
  let answer = false;
  page.on('dialog', (dialog) => {
    questions.push(dialog.type());
    return answer ? dialog.accept() : dialog.dismiss();
  });
  const all = page.getByRole('link', { name: 'All pages' });
  await all.click();
  await expect(text).toContainText('More.');
  await expect(page).toHaveURL(/page=contact$/);
  expect(questions).toEqual(['confirm']);
  // Closing or reloading the window: the browser asks.
  await page.reload({ timeout: 3000 }).catch(() => undefined);
  await expect.poll(() => questions).toEqual(['confirm', 'beforeunload']);
  await expect(text).toContainText('More.');
  answer = true;
  await all.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pages');
});

test('an empty place is named before anything is published', async ({ page }) => {
  await open(page, 'shop');
  const text = page.getByLabel('Text', { exact: true });
  await text.fill('  ');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByRole('button', { name: 'Publish now' }).click();
  await expect(page.getByText('Some places are still empty.')).toBeVisible();
  await expect(text).toBeFocused();
  await expect(text).toHaveAccessibleDescription(/Fill this in/);
});

test('every editor and preview fits every screen without a complaint of the browser', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const names = [
    ['home', 'Homepage'],
    ['about', 'About ICF Nigeria'],
    ['coachingWeek', 'International Coaching Week'],
    ['contact', 'Contact Us'],
  ] as const;
  for (const [name, title] of names)
    for (const path of [editor(name), `/admin/preview?page=${name}&version=0`]) {
      await openPage(page, path);
      if (path.includes('dashboard'))
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
      await page.waitForLoadState('networkidle');
      for (const width of [1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const over = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(over, `${path} at ${width}`).toBeLessThanOrEqual(0);
      }
      if (name === 'about' && path.includes('dashboard')) await shotAt(page, 'a2-about');
    }
  expect(problems).toEqual([]);
});

test('nobody else edits, previews or publishes', async ({ page }) => {
  await signInAs(page.request, 'president');
  for (const path of ['/admin/dashboard/pages', editor('about'), '/admin/preview?page=about']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/no-access$/);
  }
});
