import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { Executor } from '../database/client';
import { delegation } from '../database/schema';
import { getActiveRoles } from './active-roles';
import { grants, permissions, type Permission } from './policy';

/** Counts only while the giver still holds the permission through a role, so it cannot be passed on. */
export async function getDelegatedPermissions(
  executor: Executor,
  userId: string,
): Promise<Permission[]> {
  const rows = await executor
    .select({ from: delegation.fromUserId, permission: delegation.permission })
    .from(delegation)
    .where(
      and(
        eq(delegation.toUserId, userId),
        isNull(delegation.revokedAt),
        lte(delegation.startsAt, sql`now()`),
        gt(delegation.endsAt, sql`now()`),
      ),
    );
  const active: Permission[] = [];
  for (const row of rows) {
    const permission = permissions.find((known) => known === row.permission);
    if (!permission) continue;
    const held = await getActiveRoles(executor, row.from);
    if (held.some((role) => grants[role].includes(permission))) active.push(permission);
  }
  return active;
}
