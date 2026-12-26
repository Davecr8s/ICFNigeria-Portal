import { and, asc, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { withinLimit } from '@/platform/auth/limits';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  member,
  privacyKinds,
  privacyRequest,
  privacyRequestStep,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdRoles } from '@/platform/permissions/active-roles';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { IdentityError } from './errors';
import { authorise, holdersOf, isUniqueViolation, parse } from './shared';

type Row = typeof privacyRequest.$inferSelect;
export type PrivacyKind = Row['kind'];
export type PrivacyStatus = Row['status'];

export const privacyKindNames: Record<PrivacyKind, string> = {
  correction: 'Correct something',
  copy: 'Get a copy of my data',
  deletion: 'Delete some or all of my data',
  limit: 'Limit how my data is used',
};
export const privacyStatusNames: Record<PrivacyStatus, string> = {
  received: 'Received',
  assigned: 'Being handled',
  done: 'Done',
  declined: 'Not done',
  withdrawn: 'Withdrawn',
};
const stillOpen = 'Open';
export const privacyFilters = [stillOpen, ...Object.values(privacyStatusNames)];
export const privacyPageSize = 20;

const audit = (
  tx: Transaction,
  actor: Actor,
  row: Row,
  action: string,
  metadata: Record<string, string | null> = {},
) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action,
    targetType: 'privacy_request',
    targetId: row.id,
    metadata: { kind: row.kind, ...metadata },
  });

/** DRAFT until D15 and D21: the people who may handle a request, in Membership. */
async function teamOf(db: Executor) {
  return [
    ...new Set([
      ...(await holdersOf(db, 'membership_director')),
      ...(await holdersOf(db, 'membership_support')),
    ]),
  ];
}

const words = z.string().trim().min(10).max(2000);

/** Anyone who can sign in may ask, whatever their status. */
export async function askPrivacy(db: Database, actor: Actor, input: unknown): Promise<string> {
  const data = parse(z.object({ kind: z.enum(privacyKinds), details: words }), input);
  if (!(await withinLimit(db, 'askPrivacy', actor.userId))) throw new IdentityError('too_many');
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(privacyRequest)
        .values({ userId: actor.userId, kind: data.kind, details: data.details })
        .returning();
      await tx
        .insert(privacyRequestStep)
        .values({ requestId: row!.id, status: 'received', actorId: actor.userId });
      await audit(tx, actor, row!, 'privacy_request.received');
      for (const to of await teamOf(tx))
        if (to !== actor.userId)
          await queueMessage(tx, {
            kind: 'privacy.request_waiting',
            to,
            about: ['privacy_request', row!.id],
            key: row!.id,
          });
      return row!.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new IdentityError('already_requested');
    throw error;
  }
}

/** The person's own requests, without the notes that staff wrote for each other. */
export const listOwnPrivacy = (db: Database, actor: Actor) =>
  db
    .select({
      id: privacyRequest.id,
      kind: privacyRequest.kind,
      details: privacyRequest.details,
      status: privacyRequest.status,
      createdAt: privacyRequest.createdAt,
      settledAt: privacyRequest.settledAt,
      answer: privacyRequest.answer,
    })
    .from(privacyRequest)
    .where(eq(privacyRequest.userId, actor.userId))
    .orderBy(desc(privacyRequest.createdAt))
    .limit(20);

async function lockOpen(tx: Transaction, id: string): Promise<Row> {
  const [row] = await tx
    .select()
    .from(privacyRequest)
    .where(eq(privacyRequest.id, id))
    .for('update');
  if (!row) throw new IdentityError('not_found');
  if (row.settledAt) throw new IdentityError('not_open');
  return row;
}

