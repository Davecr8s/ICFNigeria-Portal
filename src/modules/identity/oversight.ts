import { and, asc, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import { billingStatusOf } from '@/modules/finance';
import { recordAudit } from '@/platform/audit/record';
import type { Database } from '@/platform/database/client';
import {
  chapterStatusChange,
  member,
  memberRequest,
  membershipTerm,
  user,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { inTermToday, standingFor } from '@/platform/permissions/standing';
import { IdentityError } from './errors';
import { oversightOpen } from './oversight-mode';
import {
  chapterStatusNames,
  describeRequest,
  isJoined,
  matchesSearch,
  memberPageSize,
  requestRows,
} from './records';
import { endingSteps, globalStatusNow, statusChoices, type ChapterStatus } from './rules';
import { authorise, latestFinding, mergesOf, openCredentials, openGlobalId, today } from './shared';

function mayOversee(actor: Actor) {
  authorise(actor, 'member_record:oversee');
  if (!oversightOpen()) throw new IdentityError('closed');
}

const waiting = 'Change waiting';
const noAccount = 'No account';
export const overseenFilters: readonly string[] = [
  ...Object.values(chapterStatusNames),
  waiting,
  noAccount,
];
const closed = chapterStatusNames.closed;

/** Only requests about the status. Others are between the member and Membership. */
const statusWaiting = sql<boolean>`exists (select 1 from member_request r
  where r.settled_at is null and r.kind = 'chapter_status' and r.member_id = "member"."id")`;

function withFilter(status: string): SQL | undefined {
  if (status === waiting) return statusWaiting;
  if (status === noAccount) return isNull(member.userId);
  const key = (Object.keys(chapterStatusNames) as ChapterStatus[]).find(
    (one) => chapterStatusNames[one] === status,
  );
  return key && eq(member.chapterStatus, key);
}

/**
 * Every member, for the super admin. A closed record is left out of everything but its own list, which is what
 * "delete" means here: hidden, never erased. `closed` counts those that would match, so that nobody searches in vain.
 */
export async function overseeMembers(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  mayOversee(actor);
  const search = matchesSearch(q);
  const wanted = and(
    status === closed ? undefined : ne(member.chapterStatus, 'closed'),
    withFilter(status),
    search,
  );
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
      hasAccount: sql<boolean>`"member"."user_id" is not null`,
      joined: isJoined,
      waiting: statusWaiting,
    })
    .from(member)
    .where(wanted)
    .orderBy(asc(member.fullName), asc(member.id))
    .limit(memberPageSize)
    .offset((page - 1) * memberPageSize);
  return {
    rows,
    total: await db.$count(member, wanted),
    closed:
      q && status !== closed
        ? await db.$count(member, and(eq(member.chapterStatus, 'closed'), search))
        : 0,
  };
}

/**
 * One record, with less than Membership sees: no phone, birthday, profile, document, amount or note about evidence.
 * Every view is recorded. Null when there is no such record.
 */
export async function overseeMember(db: Database, actor: Actor, id: string) {
  mayOversee(actor);
  const [row] = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
      contactEmail: member.contactEmail,
      userId: member.userId,
      accountEmail: user.email,
      inTerm: inTermToday,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .where(sql`"member"."id"::text = ${id.toLowerCase()}`);
  if (!row) return null;
  const { userId, inTerm, ...facts } = row;
  const { joinedTo, joinedHere } = await mergesOf(db, row.id);
  const ids = [row.id, ...joinedHere.map((merge) => merge.duplicateId)];
  const finding = await latestFinding(db, row.id);
  const [term] = await db
    .select({
      startsOn: membershipTerm.startsOn,
      endsOn: sql<string>`coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn})::text`,
    })
    .from(membershipTerm)
    .where(inArray(membershipTerm.memberId, ids))
    .orderBy(desc(membershipTerm.startsOn))
    .limit(1);
  const requests = [];
  for (const found of await requestRows(
    db,
    and(eq(memberRequest.memberId, row.id), eq(memberRequest.kind, 'chapter_status')),
  )) {
    // Not the document that Membership added to it, nor its name.
    const { file, ...request } = await describeRequest(db, actor, found);
    requests.push({ ...request, file: null, hasFile: file !== null });
  }
  const history = await db
    .select({
      id: chapterStatusChange.id,
      status: chapterStatusChange.toStatus,
      reason: chapterStatusChange.reason,
      at: chapterStatusChange.changedAt,
      by: user.name,
    })
    .from(chapterStatusChange)
    .leftJoin(user, eq(user.id, chapterStatusChange.actorId))
    .where(eq(chapterStatusChange.memberId, row.id))
    .orderBy(desc(chapterStatusChange.changedAt), desc(chapterStatusChange.id));
  const isOwn = userId === actor.userId;
  const view = {
    ...facts,
    isOwn,
    standing: standingFor({ status: row.status, inTerm }),
    joinedTo: joinedTo && { id: joinedTo.keptId, name: joinedTo.keptName },
    term: term ?? null,
    global: {
      status: globalStatusNow(finding, today()),
      validUntil: finding?.validUntil ?? null,
      id: (await openGlobalId(db, row.id))?.globalId ?? null,
    },
    credentials: (await openCredentials(db, row.id)).map(({ credential, validUntil }) => ({
      credential,
      validUntil,
    })),
    /** A word such as "paid". Amounts stay with Finance and Membership. */
    billing: await billingStatusOf(db, ids),
    requests,
    history,
    /** What the super admin may ask for now. */
    mayAsk:
      isOwn ||
      joinedTo ||
      requests.some((request) => request.open) ||
      decide(actor, 'member_record:request_end') !== 'allowed'
        ? []
        : endingSteps.filter((step) => statusChoices(row.status).includes(step)),
  };
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'member.viewed',
    targetType: 'member',
    targetId: row.id,
  });
  return view;
}
export type OverseenMember = NonNullable<Awaited<ReturnType<typeof overseeMember>>>;
