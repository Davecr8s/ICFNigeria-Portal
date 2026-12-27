import { randomUUID } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { emailAddress, findAccount, isUsableAddress } from '@/platform/auth/email-change';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { account, member, memberInvite, user } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { hasConfirmedRequest, settleAccountRequest } from './account-requests';
import { IdentityError, type IdentityProblem } from './errors';
import {
  audit,
  authorise,
  giveMemberRole,
  invitationsOpen,
  isUniqueViolation,
  lockIdentity,
  lockMember,
  mergesOf,
  parse,
  reason,
  type MemberRow,
} from './shared';

/** A technical default, not an ICF Nigeria decision. */
const inviteDays = 14;

/** Why this record cannot be offered to this account. */
export async function invitationProblem(
  db: Executor,
  row: MemberRow,
  userId: string | undefined,
): Promise<IdentityProblem | null> {
  if (row.userId) return 'has_account';
  // Someone without a Chapter ID is not an existing member. They apply instead.
  if (!row.chapterId) return 'no_chapter_id';
  if (!userId) return null;
  if (await db.$count(member, eq(member.userId, userId))) return 'account_has_record';
  const open = await db.$count(
    memberInvite,
    and(
      eq(memberInvite.userId, userId),
      isNull(memberInvite.answer),
      gt(memberInvite.expiresAt, sql`now()`),
      sql`${memberInvite.memberId} <> ${row.id}`,
    ),
  );
  return open ? 'invite_open' : null;
}

export async function cancelOpenInvites(tx: Transaction, memberId: string): Promise<number> {
  const rows = await tx
    .update(memberInvite)
    .set({ answer: 'cancelled', answeredAt: new Date() })
    .where(and(eq(memberInvite.memberId, memberId), isNull(memberInvite.answer)))
    .returning({ id: memberInvite.id });
  return rows.length;
}

export async function createInvite(
  tx: Transaction,
  actor: Actor,
  row: MemberRow,
  userId: string,
  why: string,
  requestId: string | null,
) {
  if (!invitationsOpen()) throw new IdentityError('invitations_closed');
  // Whatever is still open for either side has expired or is replaced by this one.
  await cancelOpenInvites(tx, row.id);
  await tx
    .update(memberInvite)
    .set({ answer: 'cancelled', answeredAt: new Date() })
    .where(and(eq(memberInvite.userId, userId), isNull(memberInvite.answer)));
  const [invite] = await tx
    .insert(memberInvite)
    .values({
      memberId: row.id,
      userId,
      requestId,
      reason: why,
      invitedBy: actor.userId,
      expiresAt: new Date(Date.now() + inviteDays * 86_400_000),
    })
    .returning({ id: memberInvite.id });
  const hasPassword = await tx.$count(
    account,
    and(eq(account.userId, userId), eq(account.providerId, 'credential')),
  );
  await queueMessage(tx, {
    kind: hasPassword ? 'member.offered' : 'member.invited',
    to: userId,
    about: ['member_invite', invite!.id],
    key: invite!.id,
  });
  await settleAccountRequest(tx, actor, userId);
  return invite!.id;
}

/**
 * Invites an existing member to open their own record. An address that already has an account is not used
 * here: two people look at that first (`link_account`).
 */
export async function inviteMember(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'identity:approve');
  if (!invitationsOpen()) throw new IdentityError('invitations_closed');
  const data = parse(z.object({ member: z.uuid(), email: emailAddress, reason }), input);
  if (!recentlyConfirmed(actor)) throw new IdentityError('confirmation_needed');
  if (!isUsableAddress(data.email)) throw new IdentityError('invalid_input');
  try {
    await db.transaction(async (tx) => {
      await lockIdentity(tx);
      const row = await lockMember(tx, data.member);
      if ((await mergesOf(tx, row.id)).joinedTo) throw new IdentityError('not_possible');
      const found = await findAccount(tx, data.email);
      if (found && !(await maySetUp(tx, found.id))) throw new IdentityError('email_in_use');
      const problem = await invitationProblem(tx, row, found?.id);
      if (problem) throw new IdentityError(problem);
      const userId = found?.id ?? randomUUID();
      // No password: only the person can choose one, from the link in the email.
      if (!found)
        await tx.insert(user).values({ id: userId, name: row.fullName, email: data.email });
      // What a stranger typed gives way to the name on the record.
      else await tx.update(user).set({ name: row.fullName }).where(eq(user.id, userId));
      const invite = await createInvite(tx, actor, row, userId, data.reason, null);
      await audit(tx, actor.userId, row.id, 'member.invited', {
        reason: data.reason,
        metadata: { invite },
      });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new IdentityError('changed');
    throw error;
  }
}

/** An account without a password or role, made by an earlier invitation or by the person's own confirmed request. */
async function maySetUp(tx: Transaction, userId: string) {
  return (
    ((await tx.$count(memberInvite, eq(memberInvite.userId, userId))) > 0 ||
      (await hasConfirmedRequest(tx, userId))) &&
    (await tx.$count(account, eq(account.userId, userId))) === 0 &&
    (await getActiveRoles(tx, userId)).length === 0
  );
}

export async function cancelInvite(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'identity:approve');
  const data = parse(z.object({ member: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockIdentity(tx);
    if (!(await cancelOpenInvites(tx, data.member))) throw new IdentityError('not_open');
    await audit(tx, actor.userId, data.member, 'member.invite_cancelled');
  });
}

const openFor = (userId: string) =>
  and(
    eq(memberInvite.userId, userId),
    isNull(memberInvite.answer),
    gt(memberInvite.expiresAt, sql`now()`),
  );

/** The record offered to this signed-in person. Only its name, in case the address was wrong. */
export async function getOwnInvite(db: Executor, actor: Actor) {
  const [row] = await db
    .select({ id: memberInvite.id, name: member.fullName })
    .from(memberInvite)
    .innerJoin(member, eq(member.id, memberInvite.memberId))
    .where(openFor(actor.userId));
  return row ?? null;
}

/** The person says whether the record is theirs. They signed in, so they control the invited address. */
export async function answerInvite(db: Database, actor: Actor, input: unknown) {
  const data = parse(
    z.object({ invite: z.uuid(), answer: z.enum(['accepted', 'declined']) }),
    input,
  );
  await db.transaction(async (tx) => {
    await lockIdentity(tx);
    const [invite] = await tx
      .select()
      .from(memberInvite)
      .where(and(eq(memberInvite.id, data.invite), openFor(actor.userId)));
    if (!invite) throw new IdentityError('not_open');
    const row = await lockMember(tx, invite.memberId);
    if (data.answer === 'accepted') {
      const problem = await invitationProblem(tx, row, actor.userId);
      if (problem) throw new IdentityError(problem);
      await tx
        .update(member)
        .set({ userId: actor.userId, updatedAt: new Date() })
        .where(eq(member.id, row.id));
      await giveMemberRole(tx, null, actor.userId, 'Confirmed an existing member record');
    }
    await tx
      .update(memberInvite)
      .set({ answer: data.answer, answeredAt: new Date() })
      .where(eq(memberInvite.id, invite.id));
    await audit(tx, actor.userId, row.id, `member.invite_${data.answer}`, {
      metadata: { invite: invite.id },
    });
  });
}
