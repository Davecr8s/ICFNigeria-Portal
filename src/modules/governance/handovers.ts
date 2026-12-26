import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { moveTransfers, openTransfersOf } from '@/modules/finance';
import { movePrivacy, openPrivacyOf } from '@/modules/identity';
import { moveApplications, openApplicationsOf } from '@/modules/membership';
import { recordAudit } from '@/platform/audit/record';
import { isDeployed, isTestIdentity } from '@/platform/auth/test-identity';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  authoriserRoles,
  handoverCase,
  type handoverCaseKinds,
  roleAssignment,
  roleHandover,
  storedFile,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { decide, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import {
  authorise,
  cutOff,
  findOrCreateUser,
  findUser,
  hasPassword,
  lockAccess,
  parse,
  person,
  reason,
  requestableRoles,
  startOf,
} from './access-commands';
import { moveDecisions, openDecisionsOf } from './decisions';
import { AccessError } from './errors';
import { today } from './shared';
import { mostShown } from '@/platform/limits';

/** Closed: nothing can be asked, decided or read, and a handover that waits for its day does not happen. */
export const handoversOpen = () => getEnv().HANDOVER_MODE !== 'closed';
export const recoveryOpen = () => getEnv().HANDOVER_MODE === 'with_recovery';
export function mustBeOpen() {
  if (!handoversOpen()) throw new AccessError('closed');
}

type Row = typeof roleHandover.$inferSelect;
type Approval = typeof approvalRequest.$inferSelect;
type Office = (typeof authoriserRoles)[number];
export type CaseKind = (typeof handoverCaseKinds)[number];
export type HandoverStatus =
  'waiting' | 'returned' | 'withdrawn' | 'scheduled' | 'cancelled' | 'done';

const isOffice = (role: Role): role is Office => authoriserRoles.some((one) => one === role);
const isUs = (row: Row, id: string) => id === row.outgoingUserId || id === row.incomingUserId;

const emptyOr = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' || value === undefined ? null : value), schema.nullable());
const shared = person.extend({
  evidence: z.string().trim().min(3).max(200),
  file: emptyOr(z.uuid()),
  reason,
});
const handoverInput = shared.extend({
  assignment: z.uuid(),
  /** The first day of the new person. Empty means at once when approved. */
  startsOn: emptyOr(z.iso.date().refine((day) => day >= today())),
});
/** Only for an office that is empty, so there is no day to wait for. */
const recoveryInput = shared.extend({ role: z.enum(['president', 'secretary', 'it_admin']) });

/** Who may be the second person: another of the three offices, or the super admin when none is free. */
const deciderOf = async (db: Executor, id: string) =>
  (
    await db.execute<{ who: 'authoriser' | 'super_admin' }>(
      sql`select handover_decider(${id}) as who`,
    )
  ).rows[0]!.who;
const recoveryNeeded = async (db: Executor, role: string) =>
  (await db.execute<{ yes: boolean }>(sql`select recovery_is_needed(${role}) as yes`)).rows[0]!.yes;

async function openHandover(
  tx: Transaction,
  actor: Actor,
  data: z.output<typeof shared>,
  office: {
    role: (typeof requestableRoles)[number];
    requestedAs: Office;
    effectiveAt?: Date | null;
  },
  outgoing?: { userId: string; assignmentId: string },
): Promise<string> {
  if (isDeployed(getEnv().APP_ENV) && isTestIdentity(data.email))
    throw new AccessError('test_address');
  const incoming = await findUser(tx, data.email);
  if (incoming?.id === actor.userId) throw new AccessError('own_access');
  if (incoming && incoming.id === outgoing?.userId) throw new AccessError('same_person');
  if (incoming && (await getActiveRoles(tx, incoming.id)).includes(office.role))
    throw new AccessError('already_held');
  // One open handover for each role that ends, and one for each person who starts in it.
  const open = await tx
    .select({ id: roleHandover.id })
    .from(roleHandover)
    .innerJoin(approvalRequest, eq(approvalRequest.id, roleHandover.approvalRequestId))
    .where(
      and(
        isNull(roleHandover.appliedAt),
        isNull(roleHandover.cancelledAt),
        isNull(approvalRequest.withdrawnAt),
        sql`not exists (select 1 from ${approvalDecision}
          where ${approvalDecision.requestId} = ${approvalRequest.id} and ${approvalDecision.decision} = 'returned')`,
        outgoing
          ? or(
              eq(roleHandover.outgoingAssignmentId, outgoing.assignmentId),
              and(eq(roleHandover.incomingEmail, data.email), eq(roleHandover.role, office.role)),
            )
          : // An ordinary request that nobody is left to answer must not block the way out.
            and(eq(roleHandover.kind, 'recovery'), eq(roleHandover.role, office.role)),
      ),
    )
    .limit(1);
  if (open.length) throw new AccessError('already_requested');
  if (data.file) {
    const [file] = await tx.select().from(storedFile).where(eq(storedFile.id, data.file));
    if (
      file?.kind !== 'handover_evidence' ||
      file.uploadedBy !== actor.userId ||
      file.scanStatus === 'rejected' ||
      file.removedAt
    )
      throw new AccessError('invalid_input');
    const used = await tx
      .select({ id: roleHandover.id })
      .from(roleHandover)
      .where(eq(roleHandover.evidenceFileId, data.file));
    if (used.length) throw new AccessError('invalid_input');
  }

  const [approval] = await tx
    .insert(approvalRequest)
    // Whoever asks counts as the first of the two people.
    .values({
      kind: 'role_handover',
      requiredApprovals: 1,
      requestedBy: actor.userId,
      reason: data.reason,
    })
    .returning({ id: approvalRequest.id });
  const [row] = await tx
    .insert(roleHandover)
    .values({
      kind: outgoing ? 'handover' : 'recovery',
      approvalRequestId: approval!.id,
      requestedAs: office.requestedAs,
      role: office.role,
      outgoingUserId: outgoing?.userId,
      outgoingAssignmentId: outgoing?.assignmentId,
      incomingUserId: incoming?.id,
      incomingName: incoming?.name ?? data.name,
      incomingEmail: data.email,
      effectiveAt: office.effectiveAt ?? null,
      evidence: data.evidence,
      evidenceFileId: data.file,
    })
    .returning();
  await recordAudit(tx, {
    actorId: actor.userId,
    action: outgoing ? 'handover.requested' : 'handover.recovery_requested',
    targetType: 'handover',
    targetId: row!.id,
    reason: data.reason,
    metadata: { role: office.role, as: office.requestedAs },
  });
  const roles: readonly Role[] =
    (await deciderOf(tx, row!.id)) === 'super_admin'
      ? ['it_admin']
      : authoriserRoles.filter((role) => role !== office.requestedAs);
  const people = new Set((await Promise.all(roles.map((role) => holdersOf(tx, role)))).flat());
  for (const to of people)
    if (to !== actor.userId && !isUs(row!, to))
      await queueMessage(tx, {
        kind: 'handover.request_waiting',
        to,
        about: ['handover', row!.id],
        key: row!.id,
      });
  return row!.id;
}

/** One of the three offices asks. Somebody else has to agree before anything changes. */
export async function requestHandover(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'handover:request');
  mustBeOpen();
  const data = parse(handoverInput, input);
  return db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const [old] = await tx
      .select()
      .from(roleAssignment)
      .where(eq(roleAssignment.id, data.assignment));
    const role = requestableRoles.find((one) => one === old?.role);
    if (!old || !role || old.revokedAt || (old.endsAt && old.endsAt <= new Date()))
      throw new AccessError('not_open');
    if (old.userId === actor.userId) throw new AccessError('own_access');
    return openHandover(
      tx,
      actor,
      data,
      {
        role,
        requestedAs: actor.roles.find(isOffice)!,
        effectiveAt: data.startsOn ? startOf(data.startsOn) : null,
      },
      { userId: old.userId, assignmentId: old.id },
    );
  });
}

