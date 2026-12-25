import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { Executor } from '@/platform/database/client';
import {
  affiliationClaim,
  application,
  applicationVersion,
  globalStatusCheck,
  member,
  memberMerge,
} from '@/platform/database/schema';
import type { TierStatus } from './fee-rules';

export type EvidenceHold =
  'global_unknown' | 'global_claimed' | 'global_unclear' | 'global_out_of_date';

export type Evidence =
  | { hold: EvidenceHold }
  | { hold: null; status: TierStatus; checkId: string | null; applicationId: string | null };

/**
 * What is known about a member's ICF Global status, from reviewed evidence only. Without a finding, one thing
 * still counts: an approved application that says the person is not a member of ICF Global.
 */
export async function readEvidence(db: Executor, memberId: string, on: string): Promise<Evidence> {
  const [finding] = await db
    .select()
    .from(globalStatusCheck)
    .where(eq(globalStatusCheck.memberId, memberId))
    .orderBy(desc(globalStatusCheck.recordedAt))
    .limit(1);
  if (finding) {
    const { status, validUntil, id } = finding;
    if (status === 'claimed') return { hold: 'global_claimed' };
    // Evidence without an end date is not plain, so it is never read as valid.
    if (status === 'unclear' || (status === 'valid' && !validUntil))
      return { hold: 'global_unclear' };
    // It may have been renewed since. Someone must look again before it decides a price.
    if (status === 'valid' && validUntil! < on) return { hold: 'global_out_of_date' };
    return { hold: null, status, checkId: id, applicationId: null };
  }
  if (
    await db.$count(
      affiliationClaim,
      and(eq(affiliationClaim.memberId, memberId), isNotNull(affiliationClaim.globalId)),
    )
  )
    return { hold: 'global_claimed' };
  const approved = await approvedApplication(db, memberId);
  return approved?.globalMember === 'no'
    ? { hold: null, status: 'not_claimed', checkId: null, applicationId: approved.id }
    : { hold: 'global_unknown' };
}

/** The application that made this record, with what its last version says about ICF Global. */
export async function approvedApplication(db: Executor, memberId: string) {
  const [found] = await db
    .select({
      id: application.id,
      reference: application.reference,
      globalMember: sql<string | null>`(select ${applicationVersion.answers}->>'globalMember'
        from ${applicationVersion} where ${applicationVersion.applicationId} = "application"."id"
        order by ${applicationVersion.version} desc limit 1)`,
    })
    .from(application)
    .where(and(eq(application.memberId, memberId), eq(application.status, 'approved')))
    .limit(1);
  return found ?? null;
}

export const wasJoined = async (db: Executor, memberId: string) =>
  (await db.$count(memberMerge, eq(memberMerge.duplicateMemberId, memberId))) > 0;

export type MemberRow = typeof member.$inferSelect;
