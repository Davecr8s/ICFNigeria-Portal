import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Browser, type Download, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { eventGuest, member } from '../../src/platform/database/schema';
import { eq } from 'drizzle-orm';
import { actorWith } from '../actor';
import { approvedRule } from '../approved-rule';
import { attendedEvent } from '../attended-event';
import { pdfText } from '../pdf-text';
import { createAccount, letters, signInAs } from './accounts';
import { card } from './invoices';
import { linkSentTo } from './mail';
import { shot } from './shot';

// Every event, name, address, design and certificate here is invented.
const open = async (browser: Browser) => (await browser.newContext()).newPage();
const wordsOf = async (download: Download) => pdfText(await readFile(await download.path()));
async function download(page: Page, press: () => Promise<void>) {
  const waiting = page.waitForEvent('download');
  await press();
  return wordsOf(await waiting);
}
async function approve(who: Page, title: string) {
  await who.goto('/staff/attendance');
  const asked = card(who, title);
  await asked.getByLabel('Decision').selectOption('approved');
  await asked.getByLabel('Reason', { exact: true }).fill('Checked in a browser test');
  await asked.getByRole('button', { name: /^Record the decision/ }).click();
  await expect(asked).toHaveCount(0);
}
/** The worker makes the PDF a moment after the approval. */
const reloadUntil = (page: Page, text: string) =>
  expect
    .poll(
      async () => {
        await page.reload();
        return page.getByRole('main').innerText();
      },
      { timeout: 30_000 },
    )
    .toContain(text);