/**
 * Fills an office that nobody can fill in the usual way. For the President or the Secretary, when neither can act, the
 * Membership Director asks and the super admin agrees. For the last super admin, two of the three offices do it.
 */
export async function requestRecovery(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'handover:request');
  if (!recoveryOpen()) throw new AccessError('closed');
  const data = parse(recoveryInput, input);
  return db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    if (!(await recoveryNeeded(tx, data.role))) throw new AccessError('not_vacant');
    const requestedAs = actor.roles.find((role): role is Office =>
      data.role === 'it_admin' ? isOffice(role) : role === 'membership_director',
    );
    if (!requestedAs) throw new AccessError('not_allowed');
    return openHandover(tx, actor, data, { role: data.role, requestedAs });
  });
}

async function find(tx: Transaction, id: string) {
  const [row] = await tx
    .select({ handover: roleHandover, approval: approvalRequest, decision: approvalDecision })
    .from(roleHandover)
    .innerJoin(approvalRequest, eq(approvalRequest.id, roleHandover.approvalRequestId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(eq(roleHandover.id, id));
  if (!row) throw new AccessError('not_open');
  return row;
}
const isWaiting = ({ approval, decision }: Awaited<ReturnType<typeof find>>) =>
  !approval.withdrawnAt && !decision;

/** The office in which this person would be the second one. */
function actingRole(actor: Actor, row: Row, decider: 'authoriser' | 'super_admin') {
  return decider === 'super_admin'
    ? actor.roles.find((role) => role === 'it_admin')
    : actor.roles.find((role) => isOffice(role) && role !== row.requestedAs);
}

export async function decideHandover(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'handover:authorise', 'handover:stand_in');
  mustBeOpen();
  const data = parse(
    z.object({ handover: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    input,
  );
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const found = await find(tx, data.handover);
    const { handover: row, approval } = found;
    if (!isWaiting(found)) throw new AccessError('not_open');
    if (row.kind === 'recovery' && !recoveryOpen()) throw new AccessError('closed');
    if (approval.requestedBy === actor.userId) throw new AccessError('needs_other_officer');
    const incoming = row.incomingUserId ?? (await findUser(tx, row.incomingEmail))?.id;
    if (isUs(row, actor.userId) || incoming === actor.userId) throw new AccessError('own_access');
    const decider = await deciderOf(tx, row.id);
    const role = actingRole(actor, row, decider);
    if (!role)
      throw new AccessError(
        decider === 'super_admin' ? 'needs_super_admin' : 'needs_other_officer',
      );
    if (data.decision === 'approved') {
      if (!(await getActiveRoles(tx, approval.requestedBy)).includes(row.requestedAs))
        throw new AccessError('requester_left');
      if (row.kind === 'recovery' && !(await recoveryNeeded(tx, row.role)))
        throw new AccessError('not_vacant');
      if (row.evidenceFileId) {
        const [file] = await tx
          .select({ status: storedFile.scanStatus })
          .from(storedFile)
          .where(eq(storedFile.id, row.evidenceFileId));
        if (file?.status !== 'clean') throw new AccessError('file_not_ready');
      }
    }
    await tx.insert(approvalDecision).values({
      requestId: approval.id,
      decidedBy: actor.userId,
      actingRole: role,
      decision: data.decision,
      reason: data.reason,
    });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: `handover.${data.decision}`,
      targetType: 'handover',
      targetId: row.id,
      reason: data.reason,
      metadata: { role: row.role, as: role },
    });
    await queueMessage(tx, {
      kind: 'handover.settled',
      to: approval.requestedBy,
      about: ['handover', row.id],
      key: `${row.id}:${data.decision}`,
    });
    if (data.decision === 'returned') return;

    // The account exists before the day, so that the person can choose a password and set up their phone in time.
    const incomingId = await findOrCreateUser(tx, row.incomingEmail, row.incomingName);
    if (row.incomingUserId === null)
      await tx
        .update(roleHandover)
        .set({ incomingUserId: incomingId })
        .where(eq(roleHandover.id, row.id));
    if (!row.effectiveAt || row.effectiveAt <= new Date())
      await apply(tx, { ...row, incomingUserId: incomingId }, approval, actor.userId);
    else
      await queueMessage(tx, {
        kind: (await hasPassword(tx, incomingId)) ? 'handover.coming' : 'handover.invited',
        to: incomingId,
        about: ['handover', row.id],
        key: row.id,
      });
  });
}

