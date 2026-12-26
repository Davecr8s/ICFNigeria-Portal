import { expect, test, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { approvedEvent } from '../approved-event';
import { createAccount, letters, signInAs } from './accounts';
import { card } from './invoices';
import { shot } from './shot';

// Every event, name and address here is invented, and Zoom is a practice Zoom.
const summary = [
  'Meeting ID,Topic,Start Time,End Time',
  '80000000001,Invented evening,03/14/2026 06:00:00 PM,03/14/2026 07:30:00 PM',
  '',
  'Name (Original Name),User Email,Join Time,Leave Time,Guest',
];
const report = (...rows: string[]) => ({
  name: 'report.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from([...summary, ...rows].join('\r\n')),
});
async function send(page: Page, title: string, file: ReturnType<typeof report>) {
  const form = card(page, title);
  await form.locator('input[type=file]').setInputFiles(file);
  await form.getByRole('button', { name: 'Send the report' }).click();
  await expect(form.getByText('Received. It is being checked.')).toBeVisible();
  const open = page.getByRole('link', { name: /^See how the portal reads it/ });
  await expect(async () => {
    await page.reload();
    await expect(open).toBeVisible();
  }).toPass({ timeout: 30_000 });
  await open.click();
}
async function choose(page: Page, zone: string) {
  await page.getByLabel('Row number').fill('4');
  await page.getByRole('button', { name: 'Use this row' }).click();
  await expect(page.getByLabel('Join time')).toHaveValue('Join Time');
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Name (Original Name)');
  await page.getByLabel('How dates are written').selectOption('month');
  await page.getByLabel('Time zone of the file').selectOption(zone);
  await page.getByRole('button', { name: 'Show me the result' }).click();
}

test('a report is tried, corrected, added and later replaced', async ({ page }) => {
  test.setTimeout(150_000);
  const [drafter, approver] = [
    await createAccount('education_team'),
    await createAccount('membership_director'),
  ];
  const title = `Invented past evening ${letters()}`;
  await approvedEvent(getDatabase(), title, drafter.id, approver.id);
  await signInAs(page.request, 'education_team');
  const main = page.getByRole('main');
  await page.goto('/staff/education/attendance');
  await page.getByRole('link', { name: title }).click();

  const person = `Person ${letters()}`;
  await send(
    page,
    '1. Send the report',
    report(
      `${person},,03/14/2026 06:01:00 PM,03/14/2026 06:20:00 PM,Yes`,
      `${person},,03/14/2026 06:25:00 PM,03/14/2026 07:29:00 PM,Yes`,
      'Broken Example,,soon,later,Yes',
    ),
  );
  // The wrong time zone is noticed.
  await choose(page, 'America/Los_Angeles');
  await expect(page.getByText('Most times are not at the time of the event')).toBeVisible();
  await choose(page, 'Africa/Lagos');
  await expect(page.getByText('Most times are not at the time of the event')).toHaveCount(0);
  await expect(main).toContainText('Rows that can be added: 2');
  await expect(main).toContainText('Rows with a problem: 1');
  await expect(main).toContainText('A time is missing or cannot be read');
  await page.getByLabel('Why the rows with a problem may stay out').fill('That row is empty');
  await page.getByRole('button', { name: 'Add 2 rows' }).click();
  await expect(page.getByRole('heading', { level: 1, name: `Attendance: ${title}` })).toBeVisible();
  await expect(page.getByRole('cell', { name: person })).toHaveCount(2);

  // A corrected report takes over, and the first one stays in the list.
  await send(
    page,
    'Send a corrected report',
    report(`${person},,03/14/2026 06:01:00 PM,03/14/2026 07:29:00 PM,Yes`),
  );
  await choose(page, 'Africa/Lagos');
  await page.getByLabel('Why this replaces the report in use').fill('The first one was cut off');
  await page.getByRole('button', { name: 'Add 1 row' }).click();
  await expect(page.getByRole('cell', { name: person })).toHaveCount(1);
  await expect(main).toContainText('Replaced');
  await expect(main).toContainText('The first one was cut off');
  await shot(page, 'attendance-replaced');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page
      .getByRole('button', { name: /^Download the original/ })
      .first()
      .click(),
  ]);
  expect(download.suggestedFilename()).toContain('.csv');
});

test('Zoom follows an event, and a failure is seen and tried again', async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signInAs(page.request, 'education_team');
  const title = `Invented session ${letters()}`;
  const [drafter, approver] = [
    await createAccount('education_team'),
    await createAccount('membership_director'),
  ];
  const id = await approvedEvent(
    getDatabase(),
    title,
    drafter.id,
    approver.id,
    new Date(Date.now() + 20 * 86_400_000),
  );
  await page.goto(`/staff/education/events?event=${id}`);
  const session = card(page, 'Zoom session');
  await expect(session).toContainText('This is a practice Zoom');
  const make = session.locator('form').filter({ hasText: 'The portal makes it' });
  await make.getByLabel('Kind').selectOption('meeting');
  await make.getByRole('button', { name: 'Make the session' }).click();
  await expect(async () => {
    await page.reload();
    await expect(session).toContainText('Zoom has the present details.');
  }).toPass({ timeout: 30_000 });

  // Zoom refuses. The member still has a place.
  const answer = async (name: string) => {
    await page.goto('/staff/education/zoom');
    const practice = card(page, 'Choose how the practice Zoom behaves');
    await practice.getByLabel('Practice Zoom').selectOption({ label: name });
    await practice.getByRole('button', { name: 'Change it' }).click();
    await expect(practice.getByText('Changed.')).toBeVisible();
  };
  const failed = page
    .getByRole('table', { name: 'Failed' })
    .getByRole('row')
    .filter({ hasText: title });
  try {
    await answer('Refuses everything');
    const member = await (await browser.newContext()).newPage();
    await signInAs(member.request, 'member');
    await member.goto(`/member/events?event=${id}`);
    await member.getByRole('button', { name: 'Register' }).click();
    await expect(member.getByText('You have a place')).toBeVisible();
    await expect(async () => {
      await page.reload();
      await expect(failed).toContainText('Zoom refused it');
      await shot(page, 'zoom-failure');
    }).toPass({ timeout: 30_000 });
    await member.reload();
    await expect(member.getByText('You have a place')).toBeVisible();
  } finally {
    await answer('Works');
  }
  await failed.getByRole('button', { name: /^Try again/ }).click();
  await expect(async () => {
    await page.goto(`/staff/education/events?event=${id}`);
    await expect(session).toContainText('Registrations that Zoom does not have yet: 0.');
  }).toPass({ timeout: 30_000 });
});

test('attendance and Zoom are closed to everyone outside Education', async ({ browser }) => {
  const paths = [
    '/staff/education/attendance',
    '/staff/education/zoom',
    '/api/attendance-template',
  ];
  const visitor = await (await browser.newContext()).newPage();
  for (const path of paths) {
    await visitor.goto(path);
    await expect(visitor).toHaveURL(/\/sign-in/);
  }
  for (const role of ['member', 'finance_director'] as const) {
    const page = await (await browser.newContext()).newPage();
    await signInAs(page.request, role);
    for (const path of paths) {
      await page.goto(path);
      await expect(page, `${role} ${path}`).toHaveURL(/\/no-access/);
    }
  }
  const team = await (await browser.newContext()).newPage();
  await signInAs(team.request, 'education_team');
  const template = await team.request.get('/api/attendance-template');
  expect(template.headers()['content-disposition']).toContain('attendance-template.csv');
  expect(await template.text()).toContain('Name,Email,Registrant ID,Join time,Leave time');
});
