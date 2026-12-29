import { and, asc, desc, eq, gt, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { billingStatusOf } from '@/modules/finance';
import { compareIdentities, type Known } from '@/modules/membership';
import type { Database, Executor } from '@/platform/database/client';
import {
  affiliationClaim,
  approvalDecision,
  approvalRequest,
  chapterStatusChange,
  emailChange,
  globalStatusCheck,
  invoice,
  invoiceBalance,
  member,
  memberInvite,
  memberMerge,
  memberProfile,
  memberRequest,
  membershipTerm,
  storedFile,
  user,
  verifiedCredential,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { exportRows } from '@/platform/audit/export';
import { writeCsv } from '@/platform/files/csv';
import { decide, recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { decideOwnInStanding, inTermToday, standingFor } from '@/platform/permissions/standing';
import { IdentityError } from './errors';
import { holdsFor, ruleFor } from './requests';
import { globalStatusNow, type ChapterStatus } from './rules';
import {
  authorise,
  claimsOf,
  latestFinding,
  mergesOf,
  openCredentials,
  openGlobalId,
  parse,
  reason,
  today,
} from './shared';

export const chapterStatusNames: Record<ChapterStatus, string> = {
  pending: 'Pending',
  active: 'Active',
  lapsed: 'Lapsed',
  suspended: 'Suspended',
  closed: 'Closed',
};
const extraFilters = {
  waiting: 'Change waiting',
  noAccount: 'No account',
  joined: 'Joined to another record',
  globalValid: 'ICF Global valid',
  globalCheck: 'ICF Global to check',
  profile: 'Profile not complete',
} as const;
export const memberFilters: readonly string[] = [
  ...Object.values(chapterStatusNames),
  ...Object.values(extraFilters),
];
export const memberPageSize = 20;

/** A short number for a record that has no Chapter ID. */
export const recordNumber = (id: string) => id.slice(0, 8).toUpperCase();

export const isJoined = sql<boolean>`exists (select 1 from member_merge j where j.duplicate_member_id = "member"."id")`;
const hasOpenRequest = sql<boolean>`exists (select 1 from member_request r
  where r.settled_at is null and (r.member_id = "member"."id" or r.other_member_id = "member"."id"))`;

/** The newest finding about ICF Global membership, read today: expired after its last day, unclear without one. */
const finding = sql`(select case when g.status <> 'valid' then g.status when g.valid_until is null then 'unclear'
    when g.valid_until < (now() at time zone 'Africa/Lagos')::date then 'expired' else 'valid' end
  from global_status_check g where g.member_id = "member"."id" order by g.recorded_at desc limit 1)`;
const inUse = sql`"member"."chapter_status" in ('pending', 'active', 'lapsed') and not ${isJoined}`;
/** The same things that the member is asked for on their own page (profileTasks), without their ICF Global ID. */
const profileMissing = sql`not exists (select 1 from member_profile p join stored_file f on f.id = p.photo_file_id
  where p.member_id = "member"."id" and f.scan_status <> 'rejected' and f.removed_at is null
    and '' not in (coalesce(p.biography, ''), coalesce(p.coaching_niche, ''), coalesce(p.linkedin_url, ''),
      coalesce(p.phone, ''), coalesce(p.city, ''), coalesce(p.region, ''), coalesce(p.country, '')))`;
const isActive = sql`"member"."chapter_status" = 'active' and not ${isJoined}`;
const extra: Record<string, SQL> = {
  [extraFilters.waiting]: hasOpenRequest,
  [extraFilters.noAccount]: sql`"member"."user_id" is null and not ${isJoined}`,
  [extraFilters.joined]: isJoined,
  [extraFilters.globalValid]: sql`${inUse} and ${finding} = 'valid'`,
  // Expired, not known, or "not claimed" although a verified ICF Global ID is on the record.
  [extraFilters.globalCheck]: sql`${inUse} and (coalesce(${finding}, 'unclear') in ('claimed', 'unclear', 'expired')
    or (${finding} = 'not_claimed' and exists (select 1 from verified_global_id g
      where g.member_id = "member"."id" and g.ended_at is null)))`,
  [extraFilters.profile]: sql`${isActive} and ${profileMissing}`,
};
/** The list, its count and the export share this, so they cannot disagree. */
function withStatus(status: string): SQL | undefined {
  const chapter = (Object.keys(chapterStatusNames) as ChapterStatus[]).find(
    (key) => chapterStatusNames[key] === status,
  );
  return chapter ? eq(member.chapterStatus, chapter) : extra[status];
}

/** Search covers the name, email, Chapter ID, record number and Global IDs. Nothing typed means everybody. */
export function matchesSearch(q: string): SQL | undefined {
  if (!q) return undefined;
  const words = q.replace(/[\\%_]/g, '\\$&');
  const text = `%${words}%`;
  return or(
    sql`"member"."full_name" ilike ${text}`,
    sql`"member"."contact_email" ilike ${text}`,
    sql`"member"."chapter_id" ilike ${text}`,
    sql`"member"."id"::text ilike ${`${words}%`}`,
    sql`exists (select 1 from "user" u where u.id = "member"."user_id" and u.email ilike ${text})`,
    sql`exists (select 1 from verified_global_id g where g.member_id = "member"."id" and g.global_id ilike ${text})`,
    sql`exists (select 1 from affiliation_claim c where c.member_id = "member"."id" and c.global_id ilike ${text})`,
  );
}

/** One page of member records. */
export async function listMembers(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'identity:view');
  const wanted = and(withStatus(status), matchesSearch(q));
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
      hasAccount: sql<boolean>`"member"."user_id" is not null`,
      joined: isJoined,
      waiting: hasOpenRequest,
    })
    .from(member)
    .where(wanted)
    .orderBy(asc(member.fullName), asc(member.id))
    .limit(memberPageSize)
    .offset((page - 1) * memberPageSize);
  return { rows, total: await db.$count(member, wanted) };
}

