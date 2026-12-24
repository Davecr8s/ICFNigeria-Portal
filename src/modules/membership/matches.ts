import { and, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Transaction } from '@/platform/database/client';
import {
  affiliationClaim,
  application,
  applicationMatch,
  member,
  memberMerge,
  memberProfile,
  user,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { readLinkedIn, readPhone, type Answers } from './fields';

export interface Known {
  names: readonly (string | null | undefined)[];
  emails: readonly (string | null | undefined)[];
  phone?: string | null;
  linkedin?: string | null;
  globalIds: readonly (string | null | undefined)[];
}

/** Ignores accents, capitals, punctuation and the order of the names. */
export const nameKey = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');

const shared = (a: Known['names'], b: Known['names'], keyOf: (value: string) => string) => {
  const keys = new Set(a.flatMap((value) => (value ? [keyOf(value)] : [])).filter(Boolean));
  return b.some((value) => value && keys.has(keyOf(value)));
};

/** What two people have in common. A reason to look, never proof that they are the same person. */
export function compare(one: Known, other: Known): string[] {
  const exact = (value: string) => value.trim().toLowerCase();
  const number = (value: string) => readPhone(value) ?? '';
  const profile = (value: string) => readLinkedIn(value) ?? '';
  return [
    ...(shared(one.globalIds, other.globalIds, exact) ? ['global_id'] : []),
    ...(shared(one.emails, other.emails, exact) ? ['email'] : []),
    ...(shared([one.phone], [other.phone], number) ? ['phone'] : []),
    ...(shared([one.linkedin], [other.linkedin], profile) ? ['linkedin'] : []),
    ...(shared(one.names, other.names, nameKey) ? ['name'] : []),
  ];
}

const known = (answers: Answers, email: string): Known => ({
  names: [answers.fullName, ...(answers.otherNames ?? '').split(/[,;]/)],
  emails: [email],
  phone: answers.phone,
  linkedin: answers.linkedin,
  globalIds: [answers.globalId],
});

/** Notes people who may be the same as this applicant, for Membership to look at. Changes nobody's record. */
export async function recordMatches(
  tx: Transaction,
  target: { id: string; applicantUserId: string; email: string; answers: Answers },
): Promise<number> {
  const applicant = known(target.answers, target.email);
  const members = await tx
    .select({
      id: member.id,
      name: member.fullName,
      email: member.contactEmail,
      accountEmail: user.email,
      phone: memberProfile.phone,
      linkedin: memberProfile.linkedinUrl,
      verified: verifiedGlobalId.globalId,
      claimed: sql<
        (string | null)[] | null
      >`(select array_agg(${affiliationClaim.globalId}) from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id})`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .leftJoin(
      verifiedGlobalId,
      and(eq(verifiedGlobalId.memberId, member.id), isNull(verifiedGlobalId.endedAt)),
    )
    // A joined record is history. The record that was kept has its details.
    .leftJoin(memberMerge, eq(memberMerge.duplicateMemberId, member.id))
    .where(isNull(memberMerge.duplicateMemberId));
  const others = await tx
    .select({ id: application.id, answers: application.answers, email: user.email })
    .from(application)
    .innerJoin(user, eq(user.id, application.applicantUserId))
    .where(
      and(
        ne(application.applicantUserId, target.applicantUserId),
        inArray(application.status, ['submitted', 'information_requested', 'approved', 'declined']),
      ),
    );

  const found = [
    ...members.map((row) => ({
      memberId: row.id,
      reasons: compare(applicant, {
        names: [row.name],
        emails: [row.email, row.accountEmail],
        phone: row.phone,
        linkedin: row.linkedin,
        globalIds: [row.verified, ...(row.claimed ?? [])],
      }),
    })),
    ...others.map((row) => ({
      otherApplicationId: row.id,
      reasons: compare(applicant, known(row.answers, row.email)),
    })),
  ].filter(({ reasons }) => reasons.length > 0);
  // A reply is compared again. What was already noted is not noted twice.
  const noted = await tx
    .select()
    .from(applicationMatch)
    .where(eq(applicationMatch.applicationId, target.id));
  const keyOf = (match: {
    memberId?: string | null;
    otherApplicationId?: string | null;
    reasons: string[];
  }) => [match.memberId ?? match.otherApplicationId, ...match.reasons].join();
  const before = new Set(noted.map(keyOf));
  const added = found.filter((match) => !before.has(keyOf(match)));
  if (added.length)
    await tx
      .insert(applicationMatch)
      .values(added.map((match) => ({ ...match, applicationId: target.id })));
  return added.length;
}
