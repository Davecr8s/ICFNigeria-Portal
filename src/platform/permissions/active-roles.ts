import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Executor, Transaction } from '../database/client';
import { roleAssignment } from '../database/schema';
import type { Role } from './roles';

/** Roles in force now. Read on every request, so revocation takes effect immediately. */
export async function getActiveRoles(executor: Executor, userId: string): Promise<Role[]> {
  const rows = await executor
    .select({ role: roleAssignment.role })
    .from(roleAssignment)
    .where(
      and(
        eq(roleAssignment.userId, userId),
        isNull(roleAssignment.revokedAt),
        lte(roleAssignment.startsAt, sql`now()`),
        or(isNull(roleAssignment.endsAt), gt(roleAssignment.endsAt, sql`now()`)),
      ),
    );
  return rows.map((row) => row.role);
}

/** Everyone who holds a role now. */
export async function holdersOf(executor: Executor, role: Role): Promise<string[]> {
  const rows = await executor
    .selectDistinct({ id: roleAssignment.userId })
    .from(roleAssignment)
    .where(
      and(
        eq(roleAssignment.role, role),
        isNull(roleAssignment.revokedAt),
        lte(roleAssignment.startsAt, sql`now()`),
        or(isNull(roleAssignment.endsAt), gt(roleAssignment.endsAt, sql`now()`)),
      ),
    );
  return rows.map((row) => row.id);
}

/** Changes to roles follow each other. Taken first in a transaction, before any other lock. */
export const lockRoles = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(72419002)`);
/**
 * Keeps roles as they are until this transaction ends, for work that gives something to a person because of their
 * role. Without it, a case could go to somebody who is leaving at that very moment.
 */
export const holdRoles = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock_shared(72419002)`);
