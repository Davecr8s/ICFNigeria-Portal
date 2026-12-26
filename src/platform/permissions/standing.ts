import { eq, sql } from 'drizzle-orm';
import type { Executor } from '../database/client';
import { member } from '../database/schema';
import { decideOwn, type Actor, type Decision, type Permission } from './policy';

/**
 * What a person's Chapter status opens. Read on every request, so a suspension works at once.
 * - current: active, inside a term
 * - waiting: pending, lapsed, or active without a term today
 * - ended: suspended or closed
 * - none: no member record
 */
export type Standing = 'current' | 'waiting' | 'ended' | 'none';

export function standingFor(
  row: { status: (typeof member.$inferSelect)['chapterStatus']; inTerm: boolean } | undefined,
): Standing {
  if (!row) return 'none';
  if (row.status === 'suspended' || row.status === 'closed') return 'ended';
  return row.status === 'active' && row.inTerm ? 'current' : 'waiting';
}

/**
 * A term covers today in Lagos. Written with table names, because the query builder drops them from a
 * column when a query reads one table, and the inner table has an `id` too.
 */
export const inTermToday = sql<boolean>`exists (select 1 from membership_term t
  where t.member_id = "member"."id" and (now() at time zone 'Africa/Lagos')::date
  between t.starts_on and coalesce(t.ended_early_on, t.ends_on))`;

export async function getStanding(db: Executor, userId: string): Promise<Standing> {
  const [row] = await db
    .select({ status: member.chapterStatus, inTerm: inTermToday })
    .from(member)
    .where(eq(member.userId, userId));
  return standingFor(row);
}

/** DRAFT until ICF Nigeria answers D03 and D28. A permission that is not listed does not depend on the status. */
export const standingNeeded: Partial<Record<Permission, readonly Standing[]>> = {
  'own_profile:view': ['current', 'waiting', 'ended'],
  'own_profile:edit': ['current', 'waiting'],
  'own_profile:request': ['current', 'waiting', 'ended'],
  'own_receipt:view': ['current', 'waiting', 'ended'],
  'own_invoice:view': ['current', 'waiting'],
  'own_ledger:view': ['current', 'waiting'],
  'own_payment:start': ['current', 'waiting'],
  'own_renewal:confirm': ['current', 'waiting'],
  'own_registration:view': ['current'],
  'own_registration:change': ['current'],
  'own_certificate:view': ['current'],
  'directory:view': ['current'],
  'member_resource:view': ['current'],
};

/** The owner of a record, who must also have a Chapter status that opens it. */
export async function decideOwnInStanding(
  db: Executor,
  actor: Actor | null,
  permission: Permission,
  ownerId: string | null,
): Promise<Decision> {
  const decision = decideOwn(actor, permission, ownerId);
  const needed = standingNeeded[permission];
  if (decision !== 'allowed' || !needed) return decision;
  return needed.includes(await getStanding(db, actor!.userId)) ? 'allowed' : 'denied';
}

/** The account that owns a member record. The history of a joined record belongs to the record that was kept. */
export const memberOwner = sql<string | null>`coalesce("member"."user_id", (select kept.user_id
  from member_merge joined join "member" kept on kept.id = joined.member_id
  where joined.duplicate_member_id = "member"."id"))`;
