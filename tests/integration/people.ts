import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, desc, eq } from 'drizzle-orm';
import { getAuth } from '@/platform/auth/auth';
import { getDatabase } from '@/platform/database/client';
import {
  account,
  auditEvent,
  notification,
  roleAssignment,
  session,
  user,
} from '@/platform/database/schema';
import { createDelivery } from '@/platform/messages/deliver';
import type { Role } from '@/platform/permissions/roles';
import { totp } from '../totp';

export const password = 'synthetic-password-1';
const origin = process.env.APP_URL!;
const db = getDatabase();
let hash: Promise<string> | undefined;

/** An invented account with the roles given. */
export async function createPerson(...roles: Role[]) {
  const id = randomUUID();
  const email = `${id}@example.test`;
  hash ??= hashPassword(password);
  await db
    .insert(user)
    .values({ id, name: `Synthetic ${id.slice(0, 4)}`, email, emailVerified: true });
  await db.insert(account).values({
    id: randomUUID(),
    accountId: id,
    providerId: 'credential',
    userId: id,
    password: await hash,
  });
  for (const role of roles)
    await db.insert(roleAssignment).values({ userId: id, role, grantReason: 'test' });
  return { id, email };
}

/** One browser: it keeps cookies and has its own network address. */
export function browser() {
  const jar = new Map<string, string>();
  const address = `10.${randomBytes(3).join('.')}`;
  const headers = () =>
    new Headers({
      origin,
      'content-type': 'application/json',
      'x-forwarded-for': address,
      cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
    });
  return {
    headers,
    async post(path: string, body: object = {}) {
      const response = await getAuth().handler(
        new Request(`${origin}/api/auth${path}`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(body),
        }),
      );
      for (const cookie of response.headers.getSetCookie()) {
        const [pair] = cookie.split(';');
        const at = pair!.indexOf('=');
        if (/max-age=0/i.test(cookie)) jar.delete(pair!.slice(0, at));
        else jar.set(pair!.slice(0, at), pair!.slice(at + 1));
      }
      return { status: response.status, body: await response.json().catch(() => null) };
    },
    session: () => getAuth().api.getSession({ headers: headers() }),
  };
}
export type Browser = ReturnType<typeof browser>;

export async function signIn(email: string, client = browser()) {
  const response = await client.post('/sign-in/email', { email, password });
  if (response.status !== 200) throw new Error(`Sign-in returned ${response.status}`);
  return client;
}

/** Signs in and switches two-step verification on. */
export async function enrol(email: string) {
  const client = await signIn(email);
  const { body } = await client.post('/two-factor/enable', { password });
  const code = totp(body.totpURI);
  const verified = await client.post('/two-factor/verify-totp', { code });
  if (verified.status !== 200) throw new Error(`Setup returned ${verified.status}`);
  return { client, uri: body.totpURI as string, code, backupCodes: body.backupCodes as string[] };
}

export const actionsAbout = async (userId: string) =>
  (
    await db
      .select({ action: auditEvent.action })
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, 'user'), eq(auditEvent.targetId, userId)))
      .orderBy(desc(auditEvent.id))
  ).map((row) => row.action);

export const sessionsOf = (userId: string) =>
  db.select().from(session).where(eq(session.userId, userId));

const delivered = new Map<string, string>();

/** Delivers the person's newest email to memory, as the worker would, and returns its words. */
export async function lastEmailTo(address: string, kind?: string): Promise<string> {
  const [newest] = await db
    .select({ id: notification.id })
    .from(notification)
    .innerJoin(user, eq(user.id, notification.recipientUserId))
    .where(
      and(
        eq(user.email, address),
        eq(notification.byEmail, true),
        kind ? eq(notification.kind, kind) : undefined,
      ),
    )
    .orderBy(desc(notification.createdAt))
    .limit(1);
  if (!newest) return '';
  if (!delivered.has(newest.id))
    await createDelivery(db, {
      send: async (message) => void delivered.set(newest.id, message.text),
    })({ notificationId: newest.id });
  return delivered.get(newest.id) ?? '';
}
