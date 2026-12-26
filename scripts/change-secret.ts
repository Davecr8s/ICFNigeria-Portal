/**
 * Changes AUTH_SECRET. The keys for sign-in codes and the backup codes are stored encrypted with it, so replacing the
 * setting alone would lock out everyone who uses two-step verification.
 *
 *   1. Stop the portal and the worker.
 *   2. With the old AUTH_SECRET in the settings and the new one in NEW_AUTH_SECRET, run this once.
 *   3. Put the new one in AUTH_SECRET, remove NEW_AUTH_SECRET, and start again.
 */
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';
import { recordAudit } from '../src/platform/audit/record';
import { getEnv, parseEnv } from '../src/platform/config/env';
import { assertOwnDatabase } from '../src/platform/config/startup';
import { getDatabase, type Database } from '../src/platform/database/client';
import { session, twoFactor } from '../src/platform/database/schema';

export async function changeSecret(db: Database, old: string, next: string) {
  if (old === next) throw new Error('The new secret is the same as the old one');
  return db.transaction(async (tx) => {
    // Another program would go on with the old secret and write what nobody can read later.
    const others = await tx.execute<{ n: number }>(sql`
      select count(*)::int as n from pg_stat_activity
      where datname = current_database() and usename = current_user and pid <> pg_backend_pid()`);
    if (others.rows[0]!.n) throw new Error('Stop the portal and the worker first');
    await tx.execute(sql`lock table two_factor in share row exclusive mode`);
    const rows = await tx.select().from(twoFactor);
    const again = async (value: string) => {
      const plain = await symmetricDecrypt({ key: old, data: value }).catch(() => {
        throw new Error(
          'A stored code does not open with the present AUTH_SECRET. Nothing was changed',
        );
      });
      return symmetricEncrypt({ key: next, data: plain });
    };
    for (const row of rows)
      await tx
        .update(twoFactor)
        .set({ secret: await again(row.secret), backupCodes: await again(row.backupCodes) })
        .where(eq(twoFactor.id, row.id));
    // Their cookies were signed with the old secret and would no longer open anything.
    const ended = await tx.delete(session).returning({ id: session.id });
    await recordAudit(tx, {
      actorId: null,
      action: 'secret.changed',
      targetType: 'setting',
      targetId: 'AUTH_SECRET',
      metadata: { people: rows.length, sessions: ended.length },
    });
    return { people: rows.length, sessions: ended.length };
  });
}

/** The command. Tests use the function above. */
export async function run() {
  const env = getEnv();
  const { AUTH_SECRET: next } = parseEnv({
    ...process.env,
    AUTH_SECRET: process.env.NEW_AUTH_SECRET ?? '',
  });
  const db = getDatabase();
  try {
    await assertOwnDatabase(db, env.APP_ENV);
    const { people, sessions } = await changeSecret(db, env.AUTH_SECRET, next);
    console.log(`${people} people keep their codes. ${sessions} browsers were signed out.`);
    console.log('Now put the new secret in AUTH_SECRET, remove NEW_AUTH_SECRET, and start again.');
  } finally {
    await db.$client.end();
  }
}
