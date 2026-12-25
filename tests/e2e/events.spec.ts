import { randomUUID } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { png } from '../sample-files';
import { letters, signInAs } from './accounts';
import { emailsTo, linkSentTo } from './mail';
import { card } from './invoices';

// Every event, host and person here is invented. London is an hour behind Lagos until the last Sunday of March.
const year = new Date().getUTCFullYear() + 1;
const lastSunday = (month: number) => {
  const end = new Date(Date.UTC(year, month, 0));
  return new Date(end.getTime() - end.getUTCDay() * 86_400_000);
};
const change = lastSunday(3);
const day = (offset: number) =>
  new Date(change.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
const words = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(`${date}T12:00:00Z`),
  );
const reason = 'Decided for a browser test';
const open = async (browser: Browser, timezoneId = 'Africa/Lagos') =>
  (await browser.newContext({ timezoneId })).newPage();

async function draftEvent(team: Page, title: string, audience: string, places = '2') {
  await team.goto('/staff/education/events');
  await team.getByRole('link', { name: 'New event' }).click();
  await team.getByLabel('Title').fill(title);
  await team.getByLabel('Starts, in Lagos time').fill(`${day(-1)}T18:00`);
  await team.getByLabel('Ends, in Lagos time').fill(`${day(-1)}T19:30`);
  await team.getByLabel('Host').fill('Host Example');
  await team.getByLabel('Description').fill('An invented evening about listening.');
  await team.getByLabel('Number of places').fill(places);
  await team.getByLabel('Who can see it and register').selectOption({ label: audience });
  await team.getByRole('button', { name: 'Save the draft' }).click();
  await expect(team.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return new URL(team.url()).searchParams.get('event')!;
}
async function sendForApproval(team: Page) {
  const send = card(team, 'Send for approval');
  await send.getByLabel('Reason').fill('Ready for a browser test');
  await send.getByRole('button', { name: 'Send for approval' }).click();
  await expect(team.getByRole('heading', { name: 'Waiting for approval' })).toBeVisible();
}
async function decide(who: Page, title: string, decision: string) {
  await who.goto('/staff/events');
  const asked = card(who, title).filter({ has: who.getByLabel('Decision') });
  await asked.getByLabel('Decision').selectOption({ label: decision });
  await asked.getByLabel('Reason').fill(reason);
  await asked.getByRole('button', { name: /^Record the decision/ }).click();
  await expect(asked).toHaveCount(0);
}

test('an event goes from draft to approval, places, a new time and cancellation', async ({
  page: member,
  browser,
}) => {
  test.setTimeout(240_000);
  const team = await open(browser);
  const director = await open(browser);
  const admin = await open(browser);
  const guest = await open(browser, 'Europe/London');
  const person = await signInAs(member.request, 'member');
  await signInAs(team.request, 'education_team');
  await signInAs(director.request, 'membership_director');
  await signInAs(admin.request, 'it_admin');
  const title = `Invented evening ${letters()}`;

  // The draft, with a picture that is checked first.
  const id = await draftEvent(team, title, 'Everyone can see it and register');
  const picture = card(team, 'Picture');
  await picture.getByLabel('What the picture shows').fill('A plain invented picture');
  await picture
    .locator('input[type=file]')
    .setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: await png() });
  await picture.getByRole('button', { name: 'Add the picture' }).click();
  await expect(picture.getByText('Added. It is being checked.')).toBeVisible();
  await expect(async () => {
    await team.reload();
    await expect(team.getByText('The picture is still being checked')).toHaveCount(0);
    await expect(team.getByRole('img', { name: 'A plain invented picture' })).toBeVisible();
  }).toPass({ timeout: 30_000 });

  // Credit may not be promised.
  const draft = card(team, 'Change the draft');
  const describe = async (text: string) => {
    await draft.getByLabel('Description').fill(text);
    await draft.getByRole('button', { name: 'Save the draft' }).click();
    await expect(card(team, 'The event')).toContainText(text);
  };
  await describe('An invented evening worth 2 CCE points.');
  const send = card(team, 'Send for approval');
  await send.getByLabel('Reason').fill('Ready for a browser test');
  await send.getByRole('button', { name: 'Send for approval' }).click();
  await expect(send).toContainText('Take out the words about CCE or credit');
  await describe('An invented evening about listening.');
  await sendForApproval(team);

  // Nobody sees it before the decision.
  const address = `/events/${id}`;
  const status = async (who: Page) => (await who.request.get(address)).status();
  expect(await status(guest)).toBe(404);
  expect((await guest.request.get(`/api/event-picture/${id}`)).status()).toBe(404);
  await member.goto('/member/events');
  await expect(member.getByRole('link', { name: title })).toHaveCount(0);
  await decide(director, title, 'Approve and publish');

  // A visitor in London reads both times, and asks for a place.
  await guest.goto('/events');
  await guest.getByRole('link', { name: title }).click();
  const page = guest.getByRole('main');
  await expect(page).toContainText(`${words(day(-1))}, 18:00 to 19:30 (Lagos time)`);
  await expect(page).toContainText(/Your time \(Europe\/London\): .*, 17:00 to 18:30/);
  await expect(guest.getByRole('img', { name: 'A plain invented picture' })).toBeVisible();
  const email = `guest-${randomUUID()}@example.test`;
  await guest.getByLabel('Your name').fill('Guest Example');
  await guest.getByLabel('Email').fill(email);
  await guest.getByRole('button', { name: 'Ask for a place' }).click();
  await expect(guest.getByText('Check your email')).toBeVisible();
  const link = await linkSentTo(email);
  await guest.goto(link);
  await expect(page).toContainText('Not confirmed yet');
  await guest.getByRole('button', { name: 'Confirm my place' }).click();
  await expect(guest.getByText('You have a place')).toBeVisible();
  await expect(page).toContainText('How to join is not here yet');

  // The member takes the last place, gives it up and takes it again.
  const seat = `/member/events?event=${id}`;
  await member.goto('/member/events');
  await member.getByRole('link', { name: title }).click();
  await member.getByRole('button', { name: 'Register' }).click();
  await expect(member.getByText('You have a place')).toBeVisible();
  await guest.goto(address);
  await expect(page).toContainText('Full');
  await expect(guest.getByRole('button', { name: 'Ask for a place' })).toHaveCount(0);
  await member.getByRole('button', { name: 'Cancel my place' }).click();
  await member.getByRole('button', { name: 'Register' }).click();
  await expect(member.getByText('You have a place')).toBeVisible();

  // Only people with a place learn how to join.
  const joining = 'https://meeting.example.test/j/123';
  await team.goto(`/staff/education/events?event=${id}`);
  const details = card(team, 'Joining details');
  const saveLink = async (value: string) => {
    await details.getByLabel('Link for participants').fill(value);
    await details.getByRole('button', { name: 'Save the joining details' }).click();
  };
  await saveLink('https://meeting.example.test/s/123?zak=secret');
  await expect(details).toContainText('not the link of the host');
  await saveLink(joining);
  await expect(card(team, 'The event')).toContainText('Added');
  await expect(team.getByRole('row', { name: new RegExp(email) })).toContainText('Not a member');
  await member.goto(seat);
  await expect(member.getByRole('link', { name: 'Join the event' })).toHaveAttribute(
    'href',
    joining,
  );
  await guest.goto(link);
  await expect(guest.getByRole('link', { name: 'Join the event' })).toBeVisible();
  for (const who of [guest, director]) {
    const body = await (await who.request.get(address)).text();
    expect(body).toContain(title);
    expect(body).not.toContain(joining);
  }

  // A new time, after the clocks change in London. It stays hidden until it is approved.
  const ask = card(team, 'Ask for a change');
  await ask.getByLabel('Starts, in Lagos time').fill(`${day(1)}T18:00`);
  await ask.getByLabel('Ends, in Lagos time').fill(`${day(1)}T19:30`);
  await ask.getByLabel('Reason').fill('The host asked for another day');
  await ask.getByRole('button', { name: 'Send the change for approval' }).click();
  await expect(team.getByText('A change is waiting for approval')).toBeVisible();
  await guest.goto(address);
  await expect(page).toContainText(words(day(-1)));
  await decide(director, title, 'Approve this change');
  await guest.goto(link);
  await expect(page).toContainText(`${words(day(1))}, 18:00 to 19:30 (Lagos time)`);
  // London now shares the time of Lagos, so one time is enough.
  await expect(page).not.toContainText('Your time (');
  const subjects = async (to: string) => (await emailsTo(to)).map((mail) => mail.subject);
  for (const to of [email, person.email])
    await expect
      .poll(() => subjects(to), { timeout: 20_000 })
      .toContain('An ICF Nigeria event has a new time');

  // The super admin steps in, says why, and the Membership Director is told.
  await admin.goto('/staff/events');
  await expect(admin.getByText('You can step in while')).toBeVisible();
  const ending = card(admin, title);
  await ending.getByLabel('Reason').fill('The host is ill');
  await ending.getByLabel('Why you stand in').fill('On leave this week');
  await ending.getByRole('button', { name: /^Cancel this event/ }).click();
  await expect(card(admin, title)).toHaveCount(0);
  await director.goto('/account/messages');
  await expect(director.getByText('Someone stood in for you').first()).toBeVisible();
  for (const [who, where] of [
    [member, seat],
    [guest, link],
  ] as const) {
    await who.goto(where);
    await expect(who.getByRole('main')).toContainText(/cancelled/i);
    await expect(who.getByRole('link', { name: 'Join the event' })).toHaveCount(0);
    await expect(who.getByRole('main')).not.toContainText('The host is ill');
  }
  for (const to of [email, person.email]) {
    await expect
      .poll(() => subjects(to), { timeout: 20_000 })
      .toContain('An ICF Nigeria event is cancelled');
    for (const mail of await emailsTo(to)) {
      expect(mail.text).not.toContain(title);
      expect(mail.text).not.toContain(joining);
    }
  }
});

