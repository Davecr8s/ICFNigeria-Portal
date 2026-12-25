import { describe, expect, it, vi } from 'vitest';
import { eventsLink } from '@/app/events/events-link';
import { timeRange } from '@/app/format';
import {
  fromLagosInput,
  joiningLink,
  mentionsCredit,
  mentionsHostAccess,
  toLagosInput,
} from '@/modules/education/shared';
import { createGuestLink, createGuestToken, readGuestToken } from '@/platform/auth/links';
import { messageKinds } from '@/platform/messages/kinds';
import { renderMessage } from '@/platform/messages/render';

vi.mock('@/platform/config/env', () => ({
  getEnv: () => ({ AUTH_SECRET: 's'.repeat(40), APP_URL: 'http://localhost:3000' }),
}));

const at = (iso: string) => new Date(iso);

describe('the time of an event', () => {
  it('is typed in Lagos and kept in UTC, also around midnight', () => {
    expect(fromLagosInput('2027-03-01T18:00')?.toISOString()).toBe('2027-03-01T17:00:00.000Z');
    expect(fromLagosInput('2027-01-01T00:30')?.toISOString()).toBe('2026-12-31T23:30:00.000Z');
    for (const text of ['2027-07-01T09:15', '2028-02-29T23:59', '2027-12-31T00:00'])
      expect(toLagosInput(fromLagosInput(text)!)).toBe(text);
  });

  it.each([
    '2027-02-30T10:00',
    '2027-02-29T10:00',
    '2027-13-01T10:00',
    '2027-01-01',
    '',
    'soon',
    '1027-01-01T10:00',
  ])('refuses %j, which is not a day and time', (text) => expect(fromLagosInput(text)).toBeNull());

  it('shows the right hour elsewhere before and after the clocks change', () => {
    // London is level with Lagos in summer and one hour behind in winter. The clocks change on 28 March 2027.
    const winter = [at('2027-03-27T17:00Z'), at('2027-03-27T18:00Z')] as const;
    const summer = [at('2027-03-28T17:00Z'), at('2027-03-28T18:00Z')] as const;
    expect(timeRange(...winter, 'Africa/Lagos')).toBe('Saturday 27 March 2027, 18:00 to 19:00');
    expect(timeRange(...winter, 'Europe/London')).toBe('Saturday 27 March 2027, 17:00 to 18:00');
    expect(timeRange(...summer, 'Africa/Lagos')).toBe('Sunday 28 March 2027, 18:00 to 19:00');
    expect(timeRange(...summer, 'Europe/London')).toBe('Sunday 28 March 2027, 18:00 to 19:00');
  });

  it('names both days when an event passes midnight there', () => {
    const late = [at('2027-03-01T22:30Z'), at('2027-03-02T00:00Z')] as const;
    expect(timeRange(...late, 'Africa/Lagos')).toBe(
      'Monday 1 March 2027, 23:30 to Tuesday 2 March 2027, 01:00',
    );
    expect(timeRange(...late, 'America/New_York')).toBe('Monday 1 March 2027, 17:30 to 19:00');
    expect(timeRange(...late, 'Asia/Tokyo')).toBe('Tuesday 2 March 2027, 07:30 to 09:00');
  });
});

describe('learning credit', () => {
  it.each([
    'Earn 2 CCEs',
    'cce approved',
    'C.C.E. points',
    'CCEU available',
    'Continuing Coach Education for everyone',
    'Gives 1.5 credit hours',
    'counts as units towards your renewal',
    'Core Competency credits',
    'Resource Development hours',
  ])('is noticed in %j', (text) => expect(mentionsCredit(null, text)).toBe(true));
  it.each([
    'Success in coaching',
    'No credit card needed',
    'Accelerate your practice',
    'A unit of work',
  ])('is not seen in %j', (text) => expect(mentionsCredit(text)).toBe(false));
});

describe('joining details', () => {
  it('take the link of a participant', () => {
    const link = 'https://zoom.example.test/j/123?pwd=abc';
    expect(joiningLink(link)).toBe(link);
  });
  it.each([
    'http://zoom.example.test/j/123',
    'javascript:alert(1)',
    'https://user:secret@zoom.example.test/j/123',
    'https://zoom.example.test/s/123?zak=abc',
    'https://zoom.example.test/j/123?zak=abc',
    'https://zoom.example.test/start/123',
    'not a link',
    `https://zoom.example.test/${'a'.repeat(1000)}`,
  ])('refuse %j', (link) => expect(joiningLink(link)).toBeNull());
  it('refuse a host key in the note', () => {
    expect(mentionsHostAccess('Host key: 123456')).toBe(true);
    expect(mentionsHostAccess('Zoom sign-in password is x')).toBe(true);
    expect(mentionsHostAccess('Your host is Ada. The passcode is in the link.')).toBe(false);
  });
});

describe('the private link of a guest', () => {
  const [ada, bayo] = [
    '0b0e8c1a-9a43-4f0e-9a35-0a2f3a9d1f01',
    '0b0e8c1a-9a43-4f0e-9a35-0a2f3a9d1f02',
  ];
  it('opens one place only, and cannot be made up', () => {
    const token = createGuestToken(ada!);
    expect(readGuestToken(token)).toBe(ada);
    const signature = token.split('.')[1];
    for (const wrong of [
      `${bayo}.${signature}`,
      ada,
      `${ada}.`,
      `${token}x`,
      `${ada}.${'A'.repeat(43)}`,
      '',
      null,
      7,
      ['a'],
      'x'.repeat(200),
    ])
      expect(readGuestToken(wrong)).toBeNull();
  });
  it('is in the message to a guest, which does not speak of an account', () => {
    const { text } = renderMessage(messageKinds['event.registered'], createGuestLink(ada!), true);
    expect(text).toContain('/events/place?token=');
    expect(text).not.toContain('your account');
  });
});

it('leads to events only once they are open, or to the address ICF Nigeria gave', () => {
  expect(eventsLink({ EVENTS_MODE: 'closed' } as never)).toBeUndefined();
  expect(eventsLink({ EVENTS_MODE: 'open' } as never)).toBe('/events');
  expect(eventsLink({ EVENTS_MODE: 'open', EVENTS_URL: 'https://x.example.test' } as never)).toBe(
    'https://x.example.test',
  );
});
