import { readFile } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { expect, test, type Browser } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import { member } from '../../src/platform/database/schema';
import { actorWith } from '../actor';
import { approvedRule } from '../approved-rule';
import { attendedEvent } from '../attended-event';
import { createAccount, letters, signInAs } from './accounts';
import { card } from './invoices';
import { shot } from './shot';

// Every event and name here is invented.
const phone = { width: 390, height: 844 };
const open = async (browser: Browser) => (await browser.newContext({ viewport: phone })).newPage();

test('Education goes from a total to the people behind it, and only the director takes a file', async ({
  page,
  browser,
}) => {
  const db = getDatabase();
  const [team, mina, board] = [await open(browser), await open(browser), await open(browser)];
  await signInAs(page.request, 'education_director');
  await signInAs(team.request, 'education_team');
  await signInAs(board.request, 'board_member');
  const person = await signInAs(mina.request, 'member', `Mina ${letters()}`);
  const [record] = await db.select().from(member).where(eq(member.userId, person.id));
  const by = {
    team: actorWith(['education_team'], { userId: (await createAccount('education_team')).id }),
    director: actorWith(['membership_director'], {
      userId: (await createAccount('membership_director')).id,
    }),
  };
  const rule = await approvedRule(db, by.team, by.director);
  const { eventId, title } = await attendedEvent(db, { ...by, rule }, [
    { name: person.name, minutes: 60, memberId: record!.id },
    { name: 'Short Example', minutes: 10 },
    { name: 'Absent Example', minutes: 0 },
  ]);

  // The list was never sent, so the event asks for attention.
  await page.goto('/staff/education');
  await page.getByRole('link', { name: /^Needs attention: \d+$/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Education: needs attention');
  await page.goto('/staff/education/reports');
  await page.getByLabel('First day').fill('2026-03-14');
  await page.getByLabel('Last day').fill('2026-03-14');
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Attendance rate' })).toContainText(' of ');
  await page.getByRole('link', { name: title }).press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(page.getByText('Attendance rate: 66.7% (2 of 3)')).toBeVisible();
  await shot(page, 'education-report');
  await page.getByRole('link', { name: '1 people: No attendance found' }).press('Enter');
  const people = page.getByRole('region', { name: 'People of this event' });
  await expect(people.getByText('No attendance found: 1')).toBeVisible();
  await expect(people.getByRole('row')).toHaveCount(2);
  await expect(people).toContainText('Absent Example');
  await page.getByRole('link', { name: 'Show everyone' }).click();
  await expect(people.getByRole('row')).toHaveCount(4);

  const box = card(page, 'Download the people of this event');
  await box.getByLabel('Reason for the download').fill('Browser test');
  const file = page.waitForEvent('download');
  await box.getByRole('button', { name: 'Download the file' }).click();
  const saved = await file;
  expect(saved.suggestedFilename()).toBe('event-people-2026-03-14.csv');
  const text = await readFile(await saved.path(), 'utf8');
  expect(text).toContain(person.name);
  expect(text).not.toContain('@');

  // The team reads the same page on a phone, without a file.
  await team.goto(`/staff/education/reports?event=${eventId}`);
  await expect(team.getByText('Attendance rate: 66.7% (2 of 3)')).toBeVisible();
  await expect(team.getByRole('button', { name: /Download/ })).toHaveCount(0);
  const refused = await team.request.post('/api/education-reports', {
    headers: { origin: process.env.APP_URL! },
    form: { report: 'people', event: eventId, reason: 'Browser test' },
    maxRedirects: 0,
  });
  expect(refused.headers().location).toMatch(/\/no-access$/);

  // The member sees their own part only. The Board sees sums only.
  await mina.goto('/member/events');
  const past = mina.getByRole('region', { name: 'Your past events' });
  await expect(past).toContainText(title);
  await expect(past).toContainText('You attended');
  await expect(past).toContainText('60 min');
  await expect(past).not.toContainText('Example');
  await mina.goto(`/staff/education/reports?event=${eventId}`);
  await expect(mina.getByRole('main')).not.toContainText('Absent Example');
  await board.goto('/board?from=2026-03-14&to=2026-03-14');
  const share = board.getByRole('article').filter({ hasText: 'Event participation' });
  await expect(share).toContainText(/Attendance rate\s*[\d.]+% \(\d+ of \d+\)/);
  await expect(board.getByRole('main')).not.toContainText(title);
  await board.goto(`/staff/education/reports?event=${eventId}`);
  await expect(board.getByRole('main')).not.toContainText(title);
});
