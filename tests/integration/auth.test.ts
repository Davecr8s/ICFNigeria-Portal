import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { getAuth } from '@/platform/auth/auth';
import { getDatabase } from '@/platform/database/client';
import { account, auditEvent, session, user } from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';

const db = getDatabase();
const password = 'synthetic-password-1';
const origin = process.env.APP_URL!;

async function createUser(emailVerified: boolean) {
  const id = randomUUID();
  const email = `${id}@example.test`;
  await db.insert(user).values({ id, name: 'Synthetic', email, emailVerified });
  await db.insert(account).values({
    id: randomUUID(),
    accountId: id,
    providerId: 'credential',
    userId: id,
    password: await hashPassword(password),
  });
  return { id, email };
}
/** Each call uses its own address so that the rate limit test stays separate. */
function post(path: string, body: object, address: string) {
  return getAuth().handler(
    new Request(`${origin}/api/auth${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': address },
      body: JSON.stringify(body),
    }),
  );
}
const getSession = (cookie: string) =>
  getAuth().api.getSession({ headers: new Headers({ cookie }) });

let verified: { id: string; email: string };
beforeAll(async () => {
  verified = await createUser(true);
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

it('signs in, records it, and ends access as soon as the session is removed', async () => {
  const response = await post('/sign-in/email', { email: verified.email, password }, '10.0.0.1');
  expect(response.status).toBe(200);
  const setCookie = response.headers.get('set-cookie')!;
  expect(setCookie).toMatch(/HttpOnly/i);
  const cookie = setCookie.split(';')[0]!;
  expect((await getSession(cookie))?.user.id).toBe(verified.id);

  const events = await db.select().from(auditEvent).where(eq(auditEvent.actorId, verified.id));
  expect(events.map((event) => event.action)).toEqual(['session.created']);

  await db.delete(session).where(eq(session.userId, verified.id));
  expect(await getSession(cookie)).toBeNull();
});

it('refuses a wrong password, an unverified email and public registration', async () => {
  const wrong = { email: verified.email, password: 'wrong-password-1' };
  expect((await post('/sign-in/email', wrong, '10.0.0.2')).status).toBe(401);
  const { email } = await createUser(false);
  expect((await post('/sign-in/email', { email, password }, '10.0.0.3')).status).toBe(403);
  const registration = { name: 'X', email: 'new@example.test', password };
  expect((await post('/sign-up/email', registration, '10.0.0.4')).ok).toBe(false);
});

it('limits repeated sign-in attempts', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    const attempt = { email: verified.email, password: 'wrong-password-1' };
    statuses.push((await post('/sign-in/email', attempt, '10.0.0.5')).status);
  }
  expect(statuses).toContain(429);
});

it('queues a password reset email', async () => {
  const response = await post('/request-password-reset', { email: verified.email }, '10.0.0.6');
  expect(response.status).toBe(200);
  await expect
    .poll(async () => {
      const found = await db.execute(
        sql`select 1 from pgboss.job where name = 'email.send' and data->>'to' = ${verified.email}`,
      );
      return found.rows.length;
    })
    .toBe(1);
});
