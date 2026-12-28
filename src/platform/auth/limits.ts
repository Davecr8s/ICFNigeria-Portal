import { createHmac, randomUUID } from 'node:crypto';
import { eq, like, lt, sql } from 'drizzle-orm';
import { getEnv } from '../config/env';
import type { Executor } from '../database/client';
import { rateLimit } from '../database/schema';

const minute = 60;

/**
 * Limits per account, on top of the sign-in library's limits per network address. The product lead
 * set three wrong passwords. A block lasts the full time from the last attempt that was allowed.
 */
export const limits = {
  signIn: { max: 3, seconds: 15 * minute },
  code: { max: 10, seconds: 15 * minute },
  password: { max: 3, seconds: 15 * minute },
  email: { max: 5, seconds: 60 * minute },
  join: { max: 10, seconds: 60 * minute },
  activate: { max: 10, seconds: 60 * minute },
  askSupport: { max: 5, seconds: 60 * minute },
  askContact: { max: 5, seconds: 60 * minute },
  newApplication: { max: 3, seconds: 12 * 60 * minute },
  saveApplication: { max: 120, seconds: 60 * minute },
  changeEmail: { max: 3, seconds: 60 * minute },
  openEmailLink: { max: 20, seconds: 60 * minute },
  saveProfile: { max: 60, seconds: 60 * minute },
  searchDirectory: { max: 60, seconds: 60 * minute },
  openDirectoryEntry: { max: 60, seconds: 60 * minute },
  askPrivacy: { max: 10, seconds: 60 * minute },
  saveRequest: { max: 20, seconds: 60 * minute },
  eventPlace: { max: 30, seconds: 60 * minute },
  guestEmail: { max: 3, seconds: 60 * minute },
  guestNetwork: { max: 20, seconds: 60 * minute },
  guestLink: { max: 60, seconds: 60 * minute },
  /** Zoom takes three requests a day for one person and session. */
  zoomRegister: { max: 3, seconds: 24 * 60 * minute },
  upload: { max: 30, seconds: 60 * minute },
  usedCode: { max: 1, seconds: 2 * minute },
  refusal: { max: 1, seconds: minute },
} as const;
type Limit = keyof typeof limits;

/** Hides the address or code, so that the limits table holds no personal data. */
const nameOf = (limit: Limit, subject: string) =>
  `portal:${limit}:${createHmac('sha256', getEnv().AUTH_SECRET).update(subject.trim().toLowerCase()).digest('hex')}`;

/** Counts one attempt in a single step, so parallel requests cannot slip past. */
export async function withinLimit(
  executor: Executor,
  limit: Limit,
  subject: string,
): Promise<boolean> {
  const { max, seconds } = limits[limit];
  const now = Date.now();
  const expired = sql`${rateLimit.lastRequest} <= ${now - seconds * 1000}`;
  const [row] = await executor
    .insert(rateLimit)
    .values({ id: randomUUID(), key: nameOf(limit, subject), count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} or ${rateLimit.count} + 1 = ${max} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return row!.count <= max;
}

export async function clearLimit(executor: Executor, limit: Limit, subject: string) {
  await executor.delete(rateLimit).where(eq(rateLimit.key, nameOf(limit, subject)));
}

/** No window is longer than a day, so older rows are only clutter. */
export async function removeOldLimits(executor: Executor) {
  await executor
    .delete(rateLimit)
    .where(
      sql`${like(rateLimit.key, 'portal:%')} and ${lt(rateLimit.lastRequest, Date.now() - 86_400_000)}`,
    );
}
