import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { Executor, Transaction } from '../database/client';
import { notification, optionalMessageChoice } from '../database/schema';
import { enqueue } from '../jobs/client';
import { messageKind, type MessageKindName } from './kinds';

/**
 * Records one message and queues its email, in the caller's transaction. Asking twice with the same
 * `key` for the same person and kind makes one message. Returns false then.
 */
export async function queueMessage(
  tx: Transaction,
  message: {
    kind: MessageKindName;
    to: string;
    about: readonly [type: string, id: string];
    key: string;
  },
): Promise<boolean> {
  const kind = messageKind(message.kind);
  if (!(await mayReceive(tx, kind.stream, message.to))) return false;
  const id = randomUUID();
  const rows = await tx
    .insert(notification)
    .values({
      id,
      dedupeKey: `${message.kind}:${message.to}:${message.key}`,
      kind: message.kind,
      recipientUserId: message.to,
      targetType: message.about[0],
      targetId: message.about[1],
      byEmail: kind.byEmail,
      inPortal: kind.inPortal,
      ...(!kind.byEmail && { status: 'sent' as const, settledAt: new Date() }),
    })
    .onConflictDoNothing()
    .returning({ id: notification.id });
  if (!rows.length) return false;
  if (kind.byEmail) await enqueue(tx, 'message.send', { notificationId: id }, id);
  return true;
}

/** Messages about a person's own account always go. Optional ones need their latest answer to be yes. */
export async function mayReceive(
  db: Executor,
  stream: 'transactional' | 'optional',
  userId: string,
): Promise<boolean> {
  if (stream === 'transactional') return true;
  const [latest] = await db
    .select({ agreed: optionalMessageChoice.agreed })
    .from(optionalMessageChoice)
    .where(eq(optionalMessageChoice.userId, userId))
    .orderBy(desc(optionalMessageChoice.chosenAt))
    .limit(1);
  return latest?.agreed === true;
}
