import { generateRandomString } from 'better-auth/crypto';
import { getEnv } from '../config/env';
import type { Executor } from '../database/client';
import { verification } from '../database/schema';

/**
 * A one-time link to choose a password, written in the caller's transaction. It uses the sign-in
 * library's own reset record, so the library checks and consumes it. An integration test proves this.
 */
export async function createPasswordLink(executor: Executor, userId: string, hours: number) {
  const token = generateRandomString(32, 'a-z', 'A-Z', '0-9');
  await executor.insert(verification).values({
    id: generateRandomString(32, 'a-z', 'A-Z', '0-9'),
    identifier: `reset-password:${token}`,
    value: userId,
    expiresAt: new Date(Date.now() + hours * 3_600_000),
  });
  return `${getEnv().APP_URL}/reset-password?token=${token}`;
}
