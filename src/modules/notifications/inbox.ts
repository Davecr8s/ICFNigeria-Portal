import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import { member, memberNotice, notification, storedFile } from '@/platform/database/schema';
import { refusals, type Refusal } from '@/platform/files/kinds';
import { isMessageKind, messageKind } from '@/platform/messages/kinds';
import type { Actor } from '@/platform/permissions/policy';

export const inboxSize = 50;
const mine = (actor: Actor) =>
  and(eq(notification.recipientUserId, actor.userId), eq(notification.inPortal, true));

/** The person's own latest messages. Nobody else's can be asked for. */
export async function getInbox(db: Database, actor: Actor) {
  const rows = await db
    .select({
      id: notification.id,
      kind: notification.kind,
      createdAt: notification.createdAt,
      readAt: notification.readAt,
      fileName: storedFile.originalName,
      refusal: storedFile.refusal,
      notice: memberNotice.title,
    })
    .from(notification)
    .leftJoin(
      storedFile,
      and(
        eq(notification.targetType, 'file'),
        eq(sql`${storedFile.id}::text`, notification.targetId),
        eq(storedFile.uploadedBy, actor.userId),
      ),
    )
    // The words of a notice open only while the person has a membership that notices are for.
    .leftJoin(
      memberNotice,
      and(
        eq(notification.kind, 'notice.published'),
        eq(sql`${memberNotice.id}::text`, notification.targetId),
        sql`exists (select 1 from ${member} where ${member.userId} = ${actor.userId}
          and ${member.chapterStatus} not in ('suspended', 'closed'))`,
      ),
    )
    .where(mine(actor))
    .orderBy(desc(notification.createdAt))
    .limit(inboxSize);
  return rows.flatMap(({ kind, refusal, ...row }) => {
    if (!isMessageKind(kind)) return [];
    const { heading } = messageKind(kind);
    return { ...row, heading, detail: refusal ? refusals[refusal as Refusal] : null };
  });
}

export async function countUnread(db: Database, actor: Actor): Promise<number> {
  const [row] = await db
    .select({ unread: count() })
    .from(notification)
    .where(and(mine(actor), isNull(notification.readAt)));
  return row!.unread;
}

export async function markAllRead(db: Database, actor: Actor): Promise<void> {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(mine(actor), isNull(notification.readAt)));
}
