import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import {
  attendanceEntry,
  attendanceImport,
  registration,
} from '../../src/platform/database/schema';
import { actorWith } from '../actor';
import { approvedDesign } from '../approved-design';
import { approvedEvent } from '../approved-event';
import { createAccount, letters, signInAs } from './accounts';
import { card } from './invoices';
import { shot } from './shot';

// Every event, name, address and rule here is invented.
const open = async (browser: Browser) => (await browser.newContext()).newPage();
const time = (text: string) => new Date(`2026-03-14T${text}+01:00`);

/** An event of 18:00 to 19:30 with four places, and a report as Education would have added it. */
async function attended(title: string) {
  const db = getDatabase();
  const drafter = await createAccount('education_team');
  const approver = await createAccount('membership_director');
  const id = await approvedEvent(db, title, drafter.id, approver.id);
  await db.insert(registration).values(
    ['Ada', 'Bayo', 'Chika', 'Dayo'].map((name) => ({
      eventId: id,
      fullName: `${name} Example`,
      email: `${name.toLowerCase()}@example.test`,
    })),
  );
  const [report] = await db
    .insert(attendanceImport)
    .values({
      eventId: id,
      source: 'csv',
      contentSha256: randomUUID().replaceAll('-', '').repeat(2),
      importedBy: drafter.id,
    })
    .returning();
  const rows: [string, string, string, string][] = [
    ['Ada Example', 'ada@example.test', '18:00:00', '18:30:00'],
    ['Ada Example', 'ada@example.test', '18:20:00', '19:00:00'],
    ['Bayo Example', 'bayo@example.test', '18:50:00', '19:30:00'],
    ['Chika Example', 'chika.phone@example.test', '18:00:00', '18:45:00'],
    ['Efe Example', 'efe@example.test', '18:00:00', '19:30:00'],
  ];
  await db.insert(attendanceEntry).values(
    rows.map(([reportedName, reportedEmail, from, to], index) => ({
      importId: report!.id,
      eventId: id,
      rowNumber: index + 2,
      reportedName,
      reportedEmail,
      joinedAt: time(from),
      leftAt: time(to),
    })),
  );
  return id;
}
async function approve(who: Page, title: string) {
  await who.goto('/staff/attendance');
  const asked = card(who, title);
  await asked.getByLabel('Decision').selectOption('approved');
  await asked.getByLabel('Reason', { exact: true }).fill('Checked in a browser test');
  await asked.getByRole('button', { name: /^Record the decision/ }).click();
  await expect(asked).toHaveCount(0);
}

test('attendance becomes an approved list, and registration alone does not qualify', async ({
  page: team,
  browser,
}) => {
  test.setTimeout(150_000);
  const director = await open(browser);
  await signInAs(team.request, 'education_team');
  await signInAs(director.request, 'membership_director');
  const title = `Invented webinar ${letters()}`;
  const id = await attended(title);
  const design = await approvedDesign(
    getDatabase(),
    actorWith(['education_team'], { userId: (await createAccount('education_team')).id }),
    actorWith(['membership_director'], { userId: (await createAccount('membership_director')).id }),
  );

  // A rule counts only after someone else approved it.
  const rule = `Rule ${letters()}`;
  await team.goto('/staff/education/rules');
  const ask = card(team, 'Ask for a rule');
  await ask.getByLabel('Name').fill(rule);
  await ask.getByLabel('Minutes someone must attend').fill('45');
  await ask.getByLabel('Reason').fill('Invented for a browser test');
  await ask.getByRole('button', { name: 'Send for approval' }).click();
  const line = team.getByRole('row').filter({ hasText: rule });
  await expect(line).toContainText('Waiting');
  await approve(director, `Rule: ${rule}, version 1`);
  await team.reload();
  await expect(line).toContainText('Approved');

  await team.goto(`/staff/education/attendance?event=${id}`);
  await team.getByRole('link', { name: 'See who is who, and who qualifies' }).click();
  await expect(team.getByRole('heading', { level: 1 })).toContainText(title);
  await team.getByRole('button', { name: 'Look for certain matches again' }).click();
  await expect(team.getByRole('heading', { name: /Rows that need an answer: 2/ })).toBeVisible();
  const give = card(team, 'Give this event a rule');
  await give
    .getByLabel('Rule', { exact: true })
    .selectOption({ label: `${rule}, version 1: at least 45 minutes` });
  await give.getByLabel('Reason').fill('The usual rule');
  await give.getByRole('button', { name: 'Use this rule' }).click();

  const people = team.getByRole('table', { name: 'Everyone with a place' });
  const person = (name: string) => people.getByRole('row').filter({ hasText: name });
  await expect(person('Ada Example')).toContainText('60 min 0 s');
  await expect(person('Dayo Example')).toContainText('Not known yet');

  // Two rows need a person: another address, and someone who never registered.
  const settle = async (name: string, choice: string) => {
    const one = card(team, name).last(); // The section around the cards has the heading too.
    const select = one.getByLabel('Who is this?');
    const option = select.locator('option').filter({ hasText: choice }).first();
    await select.selectOption((await option.getAttribute('value'))!);
    await one.getByLabel('How you know').fill('Confirmed by phone');
    await one.getByRole('button', { name: /^Record the answer/ }).click();
    await expect(one).toHaveCount(0);
  };
  await settle('Chika Example', 'Chika Example');
  await settle('Efe Example', 'Came without registering');
  await expect(person('Chika Example')).toContainText('Qualifies');
  await expect(person('Dayo Example')).toContainText('No attendance found');
  await expect(person('Dayo Example').getByRole('link')).toHaveCount(0);
  await expect(person('Efe Example')).toHaveCount(0);

  await person('Bayo Example')
    .getByRole('link', { name: /^Ask for an exception/ })
    .click();
  const exception = card(team, 'Ask for an exception for Bayo Example');
  await exception.getByLabel('Reason').fill('The power went out');
  await exception.getByRole('button', { name: 'Ask for the exception' }).click();
  await expect(person('Bayo Example')).toContainText('The power went out');

  const send = card(team, 'Send the list for approval');
  await expect(send).toContainText('People who qualify or have an exception: 3');
  await send.getByLabel('Certificate design').selectOption(design);
  await send.getByLabel('Reason').fill('Ready');
  await send.getByRole('button', { name: 'Send for approval' }).click();
  await expect(team.getByText('A list was sent, so nothing here can change')).toBeVisible();

  await director.goto('/staff/attendance');
  const list = card(director, `List: ${title}`);
  await expect(list.getByRole('table', { name: /^Exceptions/ })).toContainText('Bayo Example');
  await expect(list.getByRole('table', { name: /^Not on the list/ })).toContainText('Dayo Example');
  await shot(director, 'list-to-approve');
  await approve(director, `List: ${title}`);
  await team.reload();
  await expect(team.getByRole('table', { name: 'Lists that were sent' })).toContainText('Approved');
  await expect(team.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
});

test('a stand-in is told so, and everyone else is refused', async ({ page, browser }) => {
  await signInAs(page.request, 'president');
  await page.goto('/staff/attendance');
  await expect(
    page.getByText('You can step in while the Membership Director is away'),
  ).toBeVisible();
  const visitor = await open(browser);
  await visitor.goto('/staff/education/results');
  await expect(visitor).toHaveURL(/\/sign-in/);
  const member = await open(browser);
  await signInAs(member.request, 'member');
  for (const path of ['/staff/education/results', '/staff/education/rules', '/staff/attendance']) {
    await member.goto(path);
    await expect(member).toHaveURL(/\/no-access/);
  }
});
