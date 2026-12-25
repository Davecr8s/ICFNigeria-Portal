import { and, eq, inArray } from 'drizzle-orm';
import type { Executor, Transaction } from '@/platform/database/client';
import { approvalRequest, auditEvent } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { holdersOf } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import type { EventRow } from './shared';

/** The Board gave approval to the first. The others step in while that person is away (decision 28). */
export const approverRoles = [
  'membership_director',
  'finance_director',
  'education_director',
  'it_admin',
] as const satisfies readonly Role[];
export const mainApprover = approverRoles[0];

/** Opens a request and tells the approver. If nobody holds that role, everyone who may step in is told. */
export async function askApproval(
  tx: Transaction,
  actor: Actor,
  eventId: string,
  kind: 'event_publication' | 'event_change',
  why: string,
): Promise<string> {
  const [request] = await tx
    .insert(approvalRequest)
    .values({ kind, requiredApprovals: 1, requestedBy: actor.userId, reason: why })
    .returning({ id: approvalRequest.id });
  let people = await holdersOf(tx, mainApprover);
  if (!people.length)
    people = (await Promise.all(approverRoles.slice(1).map((role) => holdersOf(tx, role)))).flat();
  for (const person of new Set(people))
    if (person !== actor.userId)
      await queueMessage(tx, {
        kind: 'event.approval_waiting',
        to: person,
        about: ['event', eventId],
        key: request!.id,
      });
  return request!.id;
}

/** Everyone who drafted, changed or sent the event. None of them may decide about it. */
export async function editorsOf(db: Executor, row: Pick<EventRow, 'id' | 'createdBy'>) {
  const rows = await db
    .selectDistinct({ id: auditEvent.actorId })
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.targetType, 'event'),
        eq(auditEvent.targetId, row.id),
        inArray(auditEvent.action, [
          'event.drafted',
          'event.changed',
          'event.sent',
          'event.change_sent',
        ]),
      ),
    );
  return new Set([row.createdBy, ...rows.flatMap(({ id }) => id ?? [])]);
}
