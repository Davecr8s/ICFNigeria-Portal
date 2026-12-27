import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { cutOff } from '@/modules/governance/access-commands';
import { createPasswordLink } from '@/platform/auth/links';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import * as schema from '@/platform/database/schema';
import { actorWith } from '../actor';
import { browser, createPerson, password, signIn } from './people';

// Step P34. Each test failed before the finding with its number in docs/security-review-p34.md was corrected.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const real = await original<typeof import('@/platform/config/env')>();
  return { ...real, getEnv: () => ({ ...real.getEnv(), ...settings.current }) };
});
const signedIn = vi.hoisted(() => ({ actor: null as unknown }));
vi.mock('@/platform/auth/access', () => ({
  getActor: async () => signedIn.actor,
  auditRefusal: async () => undefined,
}));
afterEach(() => {
  settings.current = {};
  signedIn.actor = null;
});

const db = getDatabase();
const origin = process.env.APP_URL!;
const { verification } = schema;
let last = 0;
const visitor = () => `198.51.${100 + Math.floor((last += 1) / 250)}.${last % 250}`;

const { POST: join } = await import('@/app/api/join/route');
const ask = async (forwarded: string) =>
  (
    await join(
      new Request(`${origin}/api/join`, {
        method: 'POST',
        body: '{"email":"x"}',
        headers: { origin, 'content-length': '13', 'x-forwarded-for': forwarded },
      }),
    )
  ).status;
const askValid = async (forwarded: string) => {
  const body = JSON.stringify({
    name: 'Ada Example',
    email: `${crypto.randomUUID()}@example.test`,
  });
  const answer = await join(
    new Request(`${origin}/api/join`, {
      method: 'POST',
      body,
      headers: { origin, 'content-length': String(body.length), 'x-forwarded-for': forwarded },
    }),
  );
  return answer.status;
};

describe('the network address of a visitor (P34-01)', () => {
  it('is not taken from what the visitor claims', async () => {
    settings.current = { APPLICATIONS_MODE: 'open', TRUSTED_PROXIES: ['10.0.0.0/8'] };
    const real = visitor();
    const answers: number[] = [];
    // The host adds the real address at the end of whatever the visitor sent.
    for (let count = 0; count < 12; count += 1)
      answers.push(await askValid(`${visitor()}, ${real}, 10.0.0.2`));
    expect(answers.slice(0, 10)).toEqual(Array(10).fill(200));
    expect(answers.slice(10)).toEqual([429, 429]);
    // Somebody else is not held up by it.
    expect(await askValid(`${visitor()}, 10.0.0.2`)).toBe(200);
    expect(await ask(`${visitor()}, 10.0.0.2`)).toBe(400);
  });
});

describe('unused links to choose a password (P34-04)', () => {
  it('cannot be read from a copy of the database', async () => {
    const person = await createPerson('member');
    const link = await createPasswordLink(db, person.id, 1);
    const token = new URL(link).searchParams.get('token')!;
    const rows = await db.select().from(verification).where(eq(verification.value, person.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.identifier.includes(token)).toBe(false);
    // What is stored does not work as a link either, in whole or in part.
    const stored = rows[0]!.identifier;
    for (const guess of [stored, stored.split(':').at(-1)!, stored.split(':').slice(1).join(':')])
      expect(
        (await browser().post('/reset-password', { token: guess, newPassword: 'x'.repeat(14) }))
          .status,
      ).toBe(400);
    const newPassword = 'another-synthetic-password';
    expect((await browser().post('/reset-password', { token, newPassword })).status).toBe(200);
    expect((await browser().post('/reset-password', { token, newPassword })).status).toBe(400);
  });

  it('are cancelled together with somebody’s access', async () => {
    const person = await createPerson('member');
    const officer = await createPerson('secretary');
    const token = new URL(await createPasswordLink(db, person.id, 1)).searchParams.get('token')!;
    await db.transaction((tx) => cutOff(tx, person.id, officer.id));
    expect(await db.$count(verification, eq(verification.value, person.id))).toBe(0);
    expect(
      (await browser().post('/reset-password', { token, newPassword: 'y'.repeat(14) })).status,
    ).toBe(400);
    expect((await signIn(person.email)).headers().get('cookie')).toContain('session');
  });

  it('made before this rule still work once, and are cancelled in the same way', async () => {
    const old = async () => {
      const person = await createPerson('member');
      const token = crypto.randomUUID().replaceAll('-', '');
      await db.insert(verification).values({
        id: crypto.randomUUID(),
        identifier: `reset-password:${token}`,
        value: person.id,
        expiresAt: new Date(Date.now() + 60_000),
      });
      return {
        person,
        use: () => browser().post('/reset-password', { token, newPassword: 'z'.repeat(14) }),
      };
    };
    const kept = await old();
    expect((await kept.use()).status).toBe(200);
    expect((await kept.use()).status).toBe(400);
    const cancelled = await old();
    const officer = await createPerson('secretary');
    await db.transaction((tx) => cutOff(tx, cancelled.person.id, officer.id));
    expect((await cancelled.use()).status).toBe(400);
  });

  it('leave nothing readable when a person asks for one', async () => {
    const person = await createPerson('member');
    await browser().post('/request-password-reset', { email: person.email });
    const rows = await db.select().from(verification).where(eq(verification.value, person.id));
    for (const row of rows) expect(row.identifier).not.toMatch(/^reset-password:/);
  });
});

describe('the database login of the running portal (P34-03)', () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_MIGRATION_URL, max: 1 });
  afterAll(() => pool.end());

  it('must be the limited one', async () => {
    const { assertLimitedLogin } = await import('@/platform/config/startup');
    await expect(assertLimitedLogin(db)).resolves.toBeUndefined();
    await expect(assertLimitedLogin(drizzle(pool, { schema }))).rejects.toThrow('too many rights');
  });
});

