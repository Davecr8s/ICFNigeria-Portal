import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { compareIdentities } from '@/modules/membership';
import { recordAudit } from '@/platform/audit/record';
import { reserveAccount } from '@/platform/auth/applicants';
import { emailAddress, isUsableAddress } from '@/platform/auth/email-change';
import { withinLimit } from '@/platform/auth/limits';
import { readActivationToken } from '@/platform/auth/links';
import { nameField, tidy } from '@/platform/auth/person-name';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  account,
  activationRequest,
  affiliationClaim,
  member,
  memberMerge,
  user,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import type { Actor } from '@/platform/permissions/policy';
import { IdentityError } from './errors';
import { authorise, holdersOf, invitationsOpen, parse, reason } from './shared';

/** How long the link in the email works. */
const confirmHours = 24;

const claimedId = z.preprocess(tidy, z.string().max(40)).transform((value) => value || null);

export type AccountRequestResult =
  'sent' | 'closed' | 'invalid_name' | 'invalid_email' | 'invalid_id' | 'too_many';

/**
 * An existing member asks for an account. Whatever is true about the address or the record, the page gives the same
 * answer: only the owner of the mailbox learns more, and nobody learns whether a record exists.
 */
export async function requestAccount(
  db: Database,
  input: { name: unknown; email: unknown; chapterId: unknown; globalId: unknown; network: string },
): Promise<AccountRequestResult> {
  if (!invitationsOpen()) return 'closed';
  const name = nameField.safeParse(input.name);
  if (!name.success) return 'invalid_name';
  const email = emailAddress.safeParse(input.email);
  if (!email.success || !isUsableAddress(email.data)) return 'invalid_email';
  const chapterId = claimedId.safeParse(input.chapterId);
  const globalId = claimedId.safeParse(input.globalId);
  if (!chapterId.success || !globalId.success) return 'invalid_id';
  if (!(await withinLimit(db, 'activate', input.network))) return 'too_many';
  if (!(await withinLimit(db, 'email', email.data))) return 'too_many';

  await db.transaction(async (tx) => {
    const userId = await reserveAccount(tx, email.data, name.data);
    // One request for one address at a time.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for('update');
    // Their account already opens a record.
    if (await tx.$count(member, eq(member.userId, userId)))
      return void (await queueMessage(tx, {
        kind: 'activation.account_exists',
        to: userId,
        about: ['user', userId],
        key: randomUUID(),
      }));
    const [open] = await tx
      .select()
      .from(activationRequest)
      .where(and(eq(activationRequest.userId, userId), isNull(activationRequest.outcome)));
    // What was confirmed stays as it was confirmed.
    if (open?.confirmedAt)
      return void (await queueMessage(tx, {
        kind: 'activation.received',
        to: userId,
        about: ['activation_request', open.id],
        key: randomUUID(),
      }));
    if (open)
      await tx
        .update(activationRequest)
        .set({ outcome: 'replaced', settledAt: new Date() })
        .where(eq(activationRequest.id, open.id));
    const [created] = await tx
      .insert(activationRequest)
      .values({
        userId,
        fullName: name.data,
        claimedChapterId: chapterId.data,
        claimedGlobalId: globalId.data,
      })
      .returning({ id: activationRequest.id });
    await queueMessage(tx, {
      kind: 'activation.confirm',
      to: userId,
      about: ['activation_request', created!.id],
      key: created!.id,
    });
  });
  return 'sent';
}

