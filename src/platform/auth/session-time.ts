import { and, eq, gt, sql } from 'drizzle-orm';
import { getDatabase } from '../database/client';
import { session } from '../database/schema';
import { idleMinutes, longestSessionHours, warningSeconds } from './session-rules';

/** `expires_at` holds the end of the idle time, so every session check refuses it once that passes. */
export const idleEnd = (startedAt: Date, now = Date.now()) =>
  new Date(
    Math.min(now + idleMinutes * 60_000, startedAt.getTime() + longestSessionHours * 3_600_000),
  );

export interface SessionTime {
  secondsLeft: number;
  /** False once the longest session length decides the end. */
  canExtend: boolean;
}

/** Reads the time left. Only `active` extends it, so checking the time never keeps a session open. */
export async function sessionTime(sessionId: string, active: boolean): Promise<SessionTime | null> {
  const db = getDatabase();
  const open = and(eq(session.id, sessionId), gt(session.expiresAt, sql`now()`));
  const [current] = await db.select().from(session).where(open);
  if (!current) return null;
  const now = Date.now();
  const extended = idleEnd(current.createdAt, now);
  let { expiresAt } = current;
  if (active && extended > expiresAt) {
    const [updated] = await db
      .update(session)
      .set({ expiresAt: extended })
      .where(open)
      .returning({ expiresAt: session.expiresAt });
    if (!updated) return null;
    expiresAt = updated.expiresAt;
  }
  return {
    secondsLeft: Math.max(Math.floor((expiresAt.getTime() - now) / 1000), 0),
    canExtend: extended.getTime() - now > warningSeconds * 1000,
  };
}
