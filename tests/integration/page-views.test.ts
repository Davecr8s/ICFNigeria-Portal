import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/page-view/route';
import { countPageView, getPageViews } from '@/modules/website';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { pageView } from '@/platform/database/schema';
import { roles } from '@/platform/permissions/roles';
import { publicPages } from '@/website/search/search';
import { actorWith } from '../actor';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

// Dashboard step A5.2: the count of page views. No total can be deleted, so each test has an address of its own.
const db = getDatabase();
const origin = 'http://localhost:3000';
const admin = actorWith(['it_admin']);
beforeEach(() => void (settings.current = { PAGE_VIEWS_MODE: 'open', APP_URL: origin }));
afterAll(() => db.$client.end());

const address = () => `/shop/item-${randomBytes(6).toString('hex')}`;
const view = (page: string, more: object = {}) => ({
  ...{ page, device: 'phone', source: 'direct' },
  ...more,
});
const count = (input: unknown, ...known: string[]) =>
  countPageView(db, input, async () => new Map(known.map((page) => [page, 'Title'])));
const rowsOf = (page: string) => db.select().from(pageView).where(eq(pageView.page, page));
const daysAgo = (days: number) =>
  sql<string>`(now() at time zone 'Africa/Lagos')::date - ${days}::int`;
const add = (page: string, days: number, views: number, more: object = {}) =>
  db.insert(pageView).values({
    ...{ page, day: daysAgo(days), views, device: 'phone' as const, source: 'direct' as const },
    ...more,
  });