const casesOf: Record<
  CaseKind,
  {
    roles: readonly Role[] | 'any';
    list: (
      db: Executor,
      from: string,
      to: string | null,
    ) => Promise<{ id: string; reference: string | null; stays: boolean }[]>;
    move: (
      tx: Transaction,
      how: { from: string; to: string; by: string; handover: string },
    ) => Promise<{ id: string; reference: string | null; stays: boolean }[]>;
  }
> = {
  application: {
    roles: ['membership_director', 'membership_support'],
    list: openApplicationsOf,
    move: moveApplications,
  },
  privacy_request: {
    roles: ['membership_director', 'membership_support'],
    list: openPrivacyOf,
    move: movePrivacy,
  },
  bank_transfer: { roles: ['finance_support'], list: openTransfersOf, move: moveTransfers },
  decision: { roles: 'any', list: openDecisionsOf, move: moveDecisions },
};
const caseKindsFor = (role: Role) =>
  (Object.keys(casesOf) as CaseKind[]).filter((kind) => {
    const { roles } = casesOf[kind];
    return roles === 'any' || roles.includes(role);
  });

/**
 * Everything in one step, with the lock on roles held: the old role ends, the person is signed out, the new role starts,
 * and the open cases move. It does not wait for the new person to be ready.
 */