/**
 * The member list as a file, for one status or everyone. DRAFT contents until D05: no contact details, because the
 * unpaid list has them for its own purpose. It is recorded with its reason and never with what somebody searched for.
 */
export async function exportMembers(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'member_list:export');
  const data = parse(
    z.object({
      status: z
        .string()
        .refine((value) => !value || memberFilters.includes(value))
        .default(''),
      reason,
    }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new IdentityError('confirmation_needed');
  return db.transaction(async (tx) => {
    const rows = await exportRows(
      tx,
      actor,
      {
        name: 'members',
        permission: 'member_list:export',
        reason: data.reason,
        filter: { status: data.status || 'All' },
      },
      () =>
        tx
          .select({
            name: member.fullName,
            chapterId: member.chapterId,
            number: member.id,
            status: member.chapterStatus,
            global: sql<keyof typeof globalStatusNames | null>`${finding}`,
            hasAccount: sql<boolean>`"member"."user_id" is not null`,
          })
          .from(member)
          .where(withStatus(data.status))
          .orderBy(asc(member.fullName), asc(member.id)),
    );
    return {
      name: `members-${today()}.csv`,
      body: writeCsv([
        ['Name', 'Chapter ID', 'Record', 'Chapter status', 'ICF Global status', 'Has an account'],
        ...rows.map((row) => [
          row.name,
          row.chapterId ?? '',
          recordNumber(row.number),
          chapterStatusNames[row.status],
          row.global ? globalStatusNames[row.global] : 'Not recorded',
          row.hasAccount ? 'Yes' : 'No',
        ]),
      ]),
    };
  });
}

/** Totals for the Board. No name, reference or reason, and nothing that leads to a record. */
export async function getMembershipTotals(
  db: Database,
  actor: Actor,
  { from, to }: { from: string; to: string },
) {
  authorise(actor, 'board_overview:view');
  const { rows } = await db.execute<Record<'active' | 'lapsed' | 'pending', number>>(sql`select
    count(*) filter (where chapter_status = 'active')::int as active,
    count(*) filter (where chapter_status = 'lapsed')::int as lapsed,
    count(*) filter (where chapter_status = 'pending')::int as pending from member`);
  const { rows: moves } = await db.execute<
    Record<'joined' | 'returned' | 'left', number>
  >(sql`select
    count(*) filter (where to_status = 'active' and coalesce(from_status, 'pending') = 'pending')::int as joined,
    count(*) filter (where to_status = 'active' and from_status in ('lapsed', 'suspended', 'closed'))::int as returned,
    count(*) filter (where from_status = 'active')::int as "left"
    from chapter_status_change where (changed_at at time zone 'Africa/Lagos')::date between ${from} and ${to}`);
  return { ...rows[0]!, ...moves[0]! };
}

/** The day of the newest ICF Global report that any finding came from. Null when no report was used. */
export async function lastGlobalReport(db: Database, actor: Actor): Promise<string | null> {
  authorise(actor, 'identity:view');
  const { rows } = await db.execute<{ day: string | null }>(
    sql`select max(report_date)::text as day from global_status_check`,
  );
  return rows[0]!.day;
}

/** Totals for the measures of proposal section 11. A share is `part` of `whole`. */
export async function getMembershipMeasures(
  db: Database,
  actor: Actor,
  { from, to }: { from: string; to: string },
) {
  authorise(actor, 'measure:view');
  const active = await db.$count(member, isActive);
  const unfinished = await db.$count(member, extra[extraFilters.profile]);
  const { rows } = await db.execute<{
    n: number;
    days: number | null;
  }>(sql`select count(*)::int as n,
    percentile_cont(0.5) within group (order by extract(epoch from a.activated_at - v.sent_at) / 86400) as days
    from membership_activation a join application_version v on v.application_id = a.application_id and v.version = 1
    where (a.activated_at at time zone 'Africa/Lagos')::date between ${from} and ${to}`);
  return { profiles: { part: active - unfinished, whole: active }, onboarding: rows[0]! };
}

const asker = alias(user, 'asker');
const decider = alias(user, 'decider');
const other = alias(member, 'other');

/** Requests with who asked and who decided. A request has one decision at most. */
export const requestRows = (db: Executor, wanted: SQL | undefined) =>
  db
    .select({
      request: memberRequest,
      memberName: member.fullName,
      chapterId: member.chapterId,
      memberUserId: member.userId,
      otherName: other.fullName,
      otherUserId: other.userId,
      askedById: approvalRequest.requestedBy,
      askedBy: asker.name,
      reason: approvalRequest.reason,
      withdrawnAt: approvalRequest.withdrawnAt,
      decision: approvalDecision.decision,
      decidedBy: decider.name,
      decidedAt: approvalDecision.decidedAt,
      decisionReason: approvalDecision.reason,
      file: { id: storedFile.id, name: storedFile.originalName, status: storedFile.scanStatus },
    })
    .from(memberRequest)
    .innerJoin(approvalRequest, eq(approvalRequest.id, memberRequest.approvalRequestId))
    .innerJoin(member, eq(member.id, memberRequest.memberId))
    .innerJoin(asker, eq(asker.id, approvalRequest.requestedBy))
    .leftJoin(other, eq(other.id, memberRequest.otherMemberId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .leftJoin(decider, eq(decider.id, approvalDecision.decidedBy))
    .leftJoin(storedFile, eq(storedFile.id, memberRequest.evidenceFileId))
    .where(wanted)
    .orderBy(desc(memberRequest.createdAt), asc(memberRequest.id));

export async function describeRequest(
  db: Executor,
  actor: Actor,
  row: Awaited<ReturnType<typeof requestRows>>[number],
) {
  const { request, memberUserId, otherUserId, askedById, ...rest } = row;
  const open = request.settledAt === null;
  const own = memberUserId === actor.userId || otherUserId === actor.userId;
  const mine = askedById === actor.userId;
  const approver = open && decide(actor, ruleFor(request.kind).approve) === 'allowed';
  return {
    ...rest,
    id: request.id,
    kind: request.kind,
    memberId: request.memberId,
    otherId: request.otherMemberId,
    value: request.value,
    oldValue: request.oldValue,
    validUntil: request.validUntil,
    evidenceOn: request.evidenceOn,
    basis: request.basis,
    askedAt: request.createdAt,
    open,
    byMember: askedById === memberUserId,
    holds: open ? await holdsFor(db, request) : [],
    canDecide: approver && !mine && !own,
    /** Why an approver cannot decide this one. */
    blockedBy:
      approver && mine
        ? ('own_request' as const)
        : approver && own
          ? ('own_record' as const)
          : null,
    canWithdraw: open && mine,
  };
}
export type RequestView = Awaited<ReturnType<typeof describeRequest>>;

/** Everything Membership needs to know about one person. Null when there is no such record. */
export async function getMember(db: Database, actor: Actor, id: string) {
  authorise(actor, 'identity:view');
  const [row] = await db
    .select({ row: member, inTerm: inTermToday, accountEmail: user.email })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .where(sql`"member"."id"::text = ${id.toLowerCase()}`);
  if (!row) return null;
  const person = row.row;
  const { joinedTo, joinedHere } = await mergesOf(db, person.id);
  const ids = [person.id, ...joinedHere.map((merge) => merge.duplicateId)];
  const finding = await latestFinding(db, person.id);
  const requests: RequestView[] = [];
  for (const found of await requestRows(
    db,
    or(eq(memberRequest.memberId, person.id), eq(memberRequest.otherMemberId, person.id)),
  ))
    requests.push(await describeRequest(db, actor, found));
  const [invite] = await db
    .select({ email: user.email, expiresAt: memberInvite.expiresAt })
    .from(memberInvite)
    .innerJoin(user, eq(user.id, memberInvite.userId))
    .where(
      and(
        eq(memberInvite.memberId, person.id),
        isNull(memberInvite.answer),
        gt(memberInvite.expiresAt, sql`now()`),
      ),
    );
  const [address] = person.userId
    ? await db
        .select({ newEmail: emailChange.newEmail, expiresAt: emailChange.expiresAt })
        .from(emailChange)
        .where(
          and(
            eq(emailChange.userId, person.userId),
            isNull(emailChange.settledAt),
            gt(emailChange.expiresAt, sql`now()`),
          ),
        )
    : [];
  return {
    id: person.id,
    name: person.fullName,
    chapterId: person.chapterId,
    status: person.chapterStatus,
    standing: standingFor({ status: person.chapterStatus, inTerm: row.inTerm }),
    contactEmail: person.contactEmail,
    accountEmail: row.accountEmail,
    isOwn: person.userId === actor.userId,
    invite: invite ?? null,
    newAddress: address ?? null,
    joinedTo,
    joinedHere,
    global: {
      status: globalStatusNow(finding, today()),
      finding: finding ?? null,
      verified: (await openGlobalId(db, person.id))?.globalId ?? null,
      claimed: [
        ...new Set((await claimsOf(db, person.id)).flatMap((claim) => claim.globalId ?? [])),
      ],
    },
    credentials: await openCredentials(db, person.id),
    billing: await billingStatusOf(db, ids),
    invoices: await db
      .select({
        reference: invoice.reference,
        memberId: invoice.memberId,
        period: invoice.periodLabel,
        issuedAt: invoice.issuedAt,
        status: invoiceBalance.billingStatus,
        balanceMinor: invoiceBalance.balanceMinor,
        currency: invoice.currency,
      })
      .from(invoice)
      .innerJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
      .where(inArray(invoice.memberId, ids))
      .orderBy(desc(invoice.issuedAt), asc(invoice.reference)),
    terms: await db
      .select({
        id: membershipTerm.id,
        startsOn: membershipTerm.startsOn,
        endsOn: sql<string>`coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn})::text`,
      })
      .from(membershipTerm)
      .where(inArray(membershipTerm.memberId, ids))
      .orderBy(desc(membershipTerm.startsOn)),
    requests,
    history: await historyOf(db, ids),
    alike: joinedTo ? [] : await alikeTo(db, person.id, joinedHere),
  };
}
export type MemberView = NonNullable<Awaited<ReturnType<typeof getMember>>>;

type Event = { key: string; at: Date; what: string; detail: string; by: string | null };

/** What changed, newest first. Joined records are included, because their history is this person's too. */
async function historyOf(db: Executor, ids: string[]): Promise<Event[]> {
  const [statuses, globalIds, credentials, findings] = [
    await db.select().from(chapterStatusChange).where(inArray(chapterStatusChange.memberId, ids)),
    await db.select().from(verifiedGlobalId).where(inArray(verifiedGlobalId.memberId, ids)),
    await db.select().from(verifiedCredential).where(inArray(verifiedCredential.memberId, ids)),
    await db.select().from(globalStatusCheck).where(inArray(globalStatusCheck.memberId, ids)),
  ];
  const actors = [
    ...statuses.map((row) => row.actorId),
    ...[...globalIds, ...credentials].map((row) => row.verifiedBy),
    ...findings.map((row) => row.recordedBy),
  ].flatMap((id) => id ?? []);
  const people = new Map(
    (
      await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, actors))
    ).map((row) => [row.id, row.name]),
  );
  const nameOf = (id: string | null) => (id ? (people.get(id) ?? null) : null);
  const ended = (
    row: { id: string; endedAt: Date | null; endReason: string | null },
    what: string,
  ) =>
    row.endedAt
      ? [{ key: `${row.id}-end`, at: row.endedAt, what, detail: row.endReason ?? '', by: null }]
      : [];
  return [
    ...statuses.map((row) => ({
      key: row.id,
      at: row.changedAt,
      what: `Chapter status: ${chapterStatusNames[row.toStatus]}`,
      detail: row.reason,
      by: nameOf(row.actorId),
    })),
    ...globalIds.flatMap((row) => [
      {
        key: row.id,
        at: row.verifiedAt,
        what: `ICF Global ID ${row.globalId} verified`,
        detail: row.evidence,
        by: nameOf(row.verifiedBy),
      },
      ...ended(row, `ICF Global ID ${row.globalId} ended`),
    ]),
    ...credentials.flatMap((row) => [
      {
        key: row.id,
        at: row.verifiedAt,
        what: `Credential ${row.credential} verified`,
        detail: row.evidence,
        by: nameOf(row.verifiedBy),
      },
      ...ended(row, `Credential ${row.credential} ended`),
    ]),
    ...findings.map((row) => ({
      key: row.id,
      at: row.recordedAt,
      what: `ICF Global status: ${globalStatusNames[row.status]}`,
      detail: [row.source, row.reportDate && `dated ${row.reportDate}`].filter(Boolean).join(', '),
      by: nameOf(row.recordedBy),
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
}

export const globalStatusNames: Record<(typeof globalStatusCheck.$inferSelect)['status'], string> =
  {
    not_claimed: 'Not claimed',
    claimed: 'Claimed, not verified',
    valid: 'Valid',
    expired: 'Expired',
    unclear: 'Unclear',
  };

/** Other records that share details with this one. A reason to look, never proof. */
async function alikeTo(db: Executor, id: string, joinedHere: { duplicateId: string }[]) {
  const rows = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
      email: member.contactEmail,
      accountEmail: user.email,
      phone: memberProfile.phone,
      linkedin: memberProfile.linkedinUrl,
      verified: verifiedGlobalId.globalId,
      claimed: sql<(string | null)[] | null>`(select array_agg(${affiliationClaim.globalId})
        from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id})`,
      joined: sql<boolean>`exists (select 1 from ${memberMerge} where ${memberMerge.duplicateMemberId} = ${member.id})`,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(memberProfile, eq(memberProfile.memberId, member.id))
    .leftJoin(
      verifiedGlobalId,
      and(eq(verifiedGlobalId.memberId, member.id), isNull(verifiedGlobalId.endedAt)),
    );
  const known = (row: (typeof rows)[number]): Known => ({
    names: [row.name],
    emails: [row.email, row.accountEmail],
    phone: row.phone,
    linkedin: row.linkedin,
    globalIds: [row.verified, ...(row.claimed ?? [])],
  });
  const self = rows.find((row) => row.id === id)!;
  const skip = new Set([id, ...joinedHere.map((merge) => merge.duplicateId)]);
  return rows
    .filter((row) => !skip.has(row.id) && !row.joined)
    .map((row) => ({
      id: row.id,
      name: row.name,
      chapterId: row.chapterId,
      status: row.status,
      reasons: compareIdentities(known(self), known(row)),
    }))
    .filter(({ reasons }) => reasons.length > 0);
}

/** For the President: requests to suspend, to lift a suspension or to close, with only what the decision needs. */
export async function listStatusRequests(db: Database, actor: Actor) {
  authorise(actor, 'chapter_status:approve');
  const kind = eq(memberRequest.kind, 'chapter_status');
  const open = await requestRows(db, and(kind, isNull(memberRequest.settledAt)));
  const settled = await requestRows(
    db,
    and(kind, sql`${memberRequest.settledAt} is not null`),
  ).limit(20);
  const views: RequestView[] = [];
  for (const row of [...open, ...settled]) views.push(await describeRequest(db, actor, row));
  return {
    open: views.filter((view) => view.open),
    settled: views.filter((view) => !view.open),
  };
}

/** The signed-in person's own record: no id to pass in, and nothing that staff wrote about them. */
export async function getOwnRecord(db: Database, actor: Actor) {
  if ((await decideOwnInStanding(db, actor, 'own_profile:view', actor.userId)) !== 'allowed')
    return null;
  const [row] = await db
    .select({ row: member, inTerm: inTermToday })
    .from(member)
    .where(eq(member.userId, actor.userId));
  const { id, fullName, chapterId, chapterStatus } = row!.row;
  const { joinedHere } = await mergesOf(db, id);
  const finding = await latestFinding(db, id);
  const billing =
    (await decideOwnInStanding(db, actor, 'own_invoice:view', actor.userId)) === 'allowed'
      ? {
          status: await billingStatusOf(db, [id, ...joinedHere.map((merge) => merge.duplicateId)]),
        }
      : null;
  const requests = await requestRows(
    db,
    and(eq(memberRequest.memberId, id), eq(approvalRequest.requestedBy, actor.userId)),
  ).limit(10);
  return {
    name: fullName,
    chapterId,
    status: chapterStatus,
    standing: standingFor({ status: chapterStatus, inTerm: row!.inTerm }),
    global: {
      status: globalStatusNow(finding, today()),
      verified: (await openGlobalId(db, id))?.globalId ?? null,
      validUntil: finding?.validUntil ?? null,
      reportDate: finding?.reportDate ?? null,
    },
    credentials: (await openCredentials(db, id)).map(({ credential, validUntil }) => ({
      credential,
      validUntil,
    })),
    billing,
    requests: requests.map(({ request, ...rest }) => ({
      id: request.id,
      kind: request.kind,
      value: request.value,
      askedAt: request.createdAt,
      open: request.settledAt === null,
      withdrawn: rest.withdrawnAt !== null,
      decision: rest.decision,
      reason: rest.decisionReason,
    })),
  };
}
