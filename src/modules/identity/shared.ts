import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Executor, Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  globalStatusCheck,
  member,
  memberMerge,
  roleAssignment,
  verifiedCredential,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { IdentityError } from './errors';

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new IdentityError('not_allowed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new IdentityError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(1000);

export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

/** One change of identity at a time, so that two decisions cannot cross each other. */
export const lockIdentity = (tx: Transaction) =>
  tx.execute(sql`select pg_advisory_xact_lock(72419006)`);

export const audit = (
  db: Executor,
  actorId: string | null,
  memberId: string,
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) => recordAudit(db, { actorId, action, targetType: 'member', targetId: memberId, ...more });

export type MemberRow = typeof member.$inferSelect;

export async function lockMember(tx: Transaction, id: string): Promise<MemberRow> {
  const [row] = await tx.select().from(member).where(eq(member.id, id)).for('update');
  if (!row) throw new IdentityError('not_found');
  return row;
}

export const openGlobalId = async (db: Executor, memberId: string) =>
  (
    await db
      .select()
      .from(verifiedGlobalId)
      .where(and(eq(verifiedGlobalId.memberId, memberId), isNull(verifiedGlobalId.endedAt)))
  )[0];
export const openCredentials = (db: Executor, memberId: string) =>
  db
    .select()
    .from(verifiedCredential)
    .where(and(eq(verifiedCredential.memberId, memberId), isNull(verifiedCredential.endedAt)));
export const latestFinding = async (db: Executor, memberId: string) =>
  (
    await db
      .select()
      .from(globalStatusCheck)
      .where(eq(globalStatusCheck.memberId, memberId))
      .orderBy(desc(globalStatusCheck.recordedAt))
      .limit(1)
  )[0];
export const claimsOf = (db: Executor, memberId: string) =>
  db.select().from(affiliationClaim).where(eq(affiliationClaim.memberId, memberId));

/** Both directions: what this record was joined to, and what was joined to it. */
export async function mergesOf(db: Executor, memberId: string) {
  const kept = alias(member, 'kept');
  const duplicate = alias(member, 'duplicate');
  const rows = await db
    .select({
      keptId: memberMerge.memberId,
      duplicateId: memberMerge.duplicateMemberId,
      keptName: kept.fullName,
      duplicateName: duplicate.fullName,
      at: memberMerge.mergedAt,
    })
    .from(memberMerge)
    .innerJoin(kept, eq(kept.id, memberMerge.memberId))
    .innerJoin(duplicate, eq(duplicate.id, memberMerge.duplicateMemberId))
    .where(or(eq(memberMerge.memberId, memberId), eq(memberMerge.duplicateMemberId, memberId)));
  return {
    joinedTo: rows.find((row) => row.duplicateId === memberId) ?? null,
    joinedHere: rows.filter((row) => row.keptId === memberId),
  };
}

/** Everyone who holds a role now. */
export async function holdersOf(db: Executor, role: Role): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: roleAssignment.userId })
    .from(roleAssignment)
    .where(
      and(
        inArray(roleAssignment.role, [role]),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.startsAt} <= now() and (${roleAssignment.endsAt} is null or ${roleAssignment.endsAt} > now())`,
      ),
    );
  return rows.map((row) => row.id);
}

/** Opens the member area. What it shows depends on the Chapter status, which is read on every request. */
export async function giveMemberRole(
  tx: Transaction,
  actorId: string | null,
  userId: string,
  why: string,
) {
  if ((await getActiveRoles(tx, userId)).includes('member')) return;
  await tx
    .insert(roleAssignment)
    .values({
      userId,
      role: 'member',
      grantedBy: actorId === userId ? null : actorId,
      grantReason: why,
    })
    .onConflictDoNothing();
  await recordAudit(tx, {
    actorId,
    action: 'role.granted',
    targetType: 'user',
    targetId: userId,
    reason: why,
    metadata: { role: 'member' },
  });
}

export const isUniqueViolation = (error: unknown) =>
  (error as { cause?: { code?: string } }).cause?.code === '23505';
