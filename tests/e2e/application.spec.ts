import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import { getDatabase } from '../../src/platform/database/client';
import { application, notification } from '../../src/platform/database/schema';
import { pdf } from '../sample-files';
import { signInAs } from './accounts';
import { emailsTo, linkSentTo } from './mail';
import { openPage } from './open';
import { shotAt } from './shot';

const origin = process.env.APP_URL!;
const password = 'a-new-synthetic-password';
const nextStep = 'Save and continue';

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/application$/);
}
async function fillAbout(page: Page, name: string, phone = '0803 000 0000') {
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Phone').fill(phone);
  await page.getByLabel('City or town').fill('Lagos');
  await page.getByLabel('Country').selectOption('Nigeria');
}
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

test('a person applies on a phone: starts, leaves, resumes, sends once and follows it', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${randomBytes(3).join('.')}` });
  const email = `apply-${randomUUID()}@example.test`;
  const name = `Ọlábísí Example ${randomBytes(3).toString('hex')}`;

  await page.goto('/sign-in');
  await shotAt(page, 'p30a-sign-in');
  await page.getByRole('main').getByRole('link', { name: 'Apply for Membership' }).click();
  await expect(heading(page, 'Apply for Membership')).toBeVisible();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send me a link' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();
  await page.goto(await linkSentTo(email));
  await expect(page.getByText('Your email address is confirmed.')).toBeVisible();
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('New password again').fill(password);
  await page.getByRole('button', { name: 'Save the password' }).click();
  await expect(page.getByText('Sign in to start your application.')).toBeVisible();
  await expect(page.getByText('has been changed')).toHaveCount(0);
  await signIn(page, email);

  await page.getByRole('link', { name: 'Start your application' }).click();
  await expect(heading(page, 'About you')).toBeVisible();
  await expect(page.getByText('Step 1 of 5')).toBeVisible();
  // Typed once, with the email address.
  await expect(page.getByLabel('Full name')).toHaveValue(name);
  await fillAbout(page, name, '123');
  await page.getByRole('button', { name: nextStep }).click();
  // A mistake is explained at the top and beside the field, and nothing typed is lost.
  const summary = page.getByRole('group', { name: 'Check the following' });
  await expect(summary).toBeFocused();
  await summary.getByRole('link', { name: /country code/ }).click();
  await expect(page.getByLabel('Phone')).toBeFocused();
  await expect(page.getByLabel('Full name')).toHaveValue(name);
  await expect(page.getByLabel('Country')).toHaveValue('NG');
  await page.getByLabel('Phone').fill('0803 000 0000');
  await page.getByRole('button', { name: 'Save and finish later' }).click();
  await expect(page.getByText('Not sent yet')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, email);
  await page.getByRole('link', { name: 'Continue your application' }).click();
  await expect(heading(page, 'Your coaching')).toBeVisible();
  await expect(page.locator('[aria-current=step]')).toHaveText('Your coaching');
  await page.getByLabel('LinkedIn profile').fill('linkedin.com/in/example-person');
  await shotAt(page, 'p30a-wizard');
  await page.getByRole('button', { name: nextStep }).click();
  await expect(heading(page, 'ICF Global and credential')).toBeVisible();
  await page.getByLabel('Your ICF credential').selectOption({ value: 'PCC' });
  await page.getByLabel('Are you a member of ICF Global?').selectOption('Yes');
  const globalId = page.getByLabel('ICF Global Identity Number (if applicable)');
  await expect(globalId).toBeVisible();
  await expect(globalId).not.toHaveAttribute('required');
  await page.getByRole('button', { name: nextStep }).click();

  await expect(heading(page, 'Your documents')).toBeVisible();
  await page.goto('/application/form?step=review');
  await expect(page.getByText('Add one document that supports')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send application' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Add a document' }).click();
  await page
    .getByLabel('Credential or supporting document')
    .setInputFiles({ name: 'pcc.pdf', mimeType: 'application/pdf', buffer: pdf() });
  await page.getByRole('button', { name: 'Send file' }).click();
  // The page looks for the result by itself.
  await expect(page.getByText('Checked', { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Continue' }).click();

  await expect(heading(page, 'Check and send')).toBeVisible();
  await expect(page.getByRole('main')).toContainText('+2348030000000');
  await expect(page.getByText('Privacy notice: placeholder')).toBeVisible();
  for (const box of await page.getByRole('checkbox').all()) await box.check();
  await page.getByRole('button', { name: 'Send application' }).dblclick();
  await expect(page.getByText('Received and waiting for review').first()).toBeVisible();
  const reference = (await page.getByText(/^APP-/).innerText()).trim();
  expect(reference).toMatch(/^APP-\w{4}-\w{4}$/);
  await expect(page.getByText('There is nothing to pay now.')).toBeVisible();
  const main = page.getByRole('main');
  for (const words of ['No invoice yet', 'Not a member yet', 'Open Support'])
    await expect(main).toContainText(words);
  await expect(main).toContainText('We have received your application');
  await page.goto('/application/form');
  await expect(page).toHaveURL(/\/application$/);

  for (const path of ['/member', '/member/billing', '/member/directory', '/staff/membership']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/no-access$/);
  }
  await page.goto('/account/messages');
  await expect(page.getByText('We have received your application')).toHaveCount(1);

  // One confirmation and one alert, delivered by the real worker.
  const db = getDatabase();
  const [row] = await db.select().from(application).where(eq(application.reference, reference));
  const alerts = (
    await db.select().from(notification).where(eq(notification.targetId, row!.id))
  ).filter(({ recipientMailbox }) => recipientMailbox === 'membership');
  expect(alerts).toHaveLength(1);
  const alertEmails = async () =>
    (await emailsTo('membership@example.test')).filter(({ key }) => key.endsWith(alerts[0]!.id));
  await expect.poll(async () => (await alertEmails()).length, { timeout: 20_000 }).toBe(1);
  expect(JSON.stringify(await alertEmails())).not.toMatch(new RegExp(`${reference}|Ọlábísí`));
  const confirmations = async () =>
    (await emailsTo(email)).filter(({ subject }) => subject === 'Your application to ICF Nigeria');
  await expect.poll(async () => (await confirmations()).length, { timeout: 20_000 }).toBe(1);

  const staff = await browser.newPage();
  await signInAs(staff.request, 'membership_support');
  await staff.goto(`/staff/membership?q=${reference}`);
  const waiting = staff.getByRole('row').filter({ hasText: reference });
  await expect(waiting).toContainText(name);
  await expect(waiting).toContainText('Awaiting review');
  await expect(staff.getByRole('main')).not.toContainText('+2348030000000');
  await staff.close();
});

test('two tabs: the older one is told, and withdrawing closes the application', async ({
  page,
  context,
}) => {
  await signInAs(page.request, 'applicant');
  const other = await context.newPage();
  await Promise.all([page.goto('/application/form'), other.goto('/application/form')]);
  await fillAbout(page, 'Ada Example');
  await page.getByRole('button', { name: nextStep }).click();
  await expect(heading(page, 'Your coaching')).toBeVisible();
  await fillAbout(other, 'Older Example');
  await other.getByRole('button', { name: nextStep }).click();
  await expect(other.getByRole('alert').filter({ hasText: 'another tab' })).toBeVisible();
  await expect(other.getByLabel('Full name')).toHaveValue('Older Example');
  await page.goto('/application');
  await expect(page.getByText('Ada Example')).toBeVisible();

  await page.getByText('I no longer want to apply').click();
  await page.getByRole('button', { name: 'Withdraw my application' }).click();
  await expect(page.getByText('You withdrew this application')).toBeVisible();
  await page.getByRole('link', { name: 'Start a new application' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Ada Example');
  await expect(page.getByLabel('Phone')).toHaveValue('');
});

test('text with a script stays text, and an application cannot skip its steps', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('dialog', (dialog) => {
    problems.push(dialog.message());
    void dialog.dismiss();
  });
  await signInAs(page.request, 'applicant');
  await page.goto('/application/form?step=review');
  await expect(heading(page, 'About you')).toBeVisible();
  const script = '<img src=x onerror=alert(1)>Ada';
  await fillAbout(page, script);
  await page.getByRole('button', { name: nextStep }).click();
  await expect(heading(page, 'Your coaching')).toBeVisible();
  await page.getByLabel('LinkedIn profile').fill('javascript:alert(1)');
  await page.getByRole('button', { name: nextStep }).click();
  await expect(page.getByRole('link', { name: /profile address/ })).toBeVisible();
  await page.goto('/application');
  await expect(page.getByText(script)).toBeVisible();
  expect(problems).toEqual([]);
});

test('a copied request does nothing for a visitor, a member or staff', async ({
  page,
  browser,
}) => {
  const applicant = await signInAs(page.request, 'applicant');
  await page.goto('/application/form');
  await fillAbout(page, 'Ada Example');
  const sent = page.waitForRequest((request) => 'next-action' in request.headers());
  await page.getByRole('button', { name: nextStep }).click();
  const action = await sent;
  await expect(heading(page, 'Your coaching')).toBeVisible();

  // Only the people who send it here: other tests make applications at the same moment.
  const madeBy = (id: string) =>
    getDatabase().$count(application, eq(application.applicantUserId, id));
  for (const role of [null, 'member', 'membership_director'] as const) {
    const context = await browser.newContext();
    const person = role && (await signInAs(context.request, role));
    const response = await context.request.post('/application/form', {
      headers: {
        'next-action': action.headers()['next-action']!,
        'content-type': action.headers()['content-type']!,
        origin,
      },
      data: action.postDataBuffer()!,
      maxRedirects: 0,
    });
    const target = `${response.headers()['x-action-redirect']} ${response.headers().location}`;
    expect(target, String(role)).toContain(role ? '/no-access' : '/sign-in');
    if (person) expect(await madeBy(person.id), String(role)).toBe(0);
    await context.close();
  }
  expect(await madeBy(applicant.id)).toBe(1);
});

test('the Join address refuses other sites and malformed requests', async ({ request }) => {
  const send = (data: unknown, from = origin) =>
    request.post('/api/join', {
      data: typeof data === 'string' ? data : JSON.stringify(data),
      headers: {
        origin: from,
        'content-type': 'application/json',
        'x-forwarded-for': `10.${randomBytes(3).join('.')}`,
      },
    });
  const name = 'Ada Example';
  const good = { name, email: `join-${randomUUID()}@example.test` };
  expect((await send(good, 'https://evil.example')).status()).toBe(403);
  for (const data of [
    '{',
    '[]',
    'null',
    {},
    { name, email: 5 },
    { name, email: `${'a'.repeat(2000)}@x.test` },
  ])
    expect((await send(data)).status(), JSON.stringify(data).slice(0, 40)).toBe(400);
  expect((await request.get('/api/join')).status()).toBe(405);
  const known = await send({ name, email: 'member@example.test' });
  const unknown = await send(good);
  expect([known.status(), await known.text()]).toEqual([unknown.status(), await unknown.text()]);
});

test('the application pages fit every screen size', async ({ page }) => {
  await signInAs(page.request, 'applicant');
  await page.goto('/application/form');
  await fillAbout(page, 'A'.repeat(120));
  await page.getByRole('button', { name: nextStep }).click();
  await page.getByLabel('Coaching niche').fill('b'.repeat(200));
  await page.getByRole('button', { name: nextStep }).click();
  await page.getByLabel('Your ICF credential').selectOption({ value: 'none' });
  await page.getByLabel('Are you a member of ICF Global?').selectOption('No');
  await page.getByRole('button', { name: nextStep }).click();
  await expect(heading(page, 'Your documents')).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '/application',
      ...['about', 'coaching', 'global', 'documents', 'review'].map(
        (step) => `/application/form?step=${step}`,
      ),
    ]) {
      await openPage(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});
