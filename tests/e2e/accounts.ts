import { randomBytes, randomUUID } from 'node:crypto';
import { expect, type APIRequestContext } from '@playwright/test';
import { hashPassword } from 'better-auth/crypto';
import { getDatabase } from '../../src/platform/database/client';
import {
  account,
  chapterStatusChange,
  member,
  membershipTerm,
  roleAssignment,
  user,
} from '../../src/platform/database/schema';
import { totp } from '../totp';
import type { Role } from '../../src/platform/permissions/roles';

/** Letters only, so that a test can check that a page holds no figures. */
export const letters = () =>
  [...randomBytes(8)].map((byte) => String.fromCharCode(65 + (byte % 26))).join('');

/** An invented member record. An active one has a term that covers today. */
export async function createRecord(
  name: string,
  { userId, pending = false }: { userId?: string; pending?: boolean } = {},
) {
  return getDatabase().transaction(async (tx) => {
    const [row] = await tx
      .insert(member)
      .values({ fullName: name, userId, chapterId: pending ? null : `T-${letters()}` })
      .returning();
    const memberId = row!.id;
    const toStatus = pending ? 'pending' : 'active';
    await tx.insert(chapterStatusChange).values({ memberId, toStatus, reason: 'Browser test' });
    const day = (offset: number) =>
      new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    if (!pending)
      await tx
        .insert(membershipTerm)
        .values({ memberId, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
    return row!;
  });
}

/** A fresh invented account in the test database, so that tests never share a sign-in. */
export async function createAccount(role: Role, name = `Synthetic ${role}`) {
  if (!new URL(process.env.DATABASE_URL!).pathname.endsWith('_test'))
    throw new Error('Browser test accounts belong in a database whose name ends in _test');
  const id = randomUUID();
  const email = `e2e-${id}@example.test`;
  const password = await hashPassword(process.env.SEED_PASSWORD!);
  await getDatabase().transaction(async (tx) => {
    await tx.insert(user).values({ id, name, email, emailVerified: true });
    await tx
      .insert(account)
      .values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password });
    await tx.insert(roleAssignment).values({ userId: id, role, grantReason: 'Browser test' });
  });
  // Without a record the member area shows almost nothing.
  if (role === 'member') await createRecord(name, { userId: id });
  return { id, email, name };
}

/**
 * Signs in through the real endpoints. Staff and Board also set up real two-step verification.
 * That setup uses the current code, so a test that needs another code takes the next one.
 */
export async function signInAs(request: APIRequestContext, role: Role, name?: string) {
  const password = process.env.SEED_PASSWORD!;
  // Each sign-in has its own address, so the sign-in limit stays on and is not reached.
  const address = `10.${randomBytes(3).join('.')}`;
  const headers = { origin: process.env.APP_URL!, 'x-forwarded-for': address };
  const post = async (path: string, data: object) => {
    const response = await request.post(`/api/auth${path}`, { data, headers });
    expect(response.status(), `${role} ${path}`).toBe(200);
    return response.json();
  };
  const person = await createAccount(role, name);
  await post('/sign-in/email', { email: person.email, password });
  if (role === 'applicant' || role === 'member') return { ...person, uri: '' };
  const { totpURI } = await post('/two-factor/enable', { password });
  await post('/two-factor/verify-totp', { code: totp(totpURI) });
  return { ...person, uri: totpURI as string };
}
