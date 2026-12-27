import { createHash, createHmac } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '../audit/record';
import { getEnv } from '../config/env';
import type { Database, Executor, Transaction } from '../database/client';
import { account, emailChange, member, session, user, verification } from '../database/schema';
import { queueMessage } from '../messages/queue';
import { getActiveRoles } from '../permissions/active-roles';
import { needsMfa, recentlyConfirmed, type Actor } from '../permissions/policy';
import { withinLimit } from './limits';
import { createPasswordLink, linksOf } from './links';
import { isDeployed, isTestIdentity } from './test-identity';

const hours = 24;
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

export const emailAddress = z.string().trim().toLowerCase().pipe(z.email().max(254));
/** On a real server a test address would stop the portal from starting again. */
export const isUsableAddress = (address: string) =>
  !(isDeployed(getEnv().APP_ENV) && isTestIdentity(address));

export async function findAccount(db: Executor, address: string) {
  const [found] = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(sql`lower(${user.email})`, address));
  return found;
}

/** Records a new address that waits for its link. The account keeps the old one until then. */
export async function startEmailChange(
  tx: Transaction,
  person: { id: string; email: string },
  newEmail: string,
  requestId: string | null,
): Promise<string> {
  await tx
    .update(emailChange)
    .set({ result: 'cancelled', settledAt: new Date() })
    .where(and(eq(emailChange.userId, person.id), isNull(emailChange.settledAt)));
  const [change] = await tx
    .insert(emailChange)
    .values({
      userId: person.id,
      requestId,
      oldEmail: person.email,
      newEmail,
      expiresAt: new Date(Date.now() + hours * 3_600_000),
    })
    .returning({ id: emailChange.id });
  const about = ['email_change', change!.id] as const;
  await queueMessage(tx, {
    kind: 'email.change_confirm',
    to: person.id,
    about,
    key: change!.id,
  });
  return change!.id;
}

export type EmailChangeResult =
  'sent' | 'invalid_email' | 'confirmation_needed' | 'too_many' | 'recovery_open';

/**
 * A signed-in person asks for another sign-in address. The answer is the same when somebody else has it
 * already, so this cannot be used to look for accounts.
 */
export async function requestOwnEmailChange(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<EmailChangeResult> {
  if (!recentlyConfirmed(actor)) return 'confirmation_needed';
  const parsed = emailAddress.safeParse(input);
  if (!parsed.success || !isUsableAddress(parsed.data)) return 'invalid_email';
  if (!(await withinLimit(db, 'changeEmail', actor.userId))) return 'too_many';
  return db.transaction(async (tx) => {
    const [person] = await tx
      .select({ id: user.id, email: user.email })
      .from(user)
      .where(eq(user.id, actor.userId))
      .for('update');
    if (person!.email.toLowerCase() === parsed.data) return 'invalid_email';
    // Whoever holds the old mailbox must not be able to stop a recovery that two people approved.
    const [open] = await tx
      .select({ requestId: emailChange.requestId, expiresAt: emailChange.expiresAt })
      .from(emailChange)
      .where(and(eq(emailChange.userId, actor.userId), isNull(emailChange.settledAt)));
    if (open?.requestId && open.expiresAt > new Date()) return 'recovery_open';
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'email.change_requested',
      targetType: 'user',
      targetId: actor.userId,
    });
    if (!(await findAccount(tx, parsed.data)))
      await startEmailChange(tx, person!, parsed.data, null);
    return 'sent';
  });
}

/**
 * Made when the email goes, so the link itself is never stored. It is the same at every attempt: an attempt whose answer
 * was lost may have arrived, and its link must keep working.
 */
export async function createEmailChangeLink(db: Executor, changeId: string): Promise<string> {
  const token = createHmac('sha256', getEnv().AUTH_SECRET)
    .update(`email-change:${changeId}`)
    .digest('base64url');
  await db
    .update(emailChange)
    .set({ tokenHash: hashOf(token) })
    .where(and(eq(emailChange.id, changeId), isNull(emailChange.settledAt)));
  return `${getEnv().APP_URL}/email-change?token=${token}`;
}

class Refused extends Error {}

/**
 * Whoever holds the link proves the new address. Every session ends. After a recovery the old password
 * stops working too, and the answer is a link to choose another. Two-step verification stays on.
 */
export async function confirmEmailChange(
  db: Database,
  token: unknown,
): Promise<{ ok: false } | { ok: true; next: string }> {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return { ok: false };
  try {
    return await db.transaction(async (tx) => {
      const [change] = await tx
        .update(emailChange)
        .set({ result: 'used', settledAt: new Date() })
        .where(
          and(
            eq(emailChange.tokenHash, hashOf(token)),
            isNull(emailChange.settledAt),
            gt(emailChange.expiresAt, sql`now()`),
          ),
        )
        .returning();
      if (!change) throw new Refused();
      const { userId, newEmail, oldEmail, requestId } = change;
      // Someone who was given a staff role meanwhile is recovered by the officers instead.
      if (requestId && (await getActiveRoles(tx, userId)).some(needsMfa)) throw new Refused();
      if (await findAccount(tx, newEmail)) throw new Refused();
      const changed = await tx
        .update(user)
        .set({ email: newEmail, emailVerified: true, updatedAt: new Date() })
        .where(and(eq(user.id, userId), eq(user.email, oldEmail)))
        .returning({ id: user.id });
      if (!changed.length) throw new Refused();
      const contact = await tx
        .update(member)
        .set({ contactEmail: newEmail, updatedAt: new Date() })
        .where(
          and(
            eq(member.userId, userId),
            eq(sql`lower(${member.contactEmail})`, oldEmail.toLowerCase()),
          ),
        )
        .returning({ id: member.id });
      const ended = await tx
        .delete(session)
        .where(eq(session.userId, userId))
        .returning({ id: session.id });
      // Links to choose a password that are still waiting in the old mailbox.
      await tx.delete(verification).where(linksOf(userId));
      await recordAudit(tx, {
        actorId: requestId ? null : userId,
        action: 'email.changed',
        targetType: 'user',
        targetId: userId,
        metadata: {
          recovery: requestId !== null,
          sessions: ended.length,
          contactAddress: contact.length > 0,
        },
      });
      await queueMessage(tx, {
        kind: 'email.changed',
        to: userId,
        about: ['email_change', change.id],
        key: change.id,
      });
      return {
        ok: true as const,
        next: requestId ? await forgetPassword(tx, userId) : '/sign-in',
      };
    });
  } catch (error) {
    // Two people may take the same address at the same moment. Only one succeeds.
    const code = (error as { cause?: { code?: string } }).cause?.code;
    if (error instanceof Refused || code === '23505') return { ok: false };
    throw error;
  }
}

async function forgetPassword(tx: Transaction, userId: string) {
  await tx
    .delete(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
  return createPasswordLink(tx, userId, 1);
}
