import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { recordAudit } from '@/platform/audit/record';
import { getDatabase } from '@/platform/database/client';
import { auditEvent, roleAssignment, user } from '@/platform/database/schema';
import { enqueue, stopSender } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const userId = randomUUID();

/** The PostgreSQL message, which Drizzle wraps as the cause. */
async function failure(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    const { cause, message } = error as Error;
    return cause instanceof Error ? cause.message : message;
  }
  throw new Error('Expected the database to refuse this');
}

beforeAll(async () => {
  await owner.connect();
  await db.insert(user).values({ id: userId, name: 'Synthetic', email: `${userId}@example.test` });
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
});

describe('audit history', () => {
  const entry = { actorId: null, action: 'test.recorded', targetType: 'test', targetId: '1' };

  it('can be added to but not changed by the app', async () => {
    await recordAudit(db, entry);
    expect(await failure(db.update(auditEvent).set({ action: 'x' }))).toContain(
      'permission denied',
    );
    expect(await failure(db.delete(auditEvent))).toContain('permission denied');
    expect(await failure(db.execute(sql`truncate audit_event`))).toContain('permission denied');
  });

  it('cannot be changed by the owner role either', async () => {
    await recordAudit(db, entry);
    for (const statement of [
      `update audit_event set action = 'x'`,
      `delete from audit_event`,
      `truncate audit_event`,
    ])
      expect(await failure(owner.query(statement))).toContain('append-only');
  });
});

describe('app database role', () => {
  it('cannot change the schema or delete role history', async () => {
    expect(await failure(db.execute(sql`create table sneaky (id int)`))).toContain(
      'permission denied',
    );
    expect(await failure(db.delete(roleAssignment))).toContain('permission denied');
  });
});

describe('role assignments', () => {
  it('count only while in force, and stop as soon as they are revoked', async () => {
    const day = 24 * 60 * 60 * 1000;
    const grantReason = 'test';
    await db.insert(roleAssignment).values([
      { userId, role: 'member', grantReason },
      { userId, role: 'secretary', grantReason, startsAt: new Date(Date.now() + day) },
      {
        userId,
        role: 'president',
        grantReason,
        startsAt: new Date(Date.now() - 2 * day),
        endsAt: new Date(Date.now() - day),
      },
    ]);
    expect(await getActiveRoles(db, userId)).toEqual(['member']);
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokeReason: 'test' })
      .where(eq(roleAssignment.userId, userId));
    expect(await getActiveRoles(db, userId)).toEqual([]);
  });

  it('reject duplicates, unknown roles and revocation without a reason', async () => {
    const values = { userId, role: 'member' as const, grantReason: 'test' };
    await db.insert(roleAssignment).values(values);
    expect(await failure(db.insert(roleAssignment).values(values))).toContain('one_open');
    expect(
      await failure(db.insert(roleAssignment).values({ ...values, role: 'root' as 'member' })),
    ).toContain('known_role');
    expect(
      await failure(
        db
          .update(roleAssignment)
          .set({ revokedAt: new Date(), revokeReason: null })
          .where(and(eq(roleAssignment.userId, userId), isNull(roleAssignment.revokedAt))),
      ),
    ).toContain('revoke_reason');
  });
});

describe('job queue', () => {
  const job = { fileId: randomUUID() };
  const exists = async (id: string) =>
    (await db.execute(sql`select 1 from pgboss.job where id = ${id}`)).rows.length === 1;

  it('commits jobs with the transaction and drops them on rollback', async () => {
    const kept = await db.transaction((tx) => enqueue(tx, 'file.erase', job));
    let dropped: string | false = '';
    await expect(
      db.transaction(async (tx) => {
        dropped = await enqueue(tx, 'file.erase', job);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect(await exists(String(kept))).toBe(true);
    expect(dropped).toBeTruthy();
    expect(await exists(String(dropped))).toBe(false);
  });

  it('refuses a malformed payload', async () => {
    await expect(enqueue(db, 'file.erase', { fileId: 'not-an-id' })).rejects.toThrow();
  });

  it('queues a job once for each key', async () => {
    const key = randomUUID();
    expect(await enqueue(db, 'file.erase', job, key)).toBe(key);
    expect(await enqueue(db, 'file.erase', job, key)).toBe(false);
  });

  it('keeps imports and documents closed, and adds nothing to the old email queue', async () => {
    await expect(enqueue(db, 'import.run', { importId: randomUUID() })).rejects.toThrow('not open');
    await expect(enqueue(db, 'document.create', { documentId: randomUUID() })).rejects.toThrow(
      'not open',
    );
    const old = { to: 'a@example.test', subject: 'Hello', text: 'Hi' };
    await expect(enqueue(db, 'email.send', old)).rejects.toThrow('not open');
  });
});