/** The person used the link, so the address is theirs. Only now does Membership see the request. */
export async function confirmAccountRequest(db: Database, token: unknown): Promise<boolean> {
  const id = readActivationToken(token);
  if (!id) return false;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(activationRequest)
      .where(and(eq(activationRequest.id, id), isNull(activationRequest.outcome)))
      .for('update');
    if (!row) return false;
    if (row.confirmedAt) return true; // Pressed twice.
    if (row.createdAt.getTime() < Date.now() - confirmHours * 3_600_000) return false;
    await tx
      .update(activationRequest)
      .set({ confirmedAt: new Date() })
      .where(eq(activationRequest.id, id));
    await recordAudit(tx, {
      actorId: null,
      action: 'activation.confirmed',
      targetType: 'activation_request',
      targetId: id,
    });
    const about = ['activation_request', id] as const;
    await queueMessage(tx, { kind: 'activation.received', to: row.userId, about, key: id });
    for (const role of ['membership_director', 'membership_support'] as const)
      for (const userId of await holdersOf(tx, role))
        if (userId !== row.userId)
          await queueMessage(tx, { kind: 'activation.waiting', to: userId, about, key: id });
    return true;
  });
}

/** An invitation answers whatever this person had asked. Called in the same transaction. */
export async function settleAccountRequest(tx: Transaction, actor: Actor, userId: string) {
  const mine = and(eq(activationRequest.userId, userId), isNull(activationRequest.outcome));
  const settledAt = new Date();
  await tx
    .update(activationRequest)
    .set({ outcome: 'invited', settledBy: actor.userId, settledAt })
    .where(and(mine, isNotNull(activationRequest.confirmedAt)));
  await tx.update(activationRequest).set({ outcome: 'replaced', settledAt }).where(mine);
}

/** Whether this address was confirmed by a person who asked to be recognised as a member. */
export const hasConfirmedRequest = async (db: Executor, userId: string) =>
  (await db.$count(
    activationRequest,
    and(eq(activationRequest.userId, userId), isNotNull(activationRequest.confirmedAt)),
  )) > 0;

const statuses = { Waiting: null, Invited: 'invited', Closed: 'closed' } as const;
export const accountRequestFilters = Object.keys(statuses) as readonly string[];
export type AccountRequestStatus = keyof typeof statuses;
const statusOf = (outcome: string | null): AccountRequestStatus =>
  outcome === 'invited' ? 'Invited' : outcome === 'closed' ? 'Closed' : 'Waiting';
export const accountRequestPageSize = 25;

/** Nobody works on their own request, so it is left out. */
const seenBy = (actor: Actor) =>
  and(
    isNotNull(activationRequest.confirmedAt),
    sql`${activationRequest.userId} <> ${actor.userId}`,
  );

/** Confirmed requests, those that wait first and the oldest first. */
export async function listAccountRequests(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'identity:view');
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const waiting = isNull(activationRequest.outcome);
  let filter: SQL | undefined;
  if (status in statuses) {
    const outcome = statuses[status as AccountRequestStatus];
    filter = outcome ? eq(activationRequest.outcome, outcome) : waiting;
  }
  const wanted = and(
    seenBy(actor),
    filter,
    q
      ? or(sql`${activationRequest.fullName} ilike ${text}`, sql`${user.email} ilike ${text}`)
      : undefined,
  );
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: activationRequest.id,
        name: activationRequest.fullName,
        email: user.email,
        confirmedAt: activationRequest.confirmedAt,
        outcome: activationRequest.outcome,
      })
      .from(activationRequest)
      .innerJoin(user, eq(user.id, activationRequest.userId))
      .where(wanted)
      .orderBy(desc(waiting), asc(activationRequest.confirmedAt), asc(activationRequest.id))
      .limit(accountRequestPageSize)
      .offset((page - 1) * accountRequestPageSize),
    db
      .select({ n: count() })
      .from(activationRequest)
      .innerJoin(user, eq(user.id, activationRequest.userId))
      .where(wanted),
  ]);
  return {
    rows: rows.map(({ outcome, confirmedAt, ...row }) => ({
      ...row,
      confirmedAt: confirmedAt!,
      status: statusOf(outcome),
    })),
    total: Number(total!.n),
  };
}

