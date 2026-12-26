import { eq, sql } from 'drizzle-orm';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { decision, minutesVersion, user } from '../../src/platform/database/schema';
import { pdf } from '../sample-files';
import { totp } from '../totp';
import { createAccount, createRecord, letters, signInAs } from './accounts';
import { card } from './invoices';
import { linkSentTo } from './mail';
import { shot } from './shot';

// Every person, minute reference and case is invented.
const db = getDatabase();
const phone = { width: 390, height: 844 };
const open = async (browser: Browser) => (await browser.newContext({ viewport: phone })).newPage();
const fits = async (page: Page) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
  }
};

/** An open decision that this person has to carry out. */
async function openDecision(owner: string) {
  const reference = `T-DEC-${letters()}`;
  const [source] = await db
    .select({ id: minutesVersion.id, by: minutesVersion.draftedBy })
    .from(minutesVersion)
    .where(sql`${minutesVersion.approvedAt} is not null`)
    .limit(1);
  await db.insert(decision).values({
    reference,
    summary: 'Invented decision',
    decidedOn: '2026-02-03',
    ownerId: owner,
    minutesVersionId: source!.id,
    recordedBy: source!.by,
  });
  return reference;
}

test('a Secretary hands over, and the old page, session and link stop working at once', async ({
  page,
  browser,
}) => {
  test.slow();
  const word = letters();
  const [president, leaving, incoming] = [
    await open(browser),
    await open(browser),
    await open(browser),
  ];
  // The Membership Director asks and the President agrees, because the Secretary is the one who leaves.
  await signInAs(page.request, 'membership_director', `Director ${word}`);
  await signInAs(president.request, 'president', `President ${word}`);
  const old = await signInAs(leaving.request, 'secretary', `Leaving ${word}`);
  const reference = await openDecision(old.id);
  await leaving.goto('/staff/governance');
  await expect(leaving.getByRole('heading', { level: 1 })).toHaveText('Governance');

  const address = `incoming-${word.toLowerCase()}@example.test`;
  await page.goto('/staff/handovers');
  const form = card(page, 'Ask for a handover');
  await form.getByLabel('Who leaves, and which role').selectOption(`Leaving ${word}: Secretary`);
  await form.getByLabel('Name of the new person').fill(`Incoming ${word}`);
  await form.getByLabel('Email of the new person').fill(address);
  await form.getByLabel('Where the approval is written down').fill(`SAMPLE minute ${word}`);
  await form.getByLabel('Reason').fill('The term has ended');
  await form.getByLabel('Proof of the approval').setInputFiles({
    name: `proof-${word}.pdf`,
    mimeType: 'application/pdf',
    buffer: pdf(`/Title (${word})`),
  });
  await form.getByRole('button', { name: 'Send for approval' }).click();
  await expect(form.getByText('Sent for approval.')).toBeVisible();
  await page
    .getByRole('row')
    .filter({ hasText: `Incoming ${word}` })
    .getByRole('link')
    .click();
  await expect(card(page, 'What was asked')).toContainText('Waiting for approval');
  await expect(page.getByRole('button', { name: 'Record decision' })).toHaveCount(0);
  const handover = page.url();
  await fits(page);

  // The Secretary sees it, but cannot decide or stop it. Nothing has changed yet.
  await leaving.goto(handover);
  await expect(leaving.getByRole('heading', { level: 1 })).toHaveText('Handover: Secretary');
  await expect(leaving.getByRole('button', { name: /Record decision|Withdraw/ })).toHaveCount(0);

  // The President finds it on staff home, sees what will move, and agrees once the proof is checked.
  await president.goto('/staff');
  await president
    .getByRole('link', { name: /Handovers to decide/ })
    .first()
    .click();
  await expect(async () => {
    await president.goto(handover);
    await expect(
      president.getByRole('button', { name: 'Download the proof of the approval' }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(card(president, 'Open cases')).toContainText(reference);
  await expect(card(president, 'Is the new person ready?')).toContainText('Not chosen yet');
  const decide = card(president, 'Decide');
  await decide.getByLabel('Decision').selectOption('approved');
  await decide.getByLabel('Reason').fill('Read the minute');
  await decide.getByRole('button', { name: 'Record decision' }).click();
  await expect(card(president, 'What was asked')).toContainText('Done');
  await expect(card(president, 'Open cases')).toContainText(`These moved to Incoming ${word}`);
  await shot(president, 'handover-done');

  // The page that is still open, its address, its session and the register are all refused.
  expect((await leaving.request.get('/api/session')).status()).not.toBe(200);
  for (const path of ['/staff/governance', '/staff/access', handover]) {
    await leaving.goto(path);
    await expect(leaving).toHaveURL(/\/sign-in/);
  }
  const refused = await leaving.request.post('/api/decision-register', {
    headers: { origin: process.env.APP_URL! },
    form: { reason: 'Browser test' },
    maxRedirects: 0,
  });
  expect(refused.headers().location).toMatch(/\/sign-in$/);
  // Signing in again works for the person, and opens nothing of the old office.
  await leaving.goto('/sign-in');
  await leaving.getByLabel('Email').fill(old.email);
  await leaving.getByLabel('Password').fill(process.env.SEED_PASSWORD!);
  await leaving.getByRole('button', { name: 'Sign in' }).click();
  await leaving.getByLabel('Code from your authenticator app').fill(totp(old.uri, 1));
  await leaving.getByRole('button', { name: 'Continue' }).click();
  await expect(leaving).not.toHaveURL(/\/sign-in/);
  await leaving.goto('/staff/governance');
  await expect(leaving).toHaveURL(/\/no-access/);

  // The new Secretary chooses a password of their own and still needs two-step verification.
  await incoming.goto(await linkSentTo(address));
  await incoming.getByLabel('New password', { exact: true }).fill('chosen-by-the-person');
  await incoming.getByLabel('New password again').fill('chosen-by-the-person');
  await incoming.getByRole('button', { name: 'Save the password' }).click();
  await expect(incoming.getByText('has been changed')).toBeVisible();
  await incoming.goto('/sign-in');
  await incoming.getByLabel('Email').fill(address);
  await incoming.getByLabel('Password').fill('chosen-by-the-person');
  await incoming.getByRole('button', { name: 'Sign in' }).click();
  await expect(incoming).not.toHaveURL(/\/sign-in/);
  await incoming.goto('/staff/governance');
  await expect(incoming).toHaveURL(/\/no-access\?reason=mfa/);

  // The history keeps both names on the decision.
  const [next] = await db.select().from(user).where(eq(user.email, address));
  const versions = await db
    .select({ owner: decision.ownerId })
    .from(decision)
    .where(eq(decision.reference, reference))
    .orderBy(decision.version);
  expect(versions.map((one) => one.owner)).toEqual([old.id, next!.id]);
  await president.goto('/staff/audit?action=handover.completed');
  await expect(president.getByRole('table')).toContainText(`President ${word}`);
  for (const opened of [president, leaving, incoming]) await opened.context().close();
});

test('IT reads one member record for a short time, only after somebody agreed', async ({
  page,
  browser,
}) => {
  const word = letters();
  const director = await open(browser);
  await signInAs(page.request, 'it_admin', `Support ${word}`);
  await signInAs(director.request, 'membership_director', `Director ${word}`);
  const person = await createAccount('applicant', `Record ${word}`);
  await createRecord(`Record ${word}`, { userId: person.id });

  await page.goto('/staff/support');
  const form = card(page, 'Ask to read a record');
  await form.getByLabel('Chapter ID or email address').fill(person.email);
  await form.getByLabel('What it is for').fill(`Cannot sign in ${word}`);
  await form.getByRole('button', { name: 'Send for approval' }).click();
  await expect(form.getByText('Sent for approval.')).toBeVisible();
  const mine = page.getByRole('listitem').filter({ hasText: `Cannot sign in ${word}` });
  await expect(mine).toContainText('One member record');
  await expect(page.getByRole('main')).not.toContainText(`Record ${word}`);

  await director.goto('/staff/support');
  const asked = director.getByRole('listitem').filter({ hasText: `Cannot sign in ${word}` });
  await expect(asked).toContainText(`Record ${word}`);
  await asked.getByLabel('Decision').selectOption('approved');
  await asked.getByLabel('Reason').fill('Known problem');
  await asked.getByRole('button', { name: 'Record decision' }).click();
  await expect(asked).toContainText('Open now');
  await fits(director);

  await page.reload();
  await mine.getByRole('link', { name: 'Read the record' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Record ${word}`);
  await expect(card(page, 'Account')).toContainText(person.email);
  const record = page.url();
  await fits(page);
  // Nobody else opens the same address, and the member pages stay closed to IT.
  await director.goto(record);
  await expect(director.getByRole('heading', { level: 1 })).toHaveText('Support access');
  await page.goto('/staff/membership/members');
  await expect(page).toHaveURL(/\/no-access/);

  await director.goto('/staff/support');
  await asked.getByRole('button', { name: /End it now/ }).click();
  await expect(asked).toContainText('Ended');
  await page.goto(record);
  await expect(page.getByText('This record is not open to you')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(person.email);
  await director.context().close();
});