async function apply(tx: Transaction, row: Row, approval: Approval, by: string) {
  const to = row.incomingUserId!;
  const now = sql`now()` as unknown as Date;
  const why = `Handover: ${row.evidence}`;
  const from = row.outgoingUserId;
  if (from) {
    // Already gone if somebody removed the role in the meantime.
    const ended = await tx
      .update(roleAssignment)
      .set({
        revokedAt: now,
        revokedBy: by,
        revokeReason: why,
        // Two people agreed beforehand, so nobody has to look at it again.
        removalReviewedAt: now,
        removalReviewedBy: approval.requestedBy,
      })
      .where(
        and(eq(roleAssignment.id, row.outgoingAssignmentId!), isNull(roleAssignment.revokedAt)),
      )
      .returning({ id: roleAssignment.id });
    const cut = await cutOff(tx, from, by);
    if (ended.length)
      await recordAudit(tx, {
        actorId: by,
        action: 'role.revoked',
        targetType: 'user',
        targetId: from,
        reason: approval.reason,
        metadata: {
          role: row.role,
          assignment: row.outgoingAssignmentId,
          handover: row.id,
          ...cut,
        },
      });
    await queueMessage(tx, {
      kind: 'access.role_ended',
      to: from,
      about: ['handover', row.id],
      key: row.id,
    });
  }

  const mine = and(
    eq(roleAssignment.userId, to),
    eq(roleAssignment.role, row.role),
    isNull(roleAssignment.revokedAt),
  );
  // An earlier period that ended, or one that starts later, makes way for this one.
  await tx
    .update(roleAssignment)
    .set({ revokedAt: now, revokeReason: 'Replaced by a handover' })
    .where(
      and(
        mine,
        or(sql`${roleAssignment.endsAt} <= now()`, sql`${roleAssignment.startsAt} > now()`),
      ),
    );
  const [held] = await tx.select({ id: roleAssignment.id }).from(roleAssignment).where(mine);
  const [given] = held
    ? [held]
    : await tx
        .insert(roleAssignment)
        .values({ userId: to, role: row.role, startsAt: now, grantedBy: by, grantReason: why })
        .returning({ id: roleAssignment.id });
  const safe = await tx.execute<{ yes: boolean }>(sql`select access_can_be_authorised() as yes`);
  if (!safe.rows[0]!.yes) throw new AccessError('nobody_left');
  await tx
    .update(roleHandover)
    .set({ appliedAt: now, roleAssignmentId: given!.id })
    .where(eq(roleHandover.id, row.id));
  await recordAudit(tx, {
    actorId: by,
    action: 'role.granted',
    targetType: 'user',
    targetId: to,
    reason: approval.reason,
    metadata: { role: row.role, handover: row.id, held: Boolean(held) },
  });
  await queueMessage(tx, {
    kind: (await hasPassword(tx, to)) ? 'access.role_changed' : 'access.invited',
    to,
    about: ['handover', row.id],
    key: row.id,
  });

  const counts: Record<string, number> = {};
  if (from)
    for (const kind of caseKindsFor(row.role)) {
      const cases = await casesOf[kind].move(tx, { from, to, by, handover: row.id });
      counts[kind] = cases.length;
      if (cases.length)
        await tx.insert(handoverCase).values(
          cases.map((one) => ({
            handoverId: row.id,
            kind,
            recordId: one.id,
            reference: one.reference,
            outcome: one.stays ? ('left' as const) : ('moved' as const),
          })),
        );
    }
  await recordAudit(tx, {
    actorId: by,
    action: 'handover.completed',
    targetType: 'handover',
    targetId: row.id,
    metadata: { role: row.role, ...counts },
  });
}

