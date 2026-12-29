import { randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/(website)/search/results/route';
import {
  decideEvent,
  decideList,
  getEvent,
  listCertificates,
  listWaitingLists,
  saveEvent,
  submitEvent,
  toLagosInput,
} from '@/modules/education';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  eventJoining,
  invoice,
  member,
  memberProfile,
  minutes,
  payer,
  rateLimit,
  supportRequest,
  user,
  websiteVersion,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { searchWebsite } from '@/website/search/search';
import { actorWith } from '../actor';
import { approvedDesign } from '../approved-design';
import { approvedRule } from '../approved-rule';
import { attendedEvent, sendAttended } from '../attended-event';
import { readyApplicant, rowOf } from './applicants';
import { browser, createPerson, password } from './people';

// Website step W03: private records never come out of the public search. Everything here is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});
const db = getDatabase();
const open = {
  EVENTS_MODE: 'open',
  ATTENDANCE_MODE: 'open',
  ELIGIBILITY_MODE: 'open',
  CERTIFICATES_MODE: 'open',
  ZOOM_MODE: 'disabled',
} as const;
beforeEach(() => {
  settings.current = open;
});
afterAll(async () => {
  vi.restoreAllMocks();
  await stopSender();
  await db.$client.end();
});

/** A word that stands nowhere else, in letters, so that nothing can be found by chance. */
const word = () =>
  `q${[...randomBytes(12)].map((byte) => String.fromCharCode(97 + (byte % 26))).join('')}`;
const day = 86_400_000;
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
let team: Actor;
let director: Actor;
let rule: string;
let design: string;
beforeAll(async () => {
  settings.current = open;
  team = await as('education_team');
  director = await as('membership_director');
  rule = await approvedRule(db, team, director);
  design = await approvedDesign(db, team, director);
});
const ask = (query: string, headers = new Headers()) => {
  if (!headers.has('x-forwarded-for'))
    headers.set('x-forwarded-for', `10.${randomBytes(3).join('.')}`);
  return GET(
    new Request(`${process.env.APP_URL}/search/results?q=${encodeURIComponent(query)}`, {
      headers,
    }),
  );
};

const why = 'A good reason';
const details = (more: object = {}) => ({
  title: `Invented ${word()}`,
  description: `About ${word()}.`,
  hostName: `Host ${word()}`,
  startsAt: toLagosInput(new Date(Date.now() + 2 * day)),
  endsAt: toLagosInput(new Date(Date.now() + 3 * day)),
  capacity: '5',
  audience: 'public_and_guests',
  ...more,
});
/** Through the real steps: the database refuses an event that skips one. */
async function newEvent(upTo: 'draft' | 'waiting' | 'published', more: object = {}) {
  const given = details(more);
  const id = await saveEvent(db, team, given);
  if (upTo !== 'draft') await submitEvent(db, team, { event: id, reason: why });
  if (upTo === 'published') await decide(id);
  return { ...given, id };
}
const decide = async (id: string) =>
  decideEvent(db, director, {
    event: id,
    request: (await getEvent(db, director, id))!.request!.id,
    decision: 'approved',
    reason: why,
  });

describe('public events in search', () => {
  it('are found by title, words and host, and only while /events shows them', async () => {
    const shown = await newEvent('published');
    for (const part of [shown.title, shown.description, shown.hostName]) {
      const found = await searchWebsite(part);
      expect(found, part).toMatchObject({
        total: 1,
        results: [{ title: shown.title, href: `/events/${shown.id}`, category: 'Events' }],
      });
    }
    settings.current = { EVENTS_MODE: 'closed' };
    expect(await searchWebsite(shown.title)).toEqual({ results: [], total: 0 });
  });

  it('never include drafts, events for members, or how to join them', async () => {
    const hidden = [
      await newEvent('draft'),
      await newEvent('waiting'),
      await newEvent('published', { audience: 'members' }),
    ];
    for (const { title, description, hostName, id } of hidden)
      for (const part of [title, description, hostName, id])
        expect(await searchWebsite(part), part).toEqual({ results: [], total: 0 });
    const open = await newEvent('published');
    const link = word();
    await db.insert(eventJoining).values({
      eventId: open.id,
      link: `https://zoom.example.test/${link}`,
      updatedBy: team.userId,
    });
    expect(await searchWebsite(link)).toEqual({ results: [], total: 0 });
    expect(JSON.stringify(await searchWebsite(open.title))).not.toMatch(/zoom|capacity|taken/i);
  });
});

/** One invented record of each private kind. Returns the words that only it holds. */
async function privateRecords() {
  const secret: Record<string, string> = {};
  const say = (kind: string) => (secret[kind] = word());
  const staff = team.userId;
  const account = word();
  secret['account name'] = `${account}name`;
  secret['account email'] = `${account}@example.test`;
  const userId = randomUUID();
  await db.insert(user).values({
    id: userId,
    name: secret['account name'],
    email: secret['account email'],
    emailVerified: true,
  });
  const [person] = await db
    .insert(member)
    .values({ fullName: say('member name'), userId, chapterId: `T-${say('Chapter ID')}` })
    .returning();
  await db
    .insert(memberProfile)
    .values({ memberId: person!.id, city: say('member city'), biography: say('biography') });
  const applicant = await readyApplicant({ fullName: `Person ${say('name of an applicant')}` });
  secret.application = (await rowOf(applicant.id)).reference;
  const [paying] = await db
    .insert(payer)
    .values({ kind: 'organisation', name: say('payer') })
    .returning();
  await db.insert(invoice).values({
    reference: say('invoice'),
    memberId: person!.id,
    payerId: paying!.id,
    currency: 'NGN',
    totalMinor: 100n,
  });
  await db.insert(minutes).values({
    reference: say('minutes number'),
    meetingTitle: say('Board minutes'),
    meetingOn: '2026-01-05',
    createdBy: staff,
  });
  await db.insert(supportRequest).values({
    category: 'payments',
    fullName: say('support name'),
    email: `${word()}@example.test`,
    subject: say('support subject'),
    message: say('support message'),
  });
  await db.insert(auditEvent).values({
    action: 'test.search',
    targetType: 'test',
    targetId: say('audit'),
    actorId: staff,
  });
  const { eventId } = await attendedEvent(
    db,
    { team, director, rule },
    [{ name: say('attendee'), minutes: 60 }],
    `Invented ${say('past event')}`,
  );
  await sendAttended(db, team, eventId, { design });
  const list = (await listWaitingLists(db, director)).find((one) => one.eventId === eventId)!;
  await decideList(db, director, {
    request: list.request.id,
    decision: 'approved',
    reason: why,
  });
  const [paper] = await listCertificates(db, team, eventId);
  secret['certificate number'] = paper!.number;
  return secret;
}

describe('private records', () => {
  it('give no result, no count and no hint, to a visitor, a member or an administrator', async () => {
    const secret = await privateRecords();
    expect(Object.keys(secret).length).toBeGreaterThan(17);
    const askers = new Map([['visitor', new Headers()]]);
    for (const role of ['member', 'it_admin', 'president'] as const) {
      const who = browser();
      const { email } = await createPerson(role);
      const signedIn = await who.post('/sign-in/email', { email, password });
      expect(signedIn.status, role).toBe(200);
      askers.set(role, who.headers());
    }
    const bodyFor = async (query: string, headers: Headers) => (await ask(query, headers)).text();
    for (const [who, headers] of askers) {
      for (const [kind, words] of Object.entries(secret))
        for (const query of [words, words.slice(0, 8)])
          expect(await bodyFor(query, headers), `${kind} for ${who}`).toBe(
            '{"results":[],"total":0}',
          );
      // What everybody finds is the same to the letter.
      for (const query of ['member', 'payments'])
        expect(await bodyFor(query, headers), who).toBe(await bodyFor(query, new Headers()));
    }
  });

  it('are never even asked for: the database sees only questions about events and published words', async () => {
    let asked: string[] = [];
    const real = db.$client.query.bind(db.$client);
    const spy = vi.spyOn(db.$client, 'query').mockImplementation(((
      question: { text: string },
      ...rest: []
    ) => {
      asked.push(question.text);
      return real(question as never, ...rest);
    }) as never);
    const search = async (query: string) =>
      (await ask(query, new Headers({ cookie: 'better-auth.session_token=x' }))).text();
    const publishSomething = () =>
      db.insert(websiteVersion).values({
        page: `other:${randomUUID()}`,
        version: 1,
        words: { secret: 'x' },
        publishedBy: team.userId,
      });
    // Whatever was published last is read first, so that the four after it only ask whether there is more.
    await publishSomething();
    await search('member');
    asked = [];
    for (const query of ['member', 'invoice', 'president', 'certificate']) await search(query);
    expect(asked).toHaveLength(8);
    const isWords = (text: string) => text.includes('website_');
    const count = 'select count(*) as count from "website_version";';
    expect(asked.filter(isWords)).toEqual([count, count, count, count]);
    const events = asked.filter((text) => !isWords(text));

    // After a publication everything is read once. The page, its number and its words, when an article or album was
    // published first, and whether it was taken off. Never a draft, a note or who published it.
    await publishSomething();
    asked = [];
    await search('member');
    spy.mockRestore();
    const newest = 'order by "website_version"."page", "website_version"."version" desc';
    const pieces = `select distinct on ("website_version"."page") "page", "version", "words", "words" = '{}', min("created_at") over (partition by "page") from "website_version" where "website_version"."page" like $1 ${newest}`;
    expect(asked.filter((text) => isWords(text) && !text.startsWith('insert')).sort()).toEqual(
      [
        count,
        `select distinct on ("website_version"."page") "page", "version", "words" from "website_version" where "website_version"."page" not like $1 ${newest}`,
        pieces,
        pieces,
      ].sort(),
    );
    events.push(...asked.filter((text) => !isWords(text)));
    expect(events).toHaveLength(5);
    for (const text of events) {
      const tables = [...text.matchAll(/\b(?:from|join|into|update)\s+"?(\w+)"?/gi)].map(
        ([, name]) => name!,
      );
      expect([...new Set(tables)].sort()).toEqual(['event', 'registration']);
      expect(text).not.toMatch(/full_name|email|join_url/);
      expect(text).toContain('"visibility" in');
    }
  });

  it('leave no trace of a search', async () => {
    const count = async () => Promise.all([rateLimit, auditEvent].map((table) => db.$count(table)));
    const before = await count();
    await ask('member');
    expect(await count()).toEqual(before);
  });
});

describe('the address of the results', () => {
  it('refuses empty, long and too many requests, and is never stored', async () => {
    const good = await ask('membership');
    expect(good.status).toBe(200);
    expect(good.headers.get('cache-control')).toBe('no-store');
    for (const query of ['', ' ', 'a', '??', 'a'.repeat(101)])
      expect((await ask(query)).status, query).toBe(400);
    const busy = new Headers({ 'x-forwarded-for': '10.1.2.3' });
    const all = await Promise.all(Array.from({ length: 125 }, () => ask('??', busy)));
    expect(all.filter(({ status }) => status === 429)).toHaveLength(5);
    expect((await ask('membership')).status).toBe(200);
  });

  it('fails openly when events cannot be read', async () => {
    const spy = vi.spyOn(db.$client, 'query').mockImplementation((() => {
      throw new Error('down');
    }) as never);
    await expect(ask('membership')).rejects.toThrow();
    spy.mockRestore();
    await db.execute(sql`select 1`);
  });
});