test('an event for members stays hidden from visitors, and its drafter cannot decide', async ({
  page: member,
  browser,
}) => {
  test.setTimeout(120_000);
  const education = await open(browser);
  const director = await open(browser);
  const visitor = await open(browser);
  await signInAs(education.request, 'education_director');
  await signInAs(director.request, 'membership_director');
  await signInAs(member.request, 'member');
  const title = `Invented circle ${letters()}`;
  const id = await draftEvent(education, title, 'Current members only');
  await sendForApproval(education);
  await education.goto('/staff/events');
  await expect(card(education, title)).toContainText('someone else must decide');
  await expect(card(education, title).getByLabel('Decision')).toHaveCount(0);

  // Returned once, changed, and approved.
  await decide(director, title, 'Return it for changes');
  await education.goto(`/staff/education/events?event=${id}`);
  await sendForApproval(education);
  await decide(director, title, 'Approve and publish');

  await visitor.goto('/events');
  await expect(visitor.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
  await expect(visitor.getByText(title)).toHaveCount(0);
  expect((await visitor.request.get(`/events/${id}`)).status()).toBe(404);
  await member.goto('/member/events');
  await expect(member.getByRole('link', { name: title })).toBeVisible();
});

test('requests from other sites, made-up links and closed events are refused', async ({
  page,
  request,
}) => {
  const ask = (origin: string, data: object, base = '') =>
    request.post(`${base}/api/events`, {
      data,
      headers: { origin, 'x-forwarded-for': `10.9.${Math.floor(Math.random() * 250)}.7` },
    });
  const own = process.env.APP_URL!;
  expect((await ask('https://evil.example.test', { action: 'confirm', token: 'x' })).status()).toBe(
    403,
  );
  expect((await ask(own, { action: 'confirm', token: 'x' })).status()).toBe(409);
  expect((await ask(own, { action: 'other' })).status()).toBe(400);
  const nobody = { action: 'ask', event: randomUUID(), name: 'Guest', email: 'g@example.test' };
  expect((await ask(own, nobody)).status()).toBe(404);
  await page.goto('/events/place?token=made-up');
  await expect(page.getByText('This link does not work')).toBeVisible();

  const closed = 'http://localhost:3211';
  expect((await ask(closed, nobody, closed)).status()).toBe(403);
  await page.goto(`${closed}/events`);
  await expect(page.getByText('Events are not open here yet')).toBeVisible();
});