/** Run by the worker. Safe to repeat and to run twice at once. Uses the names of the people who agreed. */
export async function applyDueHandovers(db: Database): Promise<{ done: number; held: number }> {
  const result = { done: 0, held: 0 };
  if (!handoversOpen()) return result;
  const isDue = and(
    isNull(roleHandover.appliedAt),
    isNull(roleHandover.cancelledAt),
    sql`${roleHandover.effectiveAt} <= now()`,
    eq(approvalDecision.decision, 'approved'),
  );
  const due = await db
    .select({ id: roleHandover.id })
    .from(roleHandover)
    .innerJoin(approvalDecision, eq(approvalDecision.requestId, roleHandover.approvalRequestId))
    .where(isDue)
    .orderBy(asc(roleHandover.effectiveAt), asc(roleHandover.createdAt));
  for (const { id } of due)
    try {
      const done = await db.transaction(async (tx) => {
        await lockAccess(tx);
        const { handover, approval, decision } = await find(tx, id);
        if (handover.appliedAt || handover.cancelledAt) return false;
        await apply(tx, handover, approval, decision!.decidedBy);
        return true;
      });
      if (done) result.done += 1;
    } catch (error) {
      if (!(error instanceof AccessError)) throw error;
      result.held += 1;
    }
  return result;
}

/** Before a decision, by the person who asked. After it, by any of the three offices, but never by the two people it is about. */
export async function stopHandover(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'handover:request');
  mustBeOpen();
  const data = parse(z.object({ handover: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const found = await find(tx, data.handover);
    const { handover: row, approval, decision } = found;
    const waiting = isWaiting(found);
    if (!waiting && (decision?.decision !== 'approved' || row.appliedAt || row.cancelledAt))
      throw new AccessError('not_open');
    if (isUs(row, actor.userId)) throw new AccessError('own_access');
    if (waiting && approval.requestedBy !== actor.userId)
      throw new AccessError('needs_other_officer');
    if (waiting)
      await tx
        .update(approvalRequest)
        .set({ withdrawnAt: new Date() })
        .where(eq(approvalRequest.id, approval.id));
    else
      await tx
        .update(roleHandover)
        .set({ cancelledAt: new Date(), cancelledBy: actor.userId, cancelReason: data.reason })
        .where(eq(roleHandover.id, row.id));
    await recordAudit(tx, {
      actorId: actor.userId,
      action: waiting ? 'handover.withdrawn' : 'handover.cancelled',
      targetType: 'handover',
      targetId: row.id,
      reason: data.reason,
      metadata: { role: row.role },
    });
  });
}

