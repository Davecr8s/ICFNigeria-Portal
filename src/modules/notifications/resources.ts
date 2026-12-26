import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  memberResource,
  storedFile,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { decide, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { decideOwnInStanding } from '@/platform/permissions/standing';
import { NoticeError } from './errors';
import { askApproval, authorise, confirmed, parse, reason, tellOffices } from './shared';

export const resourcesOpen = () => getEnv().RESOURCES_MODE === 'open';
function mustBeOpen() {
  if (!resourcesOpen()) throw new NoticeError('closed');
}
type Resource = typeof memberResource.$inferSelect;
export type ResourceStatus = 'waiting' | 'returned' | 'withdrawn' | 'published' | 'removed';

/** The Membership Director decides. What they added themselves can go to the President or the Secretary. */
const decidersOf = (addedAs: Resource['addedAs']): readonly Role[] =>
  addedAs === 'membership_director'
    ? ['membership_director', 'president', 'secretary']
    : ['membership_director'];
const officeFor = (actor: Actor, row: Pick<Resource, 'addedAs' | 'addedBy'>) =>
  row.addedBy === actor.userId
    ? undefined
    : decidersOf(row.addedAs).find((role) => actor.roles.includes(role));

const note = (db: Executor, actor: Actor, id: string, what: string, why?: string) =>
  recordAudit(db, {
    actorId: actor.userId,
    action: `resource.${what}`,
    targetType: 'member_resource',
    targetId: id,
    ...(why && { reason: why }),
  });

const address = z
  .url({ protocol: /^https$/, hostname: /^(?=.*[a-z])[a-z0-9-]+(\.[a-z0-9-]+)+$/i })
  .max(500)
  .refine((value) => {
    const { username, password } = new URL(value);
    return !username && !password;
  });
const input = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(5).max(500),
    url: z.union([z.literal('').transform(() => null), address]).default(null),
    file: z.uuid().nullable().default(null),
    reason,
  })
  .refine((data) => Boolean(data.url) !== Boolean(data.file));

/** A PDF or a web address. Members see nothing until somebody else approved it. */
export async function addResource(db: Database, actor: Actor, raw: unknown): Promise<string> {
  authorise(actor, 'resource:draft');
  mustBeOpen();
  const { reason: why, file, ...data } = parse(input, raw);
  const addedAs = actor.roles.includes('membership_director')
    ? 'membership_director'
    : 'membership_support';
  return db.transaction(async (tx) => {
    if (file) {
      const [stored] = await tx.select().from(storedFile).where(eq(storedFile.id, file));
      const used = await tx.$count(memberResource, eq(memberResource.fileId, file));
      if (
        used ||
        stored?.kind !== 'member_resource' ||
        stored.uploadedBy !== actor.userId ||
        stored.scanStatus === 'rejected' ||
        stored.removedAt
      )
        throw new NoticeError('invalid_input');
    }
    const approvalRequestId = await askApproval(tx, actor, 'member_resource', why);
    const [row] = await tx
      .insert(memberResource)
      .values({ ...data, fileId: file, addedBy: actor.userId, addedAs, approvalRequestId })
      .returning({ id: memberResource.id });
    await note(tx, actor, row!.id, 'added', why);
    await tellOffices(tx, decidersOf(addedAs), [actor.userId], {
      kind: 'resource.request_waiting',
      about: ['member_resource', row!.id],
      key: row!.id,
    });
    return row!.id;
  });
}

async function lock(tx: Transaction, id: string) {
  const [resource] = await tx
    .select()
    .from(memberResource)
    .where(eq(memberResource.id, id))
    .for('update');
  if (!resource) throw new NoticeError('not_found');
  const [asked] = await tx
    .select({ withdrawn: approvalRequest.withdrawnAt, decision: approvalDecision.decision })
    .from(approvalRequest)
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(eq(approvalRequest.id, resource.approvalRequestId));
  return { resource, waiting: !asked!.withdrawn && !asked!.decision };
}