/** One request with the records that share a detail with it. A reason to look, never proof. */
export async function getAccountRequest(db: Database, actor: Actor, id: string) {
  authorise(actor, 'identity:view');
  const wanted = z.uuid().safeParse(id.toLowerCase());
  if (!wanted.success) return null;
  const [row] = await db
    .select({ request: activationRequest, email: user.email })
    .from(activationRequest)
    .innerJoin(user, eq(user.id, activationRequest.userId))
    .where(and(eq(activationRequest.id, wanted.data), seenBy(actor)));
  if (!row) return null;
  const { request, email } = row;
  const [passwords, [settler], records] = await Promise.all([
    db.$count(
      account,
      and(eq(account.userId, request.userId), eq(account.providerId, 'credential')),
    ),
    request.settledBy
      ? db.select({ name: user.name }).from(user).where(eq(user.id, request.settledBy))
      : [],
    db
      .select({
        id: member.id,
        name: member.fullName,
        chapterId: member.chapterId,
        status: member.chapterStatus,
        contactEmail: member.contactEmail,
        hasAccount: sql<boolean>`${member.userId} is not null`,
        verified: verifiedGlobalId.globalId,
        claimed: sql<
          (string | null)[] | null
        >`(select array_agg(${affiliationClaim.globalId}) from ${affiliationClaim} where ${affiliationClaim.memberId} = ${member.id})`,
      })
      .from(member)
      .leftJoin(
        verifiedGlobalId,
        and(eq(verifiedGlobalId.memberId, member.id), isNull(verifiedGlobalId.endedAt)),
      )
      // A joined record is history. The record that was kept has its details.
      .leftJoin(memberMerge, eq(memberMerge.duplicateMemberId, member.id))
      .where(isNull(memberMerge.duplicateMemberId)),
  ]);
  const claimed = request.claimedChapterId?.toLowerCase();
  return {
    id: request.id,
    name: request.fullName,
    email,
    chapterId: request.claimedChapterId,
    globalId: request.claimedGlobalId,
    confirmedAt: request.confirmedAt!,
    status: statusOf(request.outcome),
    reason: request.reason,
    settledAt: request.settledAt,
    settledBy: settler?.name ?? null,
    /** Then two people look at it: the record is offered to that account. */
    hasPassword: passwords > 0,
    records: records
      .map(({ contactEmail, verified, claimed: ids, ...one }) => ({
        ...one,
        reasons: [
          ...(claimed && one.chapterId?.toLowerCase() === claimed ? ['chapter_id'] : []),
          ...compareIdentities(
            { names: [request.fullName], emails: [email], globalIds: [request.claimedGlobalId] },
            { names: [one.name], emails: [contactEmail], globalIds: [verified, ...(ids ?? [])] },
          ),
        ],
      }))
      .filter(({ reasons }) => reasons.length > 0)
      .sort((a, b) => b.reasons.length - a.reasons.length),
  };
}
export type AccountRequestView = NonNullable<Awaited<ReturnType<typeof getAccountRequest>>>;

/** Membership could not tie the person to a record. They are asked to make contact, without the reason. */
export async function closeAccountRequest(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'identity:approve');
  const data = parse(z.object({ request: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(activationRequest)
      .where(eq(activationRequest.id, data.request))
      .for('update');
    if (!row?.confirmedAt || row.outcome) throw new IdentityError('not_open');
    if (row.userId === actor.userId) throw new IdentityError('own_request');
    await tx
      .update(activationRequest)
      .set({
        outcome: 'closed',
        reason: data.reason,
        settledBy: actor.userId,
        settledAt: new Date(),
      })
      .where(eq(activationRequest.id, row.id));
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'activation.closed',
      targetType: 'activation_request',
      targetId: row.id,
      reason: data.reason,
    });
    await queueMessage(tx, {
      kind: 'activation.closed',
      to: row.userId,
      about: ['activation_request', row.id],
      key: row.id,
    });
  });
}