const outgoing = alias(user, 'outgoing');
const asker = alias(user, 'asker');
const decidedBy = alias(user, 'decided_by_person');
const status = sql<HandoverStatus>`case
  when ${roleHandover.appliedAt} is not null then 'done'
  when ${roleHandover.cancelledAt} is not null then 'cancelled'
  when ${approvalRequest.withdrawnAt} is not null then 'withdrawn'
  when ${approvalDecision.decision} = 'returned' then 'returned'
  when ${approvalDecision.decision} = 'approved' then 'scheduled'
  else 'waiting' end`;
const facts = {
  id: roleHandover.id,
  kind: roleHandover.kind,
  role: roleHandover.role,
  outgoing: outgoing.name,
  incoming: roleHandover.incomingName,
  effectiveAt: roleHandover.effectiveAt,
  createdAt: roleHandover.createdAt,
  appliedAt: roleHandover.appliedAt,
  status,
};
const rows = (db: Executor) =>
  db
    .select(facts)
    .from(roleHandover)
    .innerJoin(approvalRequest, eq(approvalRequest.id, roleHandover.approvalRequestId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .leftJoin(outgoing, eq(outgoing.id, roleHandover.outgoingUserId))
    .$dynamic();

function see(actor: Actor) {
  if (decide(actor, 'handover:view') !== 'allowed') throw new AccessError('not_allowed');
  mustBeOpen();
}

/** The newest 100, those that still need something first. */
export async function listHandovers(db: Database, actor: Actor) {
  see(actor);
  const found = await rows(db)
    .orderBy(
      sql`case ${status} when 'waiting' then 0 when 'scheduled' then 1 else 2 end`,
      desc(roleHandover.createdAt),
    )
    .limit(mostShown);
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'handover.listed',
    targetType: 'page',
    targetId: 'handovers',
  });
  return found;
}