export async function withdrawPrivacy(db: Database, actor: Actor, input: unknown) {
  const { request } = parse(z.object({ request: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const [own] = await tx
      .select({ id: privacyRequest.id })
      .from(privacyRequest)
      .where(and(eq(privacyRequest.id, request), eq(privacyRequest.userId, actor.userId)));
    // Someone else's and a missing one look the same.
    if (!own) throw new IdentityError('not_found');
    const row = await lockOpen(tx, request);
    await tx
      .update(privacyRequest)
      .set({ status: 'withdrawn', settledBy: actor.userId, settledAt: new Date() })
      .where(eq(privacyRequest.id, row.id));
    await tx
      .insert(privacyRequestStep)
      .values({ requestId: row.id, status: 'withdrawn', actorId: actor.userId });
    await audit(tx, actor, row, 'privacy_request.withdrawn');
  });
}

const assignee = alias(user, 'assignee');

/** Never the reader's own: they follow those on their own page, without the notes. */
export async function listPrivacy(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'privacy_request:handle');
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted: SQL = and(
    ne(privacyRequest.userId, actor.userId),
    status === stillOpen ? isNull(privacyRequest.settledAt) : undefined,
    status && status !== stillOpen
      ? sql`${privacyRequest.status} = ${Object.entries(privacyStatusNames).find(([, name]) => name === status)?.[0] ?? ''}`
      : undefined,
    q ? or(sql`${user.name} ilike ${text}`, sql`${user.email} ilike ${text}`) : undefined,
  )!;
  const rows = await db
    .select({
      id: privacyRequest.id,
      kind: privacyRequest.kind,
      status: privacyRequest.status,
      createdAt: privacyRequest.createdAt,
      name: user.name,
      owner: assignee.name,
    })
    .from(privacyRequest)
    .innerJoin(user, eq(user.id, privacyRequest.userId))
    .leftJoin(assignee, eq(assignee.id, privacyRequest.assignedTo))
    .where(wanted)
    // Open ones first, and of those the oldest.
    .orderBy(
      sql`${privacyRequest.settledAt} desc nulls first`,
      asc(privacyRequest.createdAt),
      asc(privacyRequest.id),
    )
    .limit(privacyPageSize)
    .offset((page - 1) * privacyPageSize);
  const [count] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(privacyRequest)
    .innerJoin(user, eq(user.id, privacyRequest.userId))
    .where(wanted);
  return { rows, total: count!.total };
}

export const countOpenPrivacy = (db: Database, actor: Actor) => {
  authorise(actor, 'privacy_request:handle');
  return db.$count(
    privacyRequest,
    and(isNull(privacyRequest.settledAt), ne(privacyRequest.userId, actor.userId)),
  );
};

export async function getPrivacy(db: Database, actor: Actor, id: string) {
  authorise(actor, 'privacy_request:handle');
  if (!z.uuid().safeParse(id).success) return null;
  const [found] = await db
    .select({
      request: privacyRequest,
      name: user.name,
      email: user.email,
      memberId: member.id,
      chapterId: member.chapterId,
    })
    .from(privacyRequest)
    .innerJoin(user, eq(user.id, privacyRequest.userId))
    .leftJoin(member, eq(member.userId, privacyRequest.userId))
    .where(and(eq(privacyRequest.id, id), ne(privacyRequest.userId, actor.userId)));
  if (!found) return null;
  const { request, ...person } = found;
  const by = alias(user, 'by');
  const steps = await db
    .select({
      id: privacyRequestStep.id,
      status: privacyRequestStep.status,
      note: privacyRequestStep.note,
      at: privacyRequestStep.createdAt,
      by: by.name,
      owner: assignee.name,
    })
    .from(privacyRequestStep)
    .innerJoin(by, eq(by.id, privacyRequestStep.actorId))
    .leftJoin(assignee, eq(assignee.id, privacyRequestStep.assignedTo))
    .where(eq(privacyRequestStep.requestId, id))
    .orderBy(asc(privacyRequestStep.createdAt));
  const team = (await teamOf(db)).filter((member) => member !== request.userId);
  return {
    ...person,
    id: request.id,
    kind: request.kind,
    details: request.details,
    status: request.status,
    createdAt: request.createdAt,
    answer: request.answer,
    assignedTo: request.assignedTo,
    open: request.settledAt === null,
    steps,
    team: team.length
      ? await db
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(inArray(user.id, team))
          .orderBy(asc(user.name))
      : [],
  };
}
export type PrivacyView = NonNullable<Awaited<ReturnType<typeof getPrivacy>>>;

