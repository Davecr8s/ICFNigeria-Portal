import { eq, or, sql } from 'drizzle-orm';
import type { Executor } from '@/platform/database/client';
import {
  account,
  emailChange,
  member,
  memberInvite,
  session,
  user,
} from '@/platform/database/schema';
import { inTermToday, standingFor } from '@/platform/permissions/standing';
import { globalStatusNow } from './rules';
import { latestFinding, openCredentials, openGlobalId, today } from './shared';

/** One record by its exact Chapter ID or email address. Null when none or several match. */
export async function findMemberForSupport(db: Executor, wanted: string) {
  const address = wanted.toLowerCase();
  const rows = await db
    .select({ id: member.id, userId: member.userId })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .where(
      or(
        sql`lower(${member.chapterId}) = ${address}`,
        sql`lower(${member.contactEmail}) = ${address}`,
        sql`lower(${user.email}) = ${address}`,
      ),
    )
    .limit(2);
  return rows.length === 1 ? rows[0]! : null;
}

/**
 * What helps with a sign-in or record problem, and nothing more: no files, minutes, money, phone, biography, reasons or
 * notes. The caller checks that somebody approved this and that the time has not run out.
 */
export async function readMemberForSupport(db: Executor, memberId: string) {
  const [row] = await db
    .select({
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
      inTerm: inTermToday,
      contactEmail: member.contactEmail,
      userId: member.userId,
      accountEmail: user.email,
      emailVerified: user.emailVerified,
      twoStep: user.twoFactorEnabled,
      hasPassword: sql<boolean>`exists (select 1 from ${account}
        where ${account.userId} = ${user.id} and ${account.providerId} = 'credential')`,
      sessions: sql<number>`(select count(*)::int from ${session}
        where ${session.userId} = ${user.id} and ${session.expiresAt} > now())`,
      invited: sql<boolean>`exists (select 1 from ${memberInvite}
        where ${memberInvite.memberId} = "member"."id" and ${memberInvite.answer} is null and ${memberInvite.expiresAt} > now())`,
      addressWaiting: sql<boolean>`exists (select 1 from ${emailChange}
        where ${emailChange.userId} = ${user.id} and ${emailChange.settledAt} is null and ${emailChange.expiresAt} > now())`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .where(eq(member.id, memberId));
  if (!row) return null;
  const { inTerm, userId, ...facts } = row;
  return {
    ...facts,
    hasAccount: userId !== null,
    standing: standingFor({ status: row.status, inTerm }),
    globalStatus: globalStatusNow(await latestFinding(db, memberId), today()),
    globalId: (await openGlobalId(db, memberId))?.globalId ?? null,
    credentials: (await openCredentials(db, memberId)).map((one) => one.credential),
  };
}
