import { randomBytes } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { and, eq } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { auditEvent, contactEnquiry } from '../../src/platform/database/schema';
import { letters, signInAs } from './accounts';
import { emailsTo } from './mail';
import { openPage } from './open';
import { shotAt } from './shot';

// Dashboard step A5.1: the super admin reads enquiries and marks them, which erases them. All is invented.
const enquiries = '/admin/dashboard/enquiries';
const db = getDatabase();
let problems: string[];
test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
});
const views = (id: string) =>
  db.$count(auditEvent, and(eq(auditEvent.action, 'contact.viewed'), eq(auditEvent.targetId, id)));
const add = async (more: Partial<typeof contactEnquiry.$inferInsert> = {}) =>
  (
    await db
      .insert(contactEnquiry)
      .values({
        category: 'coaching',
        fullName: `Ada ${letters()} Example`,
        email: `ada-${randomBytes(4).toString('hex')}@example.test`,
        subject: `Subject ${letters()}`,
        message: 'An invented message.',
        ...more,
      })
      .returning()
  )[0]!;
const find = async (page: Page, text: string) => {
  await page.getByLabel('Search', { exact: true }).fill(text);
  await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
};

test('a visitor writes, the super admin reads it, answers and marks it, and the words are gone', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const visitor = await (await browser.newContext()).newPage();
  await visitor.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  const name = `Chika ${letters()} Example`;
  const subject = `A coach for our team & me ${letters()}`;
  const email = `chika-${randomBytes(4).toString('hex')}@example.test`;
  await openPage(visitor, '/contact');
  await visitor.getByLabel('Full name').fill(name);
  await visitor.getByLabel('Email address').fill(email);
  await visitor
    .getByLabel('What is it about?')
    .selectOption({ label: 'Finding out about coaching' });
  await visitor.getByLabel('Subject').fill(subject);
  await visitor.getByLabel('Message').fill('We are twelve people.\nWho could help us?');
  await visitor.getByRole('button', { name: 'Send enquiry' }).click();
  const reference = await visitor.getByText(/^CE-/).innerText();
  await expect
    .poll(
      async () =>
        (await emailsTo('contact@example.test')).filter(({ text }) => text.includes(subject))
          .length,
      { timeout: 20_000 },
    )
    .toBe(1);

  await signInAs(page.request, 'it_admin');
  await openPage(page, '/admin/dashboard');
  await page.getByRole('article').getByRole('link', { name: 'Enquiries' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Enquiries');
  await find(page, name);
  await expect(page.getByRole('row')).toHaveCount(2);
  await shotAt(page, 'a51-list');
  const link = page.getByRole('link', { name: reference });
  await link.hover();
  await page.waitForLoadState('networkidle');
  const id = new URL((await link.getAttribute('href'))!, 'http://localhost').searchParams.get(
    'item',
  )!;
  expect(await views(id)).toBe(0);
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(subject);
  expect(await views(id)).toBe(1);
  await expect(page.getByText('We are twelve people.')).toBeVisible();
  await expect(page.getByText('has this enquiry too')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Reply by email' })).toHaveAttribute(
    'href',
    `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject} (${reference})`)}`,
  );
  await shotAt(page, 'a51-enquiry');
  await page.getByRole('button', { name: 'Mark as answered' }).click();
  await expect(page.getByText('The name, address and words are erased.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mark as/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(reference);
  await shotAt(page, 'a51-answered');
  // Without the search, whose own words stay in the address.
  await openPage(page, `${enquiries}?item=${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(reference);
  for (const gone of [name, email, subject, 'twelve people'])
    expect(await page.content(), gone).not.toContain(gone);
  await openPage(page, enquiries);
  await find(page, name);
  await expect(page.getByText('No matches')).toBeVisible();
  await openPage(page, '/admin/dashboard/history');
  await expect(page.getByRole('table')).toContainText('Contact: answered');
  await expect(page.getByRole('table')).not.toContainText('Contact: viewed');
  expect(problems).toEqual([]);
});

test('spam goes the same way, a script stays words, and the overview tells who waits too long', async ({
  page,
}) => {
  const late = await add({
    subject: '<script>alert(1)</script><b>Hello</b>',
    message: '<img src=x onerror=alert(1)>',
    createdAt: new Date(Date.now() - 20 * 86_400_000),
  });
  await signInAs(page.request, 'it_admin');
  await openPage(page, '/admin/dashboard');
  await expect(page.getByText(/waiting for more than 14 days/)).toBeVisible();
  await openPage(page, `${enquiries}?item=${late.id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(late.subject!);
  await expect(page.getByText(late.message!)).toBeVisible();
  await expect(page.getByText('The mailbox does not have this enquiry')).toBeVisible();
  // A second window, opened before.
  const old = await page.context().newPage();
  await openPage(old, `${enquiries}?item=${late.id}`);
  await page.getByRole('button', { name: 'Mark as spam' }).click();
  await expect(page.getByText('The name, address and words are erased.')).toBeVisible();
  await old.getByRole('button', { name: 'Mark as answered' }).click();
  await expect(old.getByText('Somebody else already marked this one.').first()).toBeVisible();
  const [row] = await db.select().from(contactEnquiry).where(eq(contactEnquiry.id, late.id));
  expect(row).toMatchObject({ settledAs: 'spam', message: null });
  expect(problems).toEqual([]);
});

test('an enquiry fits every screen, and one that does not exist says so', async ({ page }) => {
  const long = await add({
    fullName: `Longname${'x'.repeat(60)} Example`,
    subject: 'y'.repeat(120),
    message: 'z'.repeat(2000),
  });
  await signInAs(page.request, 'it_admin');
  for (const query of [`?item=${long.id}`, `?q=${long.fullName}`]) {
    await openPage(page, `${enquiries}${query}`);
    await page.waitForLoadState('networkidle');
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, `${query.slice(0, 5)} ${width}`).toBeLessThanOrEqual(0);
    }
  }
  await openPage(page, `${enquiries}?item=nothing`);
  await expect(page.getByText('This enquiry does not exist')).toBeVisible();
});

test('where it is not open, the page says so and shows nothing', async ({ page }) => {
  const row = await add();
  await signInAs(page.request, 'it_admin');
  for (const query of ['', `?item=${row.id}`]) {
    await page.goto(`http://localhost:3211${enquiries}${query}`);
    await expect(page.getByText('This part is not open yet')).toBeVisible();
    await expect(page.getByRole('table')).toHaveCount(0);
    await expect(page.getByText(row.subject!)).toHaveCount(0);
  }
  expect(await views(row.id)).toBe(0);
});