/** Gives a request to someone in the team, never to the person it is about. */
export async function assignPrivacy(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'privacy_request:handle');
  const data = parse(
    z.object({
      request: z.uuid(),
      owner: z.string().min(1).max(100),
      note: z
        .string()
        .trim()
        .max(1000)
        .optional()
        .transform((value) => value || null),
    }),
    input,
  );
  await db.transaction(async (tx) => {
    await holdRoles(tx);
    const row = await lockOpen(tx, data.request);
    if (row.userId === actor.userId) throw new IdentityError('own_request');
    if (data.owner === row.userId || !(await teamOf(tx)).includes(data.owner))
      throw new IdentityError('not_team');
    await tx
      .update(privacyRequest)
      .set({ status: 'assigned', assignedTo: data.owner })
      .where(eq(privacyRequest.id, row.id));
    await tx.insert(privacyRequestStep).values({
      requestId: row.id,
      status: 'assigned',
      assignedTo: data.owner,
      note: data.note,
      actorId: actor.userId,
    });
    await audit(tx, actor, row, 'privacy_request.assigned', { assignedTo: data.owner });
  });
}

/** Open requests that somebody looks after. A request by `to` cannot go to them. */
export async function openPrivacyOf(db: Executor, from: string, to: string | null) {
  const rows = await db
    .select({ id: privacyRequest.id, userId: privacyRequest.userId })
    .from(privacyRequest)
    .where(and(eq(privacyRequest.assignedTo, from), isNull(privacyRequest.settledAt)))
    .orderBy(asc(privacyRequest.createdAt));
  return rows.map((row) => ({ id: row.id, reference: null, stays: row.userId === to }));
}

/** At a handover. The caller has already changed the roles and holds the lock on them. */
export async function movePrivacy(
  tx: Transaction,
  { from, to, by, handover }: { from: string; to: string; by: string; handover: string },
) {
  const moved = [];
  for (const one of await openPrivacyOf(tx, from, to)) {
    const [row] = await tx
      .select()
      .from(privacyRequest)
      .where(eq(privacyRequest.id, one.id))
      .for('update');
    if (!row || row.settledAt) continue; // Answered a moment ago.
    moved.push(one);
    if (one.stays) continue;
    await tx.update(privacyRequest).set({ assignedTo: to }).where(eq(privacyRequest.id, row.id));
    await tx
      .insert(privacyRequestStep)
      .values({ requestId: row.id, status: 'assigned', assignedTo: to, actorId: by });
    await recordAudit(tx, {
      actorId: by,
      action: 'privacy_request.assigned',
      targetType: 'privacy_request',
      targetId: row.id,
      metadata: { assignedTo: to, handover },
    });
  }
  return moved;
}

/** Records what was done and tells the person. The portal deletes and changes nothing by itself. */
export async function closePrivacy(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'privacy_request:close');
  const data = parse(
    z.object({ request: z.uuid(), outcome: z.enum(['done', 'declined']), answer: words }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new IdentityError('confirmation_needed');
  await db.transaction(async (tx) => {
    const row = await lockOpen(tx, data.request);
    if (row.userId === actor.userId) throw new IdentityError('own_request');
    // The role may have been taken away while this waited.
    if (!(await getActiveRoles(tx, actor.userId)).includes('membership_director'))
      throw new IdentityError('not_allowed');
    if (row.status !== 'assigned') throw new IdentityError('not_assigned');
    await tx
      .update(privacyRequest)
      .set({
        status: data.outcome,
        answer: data.answer,
        settledBy: actor.userId,
        settledAt: new Date(),
      })
      .where(eq(privacyRequest.id, row.id));
    await tx
      .insert(privacyRequestStep)
      .values({ requestId: row.id, status: data.outcome, actorId: actor.userId });
    await audit(tx, actor, row, `privacy_request.${data.outcome}`);
    await queueMessage(tx, {
      kind: 'privacy.request_answered',
      to: row.userId,
      about: ['privacy_request', row.id],
      key: row.id,
    });
  });
}