/** Roles that can be handed over by this person, and offices that need a recovery. */
export async function getHandoverChoices(db: Database, actor: Actor) {
  if (decide(actor, 'handover:request') !== 'allowed') return null;
  mustBeOpen();
  const people = await db
    .select({ assignment: roleAssignment.id, name: user.name, role: roleAssignment.role })
    .from(roleAssignment)
    .innerJoin(user, eq(user.id, roleAssignment.userId))
    .where(
      and(
        inArray(roleAssignment.role, requestableRoles),
        ne(roleAssignment.userId, actor.userId),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.startsAt} <= now()`,
        or(isNull(roleAssignment.endsAt), sql`${roleAssignment.endsAt} > now()`),
      ),
    )
    .orderBy(asc(user.name), asc(roleAssignment.role))
    .limit(500);
  const vacant: Role[] = [];
  if (recoveryOpen())
    for (const role of ['president', 'secretary', 'it_admin'] as const)
      if (
        (role === 'it_admin' || actor.roles.includes('membership_director')) &&
        (await recoveryNeeded(db, role))
      )
        vacant.push(role);
  return { people, vacant };
}

/** One handover with its people, its cases and what this person can do about it. Null when there is none. */
export async function getHandover(db: Database, actor: Actor, id: unknown) {
  see(actor);
  const known = z.uuid().safeParse(id);
  if (!known.success) return null;
  const [row] = await db
    .select({
      ...facts,
      row: roleHandover,
      evidence: roleHandover.evidence,
      email: roleHandover.incomingEmail,
      reason: approvalRequest.reason,
      askedBy: asker.name,
      askedById: approvalRequest.requestedBy,
      decidedBy: decidedBy.name,
      decidedAs: approvalDecision.actingRole,
      decidedAt: approvalDecision.decidedAt,
      decisionReason: approvalDecision.reason,
      fileStatus: storedFile.scanStatus,
      twoStep: user.twoFactorEnabled,
    })
    .from(roleHandover)
    .innerJoin(approvalRequest, eq(approvalRequest.id, roleHandover.approvalRequestId))
    .innerJoin(asker, eq(asker.id, approvalRequest.requestedBy))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .leftJoin(decidedBy, eq(decidedBy.id, approvalDecision.decidedBy))
    .leftJoin(outgoing, eq(outgoing.id, roleHandover.outgoingUserId))
    .leftJoin(
      user,
      or(
        eq(user.id, roleHandover.incomingUserId),
        and(
          isNull(roleHandover.incomingUserId),
          eq(sql`lower(${user.email})`, roleHandover.incomingEmail),
        ),
      ),
    )
    .leftJoin(storedFile, eq(storedFile.id, roleHandover.evidenceFileId))
    .where(eq(roleHandover.id, known.data));
  if (!row) return null;
  const { row: handover, askedById, ...shown } = row;
  const from = handover.outgoingUserId;
  const to = handover.incomingUserId ?? (await findUser(db, handover.incomingEmail))?.id ?? null;

  const waiting = row.status === 'waiting';
  const open = waiting || row.status === 'scheduled';
  const cases: { kind: CaseKind; reference: string | null; stays: boolean }[] = [];
  if (row.status === 'done')
    for (const one of await db
      .select()
      .from(handoverCase)
      .where(eq(handoverCase.handoverId, handover.id))
      .orderBy(asc(handoverCase.kind), asc(handoverCase.reference)))
      cases.push({ kind: one.kind, reference: one.reference, stays: one.outcome === 'left' });
  else if (open && from)
    for (const kind of caseKindsFor(handover.role))
      for (const one of await casesOf[kind].list(db, from, to))
        cases.push({ kind, reference: one.reference, stays: one.stays });

  const mine = isUs(handover, actor.userId) || to === actor.userId;
  const decider = waiting ? await deciderOf(db, handover.id) : null;
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'handover.viewed',
    targetType: 'handover',
    targetId: handover.id,
  });
  return {
    ...shown,
    requestedAs: handover.requestedAs,
    fileId: handover.evidenceFileId,
    cancelledAt: handover.cancelledAt,
    cancelReason: handover.cancelReason,
    hasPassword: to ? await hasPassword(db, to) : false,
    twoStep: row.twoStep === true,
    /** Other roles that the person who leaves keeps. */
    keeps: from
      ? (await getActiveRoles(db, from)).filter((role) => role !== handover.role || !open)
      : [],
    cases,
    decider,
    overdue: row.status === 'scheduled' && handover.effectiveAt! <= new Date(),
    canDecide:
      waiting &&
      !mine &&
      askedById !== actor.userId &&
      Boolean(actingRole(actor, handover, decider!)),
    canStop:
      !mine &&
      decide(actor, 'handover:request') === 'allowed' &&
      (waiting ? askedById === actor.userId : open),
  };
}
export type HandoverView = NonNullable<Awaited<ReturnType<typeof getHandover>>>;

/** For staff home: how many wait for this very person. */
export async function countHandoversToDecide(db: Database, actor: Actor): Promise<number> {
  if (!handoversOpen()) return 0;
  const open = await db
    .select({ row: roleHandover, by: approvalRequest.requestedBy })
    .from(roleHandover)
    .innerJoin(approvalRequest, eq(approvalRequest.id, roleHandover.approvalRequestId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .innerJoin(user, eq(user.id, actor.userId))
    .where(
      and(
        isNull(approvalRequest.withdrawnAt),
        isNull(approvalDecision.id),
        ne(approvalRequest.requestedBy, actor.userId),
        sql`lower(${user.email}) <> ${roleHandover.incomingEmail}`,
      ),
    )
    .limit(200);
  let count = 0;
  for (const { row } of open)
    if (!isUs(row, actor.userId) && actingRole(actor, row, await deciderOf(db, row.id))) count += 1;
  return count;
}
