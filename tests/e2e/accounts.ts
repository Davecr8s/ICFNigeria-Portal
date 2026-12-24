import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import { getDatabase } from '../../src/platform/database/client';
import { account, roleAssignment, user } from '../../src/platform/database/schema';
import type { Role } from '../../src/platform/permissions/roles';

/** A fresh invented account in the test database, so that tests never share a sign-in. */
async function createAccount(role: Role) {
  if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test'))
    throw new Error('Browser test accounts belong in a database whose name ends in _test');
  const id = randomUUID();
  const email = `e2e-${id}@example.test`;
  const password = await hashPassword(process.env.SEED_PASSWORD!);
  await getDatabase().transaction(async (tx) => {
    await tx.insert(user).values({ id, name: `Synthetic ${role}`, email, emailVerified: true });
    await tx
      .insert(account)
      .values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password });
    await tx.insert(roleAssignment).values({ userId: id, role, grantReason: 'Browser test' });
  });
  return email;
}

/** A standard time-based code (RFC 6238), as an authenticator app would make it. */
function totp(uri: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const secret = new URL(uri).searchParams.get('secret')!.replace(/=+$/, '');
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest.at(-1)! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Signs in through the real endpoints. Staff and Board also set up real two-step verification. */
export async function signInAs(request: APIRequestContext, role: Role) {
  const password = process.env.SEED_PASSWORD!;
  // Each sign-in has its own address, so the sign-in limit stays on and is not reached.
  const address = `10.${randomBytes(3).join('.')}`;
  const headers = { origin: process.env.APP_URL!, 'x-forwarded-for': address };
  const post = async (path: string, data: object) => {
    const response = await request.post(`/api/auth${path}`, { data, headers });
    expect(response.status(), `${role} ${path}`).toBe(200);
    return response.json();
  };
  await post('/sign-in/email', { email: await createAccount(role), password });
  if (role === 'applicant' || role === 'member') return;
  const { totpURI } = await post('/two-factor/enable', { password });
  await post('/two-factor/verify-totp', { code: totp(totpURI) });
}