test('an approved list becomes certificates that only their owners open', async ({
  page: team,
  browser,
}) => {
  test.setTimeout(180_000);
  const db = getDatabase();
  const [director, mina, other, guest] = [
    await open(browser),
    await open(browser),
    await open(browser),
    await open(browser),
  ];
  await signInAs(team.request, 'education_team');
  await signInAs(director.request, 'membership_director');
  const person = await signInAs(mina.request, 'member', `Mna ${letters()}`);
  await signInAs(other.request, 'member');

  // The event, its rule and its attendance have their own test.
  const by = {
    team: actorWith(['education_team'], { userId: (await createAccount('education_team')).id }),
    director: actorWith(['membership_director'], {
      userId: (await createAccount('membership_director')).id,
    }),
  };
  const rule = await approvedRule(db, by.team, by.director);
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const address = `guest-${randomUUID()}@example.test`;
  const { eventId, title } = await attendedEvent(db, { ...by, rule }, async (id) => {
    const [gina] = await db
      .insert(eventGuest)
      .values({ eventId: id, fullName: 'Gina Example', email: address, confirmedAt: new Date() })
      .returning();
    return [
      { name: person.name, minutes: 60, memberId: record!.id },
      { name: 'Gina Example', minutes: 60, email: address, guestId: gina!.id },
      { name: 'Short Example', minutes: 10 },
    ];
  });

  await team.goto('/staff/education/designs');
  const design = `Design ${letters()}`;
  const ask = card(team, 'Ask for a design');
  await ask.getByLabel('Name of the design').fill(design);
  await ask.getByLabel('Title').fill('Invented certificate');
  await ask.getByLabel("Words before the person's name").fill('This invented paper says that');
  await ask.getByLabel('Words between the name and the event').fill('came to');
  await ask.getByLabel('Reason').fill('Invented for a browser test');
  await ask.getByRole('button', { name: 'Send for approval' }).click();
  await expect(team.getByRole('row').filter({ hasText: design })).toContainText('Waiting');
  await director.goto('/staff/attendance');
  const sample = await download(director, () =>
    card(director, `Design: ${design}, version 1`)
      .getByRole('link', { name: /^Download a sample/ })
      .click(),
  );
  expect(sample).toContain('Certificate SAMPLE');
  await approve(director, `Design: ${design}, version 1`);

  await team.goto(`/staff/education/results?event=${eventId}`);
  const send = card(team, 'Send the list for approval');
  await send.getByLabel('Certificate design').selectOption({ label: `${design}, version 1` });
  await expect(send.getByText(/^Credit, only if/)).toHaveCount(0);
  await send.getByLabel('Reason').fill('Ready');
  await send.getByRole('button', { name: 'Send for approval' }).click();
  await expect(team.getByText('A list was sent, so nothing here can change')).toBeVisible();
  await mina.goto('/member/certificates');
  await expect(mina.getByRole('main')).not.toContainText(title);
  await approve(director, `List: ${title}`);

  // The member signs in to it. The guest has only the private link from the email.
  await reloadUntil(mina, 'Valid');
  const words = await download(mina, () => mina.getByRole('button', { name: /^Download/ }).click());
  expect(words).toContain(person.name);
  expect(words).toContain(title);
  await guest.goto(await linkSentTo(address));
  const own = await download(guest, () =>
    guest.getByRole('button', { name: 'Download your certificate' }).click(),
  );
  expect(own).toContain('Gina Example');
  await expect(guest.getByRole('main')).not.toContainText(person.name);
  await other.goto('/member/certificates');
  await expect(other.getByRole('main')).not.toContainText(title);

  // Another member gains nothing from a copied download address.
  await mina.route('**/api/files/*?*', (route) => route.abort());
  const asked = mina.waitForRequest('**/api/files/*?*');
  await mina.getByRole('button', { name: /^Download/ }).click();
  const copied = (await asked).url();
  await mina.unrouteAll();
  expect((await mina.request.get(copied)).status()).toBe(200);
  expect((await other.request.get(copied)).status()).toBe(404);
  expect((await guest.request.get(copied)).status()).toBe(404);

  // A correction: nothing changes before the approval, and the earlier one stops opening after it.
  await team.goto(`/staff/education/certificates?event=${eventId}`);
  await expect(team.getByRole('row')).toHaveCount(3);
  const row = team.getByRole('row').filter({ hasText: person.name });
  const number = (await row.getByRole('link').innerText()).trim();
  await row.getByRole('link').click();
  const correct = card(team, 'Ask for a correction');
  await correct.getByLabel('Name to print').fill('Mina Example');
  await correct.getByLabel('Reason').fill('The name was misspelt');
  await correct.getByRole('button', { name: 'Send the correction' }).click();
  await expect(team.getByRole('table', { name: 'Corrections and withdrawals' })).toContainText(
    'Waiting',
  );
  expect((await mina.request.get(copied)).status()).toBe(200);
  await approve(director, `Correction: certificate ${number}`);
  expect((await mina.request.get(copied)).status()).toBe(404);
  await reloadUntil(mina, `It takes the place of ${number}`);
  await reloadUntil(mina, 'Valid');
  await expect(mina.getByText('Replaced', { exact: true })).toBeVisible();
  await shot(mina, 'certificate-replaced');
  const corrected = await download(mina, () =>
    mina.getByRole('button', { name: /^Download/ }).click(),
  );
  expect(corrected).toContain('Mina Example');
  expect(corrected).not.toContain(`Certificate ${number}`);
  await team.reload();
  await expect(team.getByRole('main')).toContainText('Replaced by');
  await shot(team, 'certificates-of-an-event');
});

test('visitors and other roles are refused', async ({ page: visitor, browser }) => {
  for (const path of ['/staff/education/designs', '/staff/education/certificates']) {
    await visitor.goto(path);
    await expect(visitor).toHaveURL(/\/sign-in/);
  }
  const sample = '/api/certificate-sample?design=00000000-0000-4000-8000-000000000000';
  await visitor.goto(sample);
  await expect(visitor).toHaveURL(/\/sign-in/);
  const member = await open(browser);
  await signInAs(member.request, 'member');
  for (const path of ['/staff/education/designs', '/staff/education/certificates', sample]) {
    await member.goto(path);
    await expect(member).toHaveURL(/\/no-access/);
  }
  const answer = await visitor.request.post('/api/guest-certificate', {
    headers: { origin: process.env.APP_URL! },
    data: { token: `${randomUUID()}.x` },
  });
  expect(answer.status()).toBe(404);
});
