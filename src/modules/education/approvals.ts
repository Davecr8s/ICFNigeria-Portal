import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Transaction } from '@/platform/database/client';
import { approvalDecision, approvalRequest, event, eventChange } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { EventError } from './errors';
import { endWaitingChange, pictureReady, placesTaken, tellEveryone, waitingChange } from './events';
import { approverRoles, editorsOf, mainApprover } from './requests';
import { followInZoom } from './zoom-sync';
import { audit, authorise, lockEvent, parse, reason, type EventRow } from './shared';

/** Which role the person acts in, read again now, and why they step in. */
async function actingFor(tx: Transaction, actor: Actor, row: EventRow, away: string | null) {
  const held = await getActiveRoles(tx, actor.userId);
  const role = approverRoles.find((one) => held.includes(one));
  if (!role) throw new EventError('not_allowed');
  if ((await editorsOf(tx, row)).has(actor.userId)) throw new EventError('own_request');
  const standIn = role !== mainApprover;
  if (standIn && !away) throw new EventError('reason_away');
  return {
    role,
    standIn,
    words: (why: string) =>
      standIn ? `${why} (Standing in for the Membership Director: ${away})` : why,
  };
}
async function tellMain(tx: Transaction, actor: Actor, eventId: string, key: string) {
  for (const person of await holdersOf(tx, mainApprover))
    if (person !== actor.userId)
      await queueMessage(tx, {
        kind: 'event.stand_in',
        to: person,
        about: ['event', eventId],
        key,
      });
}

const away = z.preprocess(
  (value) => (value === '' || value === undefined ? null : value),
  reason.nullable(),
);
const decision = z.object({
  event: z.uuid(),
  // The request on screen, so that a decision covers what the person read.
  request: z.uuid(),
  decision: z.enum(['approved', 'returned']),
  reason,
  away,
});

/** Decides about a draft, or about new details for a published event. */
export async function decideEvent(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:approve');
  const data = parse(decision, input);
  if (!recentlyConfirmed(actor)) throw new EventError('confirmation_needed');
  return db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    const change = await waitingChange(tx, row.id);
    const requestId = row.status === 'draft' ? row.approvalRequestId : change?.approvalRequestId;
    if (!requestId) throw new EventError('not_open');
    if (requestId !== data.request) throw new EventError('changed');
    const acting = await actingFor(tx, actor, row, data.away);
    const next = change ?? row;
    const now = new Date();
    if (data.decision === 'approved') {
      if (next.startsAt <= now) throw new EventError('in_past');
      if (!(await pictureReady(tx, next.imageFileId))) throw new EventError('file_not_ready');
      if (change && change.capacity < (await placesTaken(tx, row.id)))
        throw new EventError('too_few_places');
    }
    await tx.insert(approvalDecision).values({
      requestId,
      decidedBy: actor.userId,
      actingRole: acting.role,
      decision: data.decision,
      reason: acting.words(data.reason),
    });
    if (change && data.decision === 'approved') {
      const { description, hostName, startsAt, endsAt, capacity, imageFileId, imageAlt } = change;
      await tx
        .update(event)
        .set({
          ...{ description, hostName, startsAt, endsAt, capacity, imageFileId, imageAlt },
          updatedAt: now,
        })
        .where(eq(event.id, row.id));
      if (+startsAt !== +row.startsAt || +endsAt !== +row.endsAt)
        await tellEveryone(tx, row.id, 'event.rescheduled', change.id);
      await followInZoom(tx, row.id);
    } else if (!change)
      await tx
        .update(event)
        .set(
          data.decision === 'approved'
            ? { status: 'published', publishedAt: now, updatedAt: now }
            : { approvalRequestId: null, updatedAt: now },
        )
        .where(eq(event.id, row.id));
    if (change)
      await tx
        .update(eventChange)
        .set({ status: data.decision === 'approved' ? 'applied' : 'returned', settledAt: now })
        .where(eq(eventChange.id, change.id));
    await audit(
      tx,
      actor.userId,
      row.id,
      change ? `event.change_${data.decision}` : `event.${data.decision}`,
      {
        reason: acting.words(data.reason),
        metadata: { request: requestId, role: acting.role, standIn: acting.standIn },
      },
    );
    const [request] = await tx
      .select({ by: approvalRequest.requestedBy })
      .from(approvalRequest)
      .where(eq(approvalRequest.id, requestId));
    await queueMessage(tx, {
      kind: 'event.approval_decided',
      to: request!.by,
      about: ['event', row.id],
      key: requestId,
    });
    if (acting.standIn) await tellMain(tx, actor, row.id, requestId);
    return data.decision;
  });
}

/** Ends a published event before it is over. Everyone with a place is told. It cannot be opened again. */
export async function cancelEvent(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'event:approve');
  const data = parse(z.object({ event: z.uuid(), reason, away }), input);
  if (!recentlyConfirmed(actor)) throw new EventError('confirmation_needed');
  await db.transaction(async (tx) => {
    const row = await lockEvent(tx, data.event);
    const now = new Date();
    if (row.status !== 'published' || row.endsAt <= now) throw new EventError('not_open');
    const acting = await actingFor(tx, actor, row, data.away);
    await endWaitingChange(tx, row.id);
    await tx
      .update(event)
      .set({
        status: 'cancelled',
        cancelledAt: now,
        cancelReason: acting.words(data.reason),
        updatedAt: now,
      })
      .where(eq(event.id, row.id));
    await audit(tx, actor.userId, row.id, 'event.cancelled', {
      reason: acting.words(data.reason),
      metadata: { role: acting.role, standIn: acting.standIn },
    });
    await tellEveryone(tx, row.id, 'event.cancelled', 'cancelled');
    await followInZoom(tx, row.id);
    await queueMessage(tx, {
      kind: 'event.approval_decided',
      to: row.createdBy,
      about: ['event', row.id],
      key: `cancelled:${row.id}`,
    });
    if (acting.standIn) await tellMain(tx, actor, row.id, `cancelled:${row.id}`);
  });
}
