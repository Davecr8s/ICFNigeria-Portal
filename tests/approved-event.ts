import { eq } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import { approvalDecision, approvalRequest, event } from '@/platform/database/schema';

const eventStart = new Date('2026-03-14T17:00:00Z');

/** An invented event, approved by someone else. In the past unless told: the portal refuses to publish one that has begun. */
export async function approvedEvent(
  db: Database,
  title: string,
  drafterId: string,
  approverId: string,
  startsAt = eventStart,
  guestsAllowed = false,
  capacity = 50,
): Promise<string> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(event)
      .values({
        title,
        description: 'An invented evening about listening.',
        hostName: 'Host Example',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 90 * 60_000),
        timeZone: 'Africa/Lagos',
        visibility: guestsAllowed ? 'public' : 'members',
        guestsAllowed,
        capacity,
        createdBy: drafterId,
      })
      .returning();
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'event_publication',
        requestedBy: drafterId,
        requiredApprovals: 1,
        reason: 'For a test',
      })
      .returning();
    const this_ = eq(event.id, row!.id);
    await tx.update(event).set({ approvalRequestId: request!.id }).where(this_);
    await tx.insert(approvalDecision).values({
      requestId: request!.id,
      decidedBy: approverId,
      actingRole: 'membership_director',
      decision: 'approved',
      reason: 'For a test',
    });
    await tx.update(event).set({ status: 'published', publishedAt: new Date() }).where(this_);
    return row!.id;
  });
}
