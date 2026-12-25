import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Executor } from '../database/client';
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
