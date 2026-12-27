import { createEmailVerificationToken } from 'better-auth/api';
import { and, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { createEmailChangeLink } from '../auth/email-change';
import { createActivationLink, createGuestLink, createPasswordLink } from '../auth/links';
import { isDeployed, isTestIdentity } from '../auth/test-identity';
import { getEnv } from '../config/env';
import type { Database, Executor } from '../database/client';
import { emailChange, eventGuest, notification, supportRequest, user } from '../database/schema';
import { mayGetEmail, type EmailSender } from '../email/email';
import { JobError } from '../jobs/run';
import { isMessageKind, messageKind, type MessageKind } from './kinds';
import { mayReceive, type Mailbox } from './queue';
import { renderMessage } from './render';
import { quoteRequest } from './support';

/** An attempt older than this was cut off, so another may take over. Longer than any send should take. */
export const claimSeconds = 120;

type Person = { id: string; email: string; emailVerified: boolean };

/** Shared mailboxes are settings, so a change applies to messages that are still waiting. */
export const mailboxAddress = (name: Mailbox) =>
  ({ membership: getEnv().MEMBERSHIP_ALERT_EMAIL, support: getEnv().SUPPORT_EMAIL })[name];

async function linkFor(
  db: Database,
  kind: MessageKind,
  targetId: string,
  person: Person | undefined,
  changeId: string | undefined,
  guestId: string | null,
): Promise<string | null> {
  const { APP_URL, AUTH_SECRET } = getEnv();
  const hours = kind.linkHours ?? 1;
  switch (kind.action?.link) {
    case 'password':
      if (!person) throw new Error('A password link needs a person');
      return createPasswordLink(db, person.id, hours, kind.action.purpose);
    case 'confirm_email': {
      if (!person) throw new Error('A confirmation link needs a person');
      const token = await createEmailVerificationToken(
        AUTH_SECRET,
        person.email,
        undefined,
        hours * 3600,
        { userId: person.id },
      );
      const query = new URLSearchParams({ token, callbackURL: '/verify-email?confirmed=1' });
      return `${APP_URL}/api/auth/verify-email?${query}`;
    }
    case 'change_email':
      if (!changeId) throw new Error('This link needs a change of address');
      return createEmailChangeLink(db, changeId);
    case 'activation':
      return createActivationLink(targetId);
    // A member signs in. A guest has no account, so the link itself opens the place.
    case 'event_place':
      return guestId ? createGuestLink(guestId) : `${APP_URL}/sign-in`;
    case 'sign_in':
      return `${APP_URL}/sign-in`;
    default:
      return null;
  }
}

/**
 * Sends one message. One worker claims it first, so two cannot send it together. The key is the same on
 * every attempt. Without a provider the message is held, not lost: housekeeping queues it again later.
 */
export function createDelivery(
  db: Database,
  sender: EmailSender | null,
  /** Whether a message that is sent only if needed still is. Platform code cannot know that by itself. */
  stillNeeded: (target: {
    type: string;
    id: string;
    kind: string;
    userId: string | null;
  }) => Promise<boolean> = async () => false,
) {
  return async ({ notificationId }: { notificationId: string }): Promise<string> => {
    const settle = async (
      status: 'queued' | 'held' | 'sent' | 'cancelled',
      lastError: string | null,
      executor: Executor = db,
    ) => {
      await executor
        .update(notification)
        .set({
          status,
          lastError,
          settledAt: status === 'sent' || status === 'cancelled' ? new Date() : null,
        })
        .where(and(eq(notification.id, notificationId), eq(notification.status, 'sending')));
      return lastError ?? status;
    };

    const [message] = await db
      .update(notification)
      .set({
        status: 'sending',
        claimedAt: sql`now()`,
        attempts: sql`${notification.attempts} + 1`,
      })
      .where(
        and(
          eq(notification.id, notificationId),
          or(
            inArray(notification.status, ['queued', 'held']),
            and(
              eq(notification.status, 'sending'),
              lt(notification.claimedAt, sql`now() - make_interval(secs => ${claimSeconds})`),
            ),
          ),
        ),
      )
      .returning();
    if (!message) {
      const [current] = await db
        .select({ status: notification.status })
        .from(notification)
        .where(eq(notification.id, notificationId));
      if (current?.status === 'sending') throw new JobError('being_sent');
      return 'nothing_to_send';
    }

    if (!isMessageKind(message.kind)) return settle('cancelled', 'unknown_kind');
    const kind = messageKind(message.kind);
    const [person] = message.recipientUserId
      ? await db
          .select({ id: user.id, email: user.email, emailVerified: user.emailVerified })
          .from(user)
          .where(eq(user.id, message.recipientUserId))
      : [];
    const mailbox = message.recipientMailbox;
    const [guest] = message.recipientGuestId
      ? await db
          .select({ email: eventGuest.email })
          .from(eventGuest)
          .where(eq(eventGuest.id, message.recipientGuestId))
      : [];
    if (!person && !mailbox && !guest) return settle('cancelled', 'no_recipient');
    // A message about a change of address goes to one of its two addresses, whichever is in use by now.
    const [change] = kind.sentTo
      ? await db.select().from(emailChange).where(eq(emailChange.id, message.targetId))
      : [];
    if (kind.sentTo && !change) return settle('cancelled', 'no_recipient');
    if (kind.sentTo === 'new_address' && (change!.settledAt || change!.expiresAt < new Date()))
      return settle('cancelled', 'not_needed');
    const [question] = kind.quotes
      ? await db.select().from(supportRequest).where(eq(supportRequest.id, message.targetId))
      : [];
    if (kind.quotes && (!question || question.erasedAt)) return settle('cancelled', 'not_needed');
    const address = change
      ? change[kind.sentTo === 'new_address' ? 'newEmail' : 'oldEmail']
      : (person?.email ?? guest?.email ?? mailboxAddress(mailbox!));
    if (!address) return settle('held', 'no_mailbox');
    if (isDeployed(getEnv().APP_ENV) && isTestIdentity(address))
      return settle('cancelled', 'test_address');
    if (!mayGetEmail(getEnv(), address)) return settle('cancelled', 'not_a_tester');
    if (person && !(await mayReceive(db, kind.stream, person.id)))
      return settle('cancelled', 'not_agreed');
    if (kind.action?.link === 'confirm_email' && person?.emailVerified)
      return settle('cancelled', 'not_needed');
    const age = Date.now() - message.createdAt.getTime();
    if (kind.staleAfterHours && age > kind.staleAfterHours * 3_600_000)
      return settle('cancelled', 'too_old');
    if (!sender) return settle('held', 'not_configured');

    // The last thing before sending: the dues may have been settled since this was queued.
    if (
      kind.onlyIfNeeded &&
      !(await stillNeeded({
        type: message.targetType,
        id: message.targetId,
        kind: message.kind,
        userId: message.recipientUserId,
      }))
    )
      return settle('cancelled', 'not_needed');

    try {
      const link = await linkFor(
        db,
        kind,
        message.targetId,
        person,
        change?.id,
        message.recipientGuestId,
      );
      await sender.send({
        key: `${message.kind}-${message.id}`,
        stream: kind.stream,
        to: address,
        ...renderMessage(kind, link, Boolean(guest), question && quoteRequest(question)),
      });
    } catch {
      await settle('queued', 'not_sent');
      throw new JobError('not_sent');
    }
    // The email has it now, so the portal keeps no second copy.
    if (question)
      return db.transaction(async (tx) => {
        await tx
          .update(supportRequest)
          .set({ fullName: null, email: null, subject: null, message: null, erasedAt: new Date() })
          .where(eq(supportRequest.id, question.id));
        return settle('sent', null, tx);
      });
    return settle('sent', null);
  };
}