describe('very large requests (P34-07)', () => {
  const huge = 'x'.repeat(2 * 1024 * 1024);
  const routes = [
    'decision-register',
    'education-reports',
    'finance-reports',
    'imports',
    'member-list',
    'renewals',
  ];
  it('are refused by every export before they are read', async () => {
    signedIn.actor = actorWith([
      'president',
      'secretary',
      'finance_director',
      'membership_director',
      'education_director',
    ]);
    for (const route of routes) {
      const { POST } = await import(`@/app/api/${route}/route.ts`);
      const request = new Request(`${origin}/api/${route}`, {
        method: 'POST',
        body: `reason=${huge}`,
        headers: {
          origin,
          'content-type': 'application/x-www-form-urlencoded',
          'content-length': String(huge.length + 7),
        },
      });
      const read = vi.spyOn(request, 'formData');
      await POST(request);
      expect(read, route).not.toHaveBeenCalled();
    }
  });

  it('are refused by the sign-in addresses, also without a length', async () => {
    const { POST } = await import('@/app/api/auth/[...all]/route');
    const send = (headers: Record<string, string>) =>
      POST(
        new Request(`${origin}/api/auth/sign-in/email`, {
          method: 'POST',
          body: JSON.stringify({ email: 'nobody@example.test', password: huge }),
          headers: { origin, 'content-type': 'application/json', ...headers },
        }),
      );
    expect((await send({ 'content-length': String(huge.length) })).status).toBe(413);
    expect((await send({ 'transfer-encoding': 'chunked' })).status).toBe(413);
  });

  it('do not stand in the way of a normal sign-in', async () => {
    const person = await createPerson('member');
    const { POST } = await import('@/app/api/auth/[...all]/route');
    const body = JSON.stringify({ email: person.email, password });
    const answer = await POST(
      new Request(`${origin}/api/auth/sign-in/email`, {
        method: 'POST',
        body,
        headers: {
          origin,
          'content-type': 'application/json',
          'content-length': String(body.length),
          'x-forwarded-for': visitor(),
        },
      }),
    );
    expect(answer.status).toBe(200);
  });
});

describe('cookies on a server (SEC-04)', () => {
  it('travel over encrypted connections only, and scripts cannot read them', async () => {
    const person = await createPerson('member');
    settings.current = { APP_URL: 'https://portal.invalid' };
    vi.resetModules();
    const { getAuth } = await import('@/platform/auth/auth');
    const answer = await getAuth().handler(
      new Request('https://portal.invalid/api/auth/sign-in/email', {
        method: 'POST',
        body: JSON.stringify({ email: person.email, password }),
        headers: { origin: 'https://portal.invalid', 'content-type': 'application/json' },
      }),
    );
    expect(answer.status).toBe(200);
    const cookies = answer.headers.getSetCookie();
    expect(cookies.length).toBeGreaterThan(0);
    for (const cookie of cookies) expect(cookie).toMatch(/^__Secure-.*(?=.*Secure)(?=.*HttpOnly)/);
  });
});
