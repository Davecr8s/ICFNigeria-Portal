import { z } from 'zod';
import type { Transaction } from '@/platform/database/client';
import { approvalRequest, type approvalKinds } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { holdersOf } from '@/platform/permissions/active-roles';
import {
  decide,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { NoticeError } from './errors';

export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new NoticeError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(500);

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, ...anyOf: Permission[]) {
  if (!anyOf.some((permission) => decide(actor, permission) === 'allowed'))
    throw new NoticeError('not_allowed');
}
export function confirmed(actor: Actor) {
  if (!recentlyConfirmed(actor)) throw new NoticeError('confirmation_needed');
}

/** Today in Lagos, which is one hour ahead of UTC all year. */
export const today = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

export async function askApproval(
  tx: Transaction,
  actor: Actor,
  kind: (typeof approvalKinds)[number],
  why: string,
) {
  const [request] = await tx
    .insert(approvalRequest)
    .values({ kind, requiredApprovals: 1, requestedBy: actor.userId, reason: why })
    .returning({ id: approvalRequest.id });
  return request!.id;
}

/** Tells everyone in these offices once, except the people who worked on it. */
export async function tellOffices(
  tx: Transaction,
  offices: readonly Role[],
  except: readonly string[],
  message: Omit<Parameters<typeof queueMessage>[1], 'to'>,
) {
  const people = new Set((await Promise.all(offices.map((role) => holdersOf(tx, role)))).flat());
  for (const to of people) if (!except.includes(to)) await queueMessage(tx, { ...message, to });
}