describe('counting', () => {
  it('adds up one total for each day, page, device and source, and keeps nothing else', async () => {
    const page = address();
    await Promise.all(Array.from({ length: 20 }, () => count(view(page), page)));
    await count(view(page, { device: 'computer', source: 'search' }), page);
    const rows = await rowsOf(page);
    expect(rows.map(({ device, source, views }) => [device, source, views]).sort()).toEqual([
      ['computer', 'search', 1],
      ['phone', 'direct', 20],
    ]);
    expect(Object.keys(rows[0]!).sort()).toEqual(['day', 'device', 'page', 'source', 'views']);
  });

  it('refuses pages that do not exist, private addresses and anything more than it needs', async () => {
    const page = address();
    expect(await count(view(page))).toBe(false);
    for (const input of [
      null,
      'text',
      [],
      {},
      view(page, { device: 'watch' }),
      view(page, { source: 'https://example.test/' }),
      view(page, { name: 'Ada Example' }),
      view(page, { views: 100 }),
      view(`${page}?email=ada@example.test`),
    ])
      expect(await count(input, page), JSON.stringify(input)).toBe(false);
    for (const secret of ['/member', '/sign-in', '/activate', '/events/place', '/admin/dashboard'])
      expect(await count(view(secret), secret)).toBe(false);
    expect(await rowsOf(page)).toEqual([]);
  });

  it('counts nothing while it is closed', async () => {
    const page = address();
    settings.current = { ...settings.current, PAGE_VIEWS_MODE: 'closed' };
    expect(await count(view(page), page)).toBe(false);
    expect(await rowsOf(page)).toEqual([]);
    expect(await getPageViews(db, admin, { days: 7 })).toBeNull();
  });

  it('knows the pages of the website by their titles', async () => {
    const pages = await publicPages();
    expect(pages.get('/')).toBe('Home');
    expect(pages.get('/about')).toBe('About ICF Nigeria');
    expect(
      [...pages.keys()].filter((path) => /sign-in|activate|password|#|^http/.test(path)),
    ).toEqual([]);
  });
});

describe('the address that browsers send to', () => {
  const agent = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140';
  const total = async (page: string) =>
    (await rowsOf(page)).reduce((all, { views }) => all + views, 0);
  const send = async (body: string, headers: Record<string, string> = {}, status = 204) => {
    const response = await POST(
      new Request(`${origin}/api/page-view`, {
        method: 'POST',
        headers: {
          ...{ origin, 'user-agent': agent, 'content-length': String(body.length) },
          'x-forwarded-for': `10.${[...randomBytes(3)].join('.')}`,
          ...headers,
        },
        body,
      }),
    );
    expect(response.status).toBe(status);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await response.text()).toBe('');
  };

  it('counts a real page, and answers the same to everything else', async () => {
    const body = JSON.stringify(view('/faqs'));
    const before = await total('/faqs');
    await send(body);
    expect(await total('/faqs')).toBe(before + 1);
    await send(body, { origin: 'https://example.test' }, 403);
    for (const robot of [
      'Googlebot/2.1',
      'Mozilla/5.0 HeadlessChrome/140',
      'facebookexternalhit/1.1',
    ])
      await send(body, { 'user-agent': robot });
    await send(body, { 'content-length': '513' });
    await send(body, { 'content-length': '' });
    await send('{');
    expect(await total('/faqs')).toBe(before + 1);
    const invented = address();
    await send(JSON.stringify(view(invented)));
    expect(await total(invented)).toBe(0);
  });

  it('never looks at a cookie, which some browsers send all the same', async () => {
    const reads: string[] = [];
    const get = Headers.prototype.get;
    const spy = vi.spyOn(Headers.prototype, 'get').mockImplementation(function (
      this: Headers,
      name: string,
    ) {
      reads.push(name.toLowerCase());
      return get.call(this, name);
    });
    const before = await total('/faqs');
    await send(JSON.stringify(view('/faqs')), { cookie: 'icf.session_token=a' });
    spy.mockRestore();
    expect(await total('/faqs')).toBe(before + 1);
    expect(reads).toContain('origin');
    expect(reads).not.toContain('cookie');
    const route = readFileSync('src/app/api/page-view/route.ts', 'utf8');
    expect(route).not.toMatch(/next\/headers|cookies\(|auth\/access/);
  });

  it('stops counting one network that asks too often', async () => {
    const body = JSON.stringify(view('/gallery'));
    const before = await total('/gallery');
    const from = { 'x-forwarded-for': `10.${[...randomBytes(3)].join('.')}` };
    for (let index = 0; index < 125; index++) await send(body, from);
    expect(await total('/gallery')).toBe(before + 120);
  });
});

describe('the totals', () => {
  it('are for the super admin only, with two-step verification', async () => {
    const others = roles.filter((role) => role !== 'it_admin').map((role) => actorWith([role]));
    for (const actor of [...others, { ...admin, mfaVerified: false }])
      await expect(getPageViews(db, actor, { days: 7 }), actor.roles[0]).rejects.toEqual(
        expect.objectContaining({ code: 'not_allowed' }),
      );
  });

  it('add up for a period and compare it with the one before', async () => {
    const page = address();
    await add(page, 0, 5);
    await add(page, 6, 2, { device: 'computer', source: 'search' });
    await add(page, 7, 30);
    await add(page, 13, 1);
    await add(page, 14, 1000);
    const seven = (await getPageViews(db, admin, { days: 7, page }))!;
    expect(seven).toMatchObject({ total: 7, earlier: 31 });
    expect(seven.days).toHaveLength(7);
    expect([seven.days[0]!.views, seven.days[1]!.views, seven.days[6]!.views]).toEqual([2, 0, 5]);
    expect(seven.devices).toEqual([
      { kind: 'phone', views: 5 },
      { kind: 'computer', views: 2 },
    ]);
    expect(seven.sources.map(({ views }) => views)).toEqual([2, 0, 0, 5, 0]);
    expect((await getPageViews(db, admin, { days: 30, page }))!.total).toBe(1038);

    const all = (await getPageViews(db, admin, { days: 7 }))!;
    expect(all.pages.find((one) => one.page === page)).toEqual({ page, views: 7 });
    const listed = all.pages.map(({ views }) => views);
    expect(listed).toEqual([...listed].sort((one, other) => other - one));
  });

  it('say which days were not counted, instead of nought', async () => {
    const { days, since, earlier } = (await getPageViews(db, admin, { days: 90 }))!;
    const first = days.findIndex(({ day }) => day >= since!);
    for (const [index, { views }] of days.entries())
      if (index < first) expect(views).toBeNull();
      else expect(views).not.toBeNull();
    // Nobody counted 180 days ago.
    expect(earlier).toBeNull();
  });

  it('cannot be deleted or moved to another page in the database', async () => {
    const page = address();
    await add(page, 0, 1);
    const mine = eq(pageView.page, page);
    await expect(db.delete(pageView).where(mine)).rejects.toThrow();
    await expect(db.update(pageView).set({ page: '/' }).where(mine)).rejects.toThrow();
    await expect(db.update(pageView).set({ views: 0 }).where(mine)).rejects.toThrow();
    await expect(add('/A name', 0, 1)).rejects.toThrow();
  });
});