export async function decideResource(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'resource:approve');
  confirmed(actor);
  mustBeOpen();
  const data = parse(
    z.object({ resource: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    raw,
  );
  await db.transaction(async (tx) => {
    const { resource: row, waiting } = await lock(tx, data.resource);
    if (!waiting) throw new NoticeError('not_open');
    if (row.addedBy === actor.userId) throw new NoticeError('own_work');
    const actingRole = officeFor(actor, row);
    if (!actingRole) throw new NoticeError('other_office');
    if (data.decision === 'approved' && row.fileId) {
      const [file] = await tx.select().from(storedFile).where(eq(storedFile.id, row.fileId));
      if (file!.scanStatus !== 'clean' || file!.removedAt) throw new NoticeError('file_not_ready');
    }
    await tx.insert(approvalDecision).values({
      requestId: row.approvalRequestId,
      decidedBy: actor.userId,
      actingRole,
      decision: data.decision,
      reason: data.reason,
    });
    if (data.decision === 'approved')
      await tx
        .update(memberResource)
        .set({ publishedAt: new Date() })
        .where(eq(memberResource.id, row.id));
    await note(tx, actor, row.id, data.decision, data.reason);
    await queueMessage(tx, {
      kind: 'resource.settled',
      to: row.addedBy,
      about: ['member_resource', row.id],
      key: row.id,
    });
  });
}

/** Takes back a request, or takes a published one away from members at once. The row and its file stay. */
export async function removeResource(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'resource:draft', 'resource:approve');
  const data = parse(z.object({ resource: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const { resource: row, waiting } = await lock(tx, data.resource);
    if (waiting) {
      if (row.addedBy !== actor.userId) throw new NoticeError('other_office');
      await tx
        .update(approvalRequest)
        .set({ withdrawnAt: new Date() })
        .where(eq(approvalRequest.id, row.approvalRequestId));
    } else if (row.publishedAt && !row.removedAt)
      await tx
        .update(memberResource)
        .set({ removedAt: new Date(), removedBy: actor.userId, removeReason: data.reason })
        .where(eq(memberResource.id, row.id));
    else throw new NoticeError('not_open');
    await note(tx, actor, row.id, waiting ? 'withdrawn' : 'removed', data.reason);
  });
}

export async function listResources(db: Database, actor: Actor) {
  authorise(actor, 'resource:view');
  mustBeOpen();
  const rows = await db
    .select({
      resource: memberResource,
      askedReason: approvalRequest.reason,
      withdrawn: approvalRequest.withdrawnAt,
      decision: approvalDecision.decision,
      office: approvalDecision.actingRole,
      answer: approvalDecision.reason,
      addedByName: user.name,
      fileStatus: storedFile.scanStatus,
    })
    .from(memberResource)
    .innerJoin(approvalRequest, eq(approvalRequest.id, memberResource.approvalRequestId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .innerJoin(user, eq(user.id, memberResource.addedBy))
    .leftJoin(storedFile, eq(storedFile.id, memberResource.fileId))
    .orderBy(desc(memberResource.createdAt), memberResource.id)
    .limit(200);
  return rows.map(({ resource, withdrawn, decision, ...row }) => {
    const status: ResourceStatus = resource.removedAt
      ? 'removed'
      : resource.publishedAt
        ? 'published'
        : withdrawn
          ? 'withdrawn'
          : decision === 'returned'
            ? 'returned'
            : 'waiting';
    return {
      ...resource,
      ...row,
      status,
      canDecide:
        status === 'waiting' &&
        decide(actor, 'resource:approve') === 'allowed' &&
        Boolean(officeFor(actor, resource)),
      canRemove:
        status === 'published' || (status === 'waiting' && resource.addedBy === actor.userId),
    };
  });
}

export async function countResourcesToDecide(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'resource:approve');
  return resourcesOpen()
    ? (await listResources(db, actor)).filter((row) => row.canDecide).length
    : 0;
}

/** For current members only. Null when the list is closed to this person. */
export async function listMemberResources(db: Database, actor: Actor) {
  if (
    !resourcesOpen() ||
    (await decideOwnInStanding(db, actor, 'member_resource:view', actor.userId)) !== 'allowed'
  )
    return null;
  return db
    .select({
      id: memberResource.id,
      title: memberResource.title,
      description: memberResource.description,
      url: memberResource.url,
      fileId: memberResource.fileId,
      publishedAt: sql<Date>`${memberResource.publishedAt}`.mapWith(memberResource.publishedAt),
    })
    .from(memberResource)
    .where(and(isNotNull(memberResource.publishedAt), isNull(memberResource.removedAt)))
    .orderBy(memberResource.title, memberResource.id)
    .limit(200);
}
