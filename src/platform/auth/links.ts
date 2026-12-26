import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { generateRandomString } from 'better-auth/crypto';
import { and, eq, like, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '../config/env';
import type { Executor } from '../database/client';
import { verification } from '../database/schema';

/** How the sign-in library names a link to choose a password. */
export const libraryPrefix = 'reset-password:';
/**
 * What is stored of such a link: a fingerprint, so a copy of the database opens no account. It starts differently on
 * purpose. The library also looks for the plain name, and a stored fingerprint must never work as a link.
 */
const storedPrefix = 'reset-link:';
export const storedLink = (name: string) =>
  `${storedPrefix}${createHash('sha256').update(name.slice(libraryPrefix.length)).digest('base64url')}`;
/** Every unused link of one person. */
export const linksOf = (userId: string): SQL =>
  and(eq(verification.value, userId), like(verification.identifier, 'reset-%'))!;

/**
 * A one-time link to choose a password, written in the caller's transaction. It uses the sign-in
 * library's own reset record, so the library checks and consumes it. An integration test proves this.
 */
export async function createPasswordLink(executor: Executor, userId: string, hours: number) {
  const token = generateRandomString(32, 'a-z', 'A-Z', '0-9');
  await executor.insert(verification).values({
    id: generateRandomString(32, 'a-z', 'A-Z', '0-9'),
    identifier: storedLink(`${libraryPrefix}${token}`),
    value: userId,
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  });
  return `${getEnv().APP_URL}/reset-password?token=${token}`;
}

const guestSignature = (guestId: string) =>
  createHmac('sha256', getEnv().AUTH_SECRET).update(`event-guest:${guestId}`).digest('base64url');

/**
 * Opens one guest's own place on one event, and nothing else. Never stored: it is made again for each message, so a
 * copy of the database does not hold working links.
 */
export const createGuestToken = (guestId: string) => `${guestId}.${guestSignature(guestId)}`;
/** The guest that a link belongs to, or null when it was not made here. */
export function readGuestToken(token: unknown): string | null {
  if (typeof token !== 'string' || token.length > 100) return null;
  const [id = '', given = ''] = token.split('.');
  if (!z.uuid().safeParse(id).success) return null;
  const expected = Buffer.from(guestSignature(id));
  const actual = Buffer.from(given);
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? id : null;
}
export const createGuestLink = (guestId: string) =>
  `${getEnv().APP_URL}/events/place?token=${createGuestToken(guestId)}`;
