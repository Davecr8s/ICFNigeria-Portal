import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  like,
  notLike,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { recordAudit } from '@/platform/audit/record';
import type { Database } from '@/platform/database/client';
import {
  accessRequest,
  approvalDecision,
  approvalRequest,
  auditEvent,
  roleAssignment,
  user,
} from '@/platform/database/schema';
import { decide, type Actor } from '@/platform/permissions/policy';
import { officers, requestableRoles } from './access-commands';
import { AccessError } from './errors';

const listLimit = 200;

/** Who has staff or Board access, what waits for a decision and which removals need a second look. */
export async function getAccessOverview(db: Database, actor: Actor) {
  if (decide(actor, 'access:view') !== 'allowed') throw new AccessError('not_allowed');
  const requester = aliasedTable(user, 'requester');
  const officerRole = sql.join(
    officers.map((office) => sql`${office}`),
    sql`, `,
  );
  const superAdmin = decide(actor, 'access:authorise_officer') === 'allowed';
  const officer = decide(actor, 'access:authorise') === 'allowed';

  const people = await db
    .select({
      assignmentId: roleAssignment.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      role: roleAssignment.role,
      startsAt: roleAssignment.startsAt,
      endsAt: roleAssignment.endsAt,
      twoStep: user.twoFactorEnabled,
    })
    .from(roleAssignment)
    .innerJoin(user, eq(user.id, roleAssignment.userId))
    .where(
      and(
        inArray(roleAssignment.role, requestableRoles),
        isNull(roleAssignment.revokedAt),
        or(isNull(roleAssignment.endsAt), sql`${roleAssignment.endsAt} > now()`),
      ),
    )
    .orderBy(asc(user.name), asc(roleAssignment.role))
    .limit(listLimit);

  const waiting = await db
    .select({
      // The same rule as decideAccessRequest, which decides for itself.
      aboutOfficer: sql<boolean>`(coalesce(${accessRequest.role} in (${officerRole}), false) or exists (
        select 1 from ${roleAssignment} a join ${user} u on u.id = a.user_id
        where lower(u.email) = ${accessRequest.targetEmail} and a.role in (${officerRole})
          and a.revoked_at is null and a.starts_at <= now() and (a.ends_at is null or a.ends_at > now())))`,
      id: accessRequest.id,
      action: accessRequest.action,
      name: accessRequest.targetName,
      email: accessRequest.targetEmail,
      role: accessRequest.role,
      startsAt: accessRequest.startsAt,
      endsAt: accessRequest.endsAt,
      reason: approvalRequest.reason,
      requestedBy: requester.name,
      requestedById: approvalRequest.requestedBy,
      targetUserId: accessRequest.targetUserId,
      createdAt: accessRequest.createdAt,
    })
    .from(accessRequest)
    .innerJoin(approvalRequest, eq(approvalRequest.id, accessRequest.approvalRequestId))
    .innerJoin(requester, eq(requester.id, approvalRequest.requestedBy))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(and(isNull(approvalDecision.id), isNull(approvalRequest.withdrawnAt)))
    .orderBy(asc(accessRequest.createdAt))
    .limit(listLimit);

  const removed = await db
    .select({
      assignmentId: roleAssignment.id,
      userId: user.id,
      name: user.name,
      role: roleAssignment.role,
      removedAt: roleAssignment.revokedAt,
      removedBy: requester.name,
      removedById: roleAssignment.revokedBy,
      reason: roleAssignment.revokeReason,
    })
    .from(roleAssignment)
    .innerJoin(user, eq(user.id, roleAssignment.userId))
    .innerJoin(requester, eq(requester.id, roleAssignment.revokedBy))
    .where(
      and(inArray(roleAssignment.role, requestableRoles), isNull(roleAssignment.removalReviewedAt)),
    )
    .orderBy(asc(roleAssignment.revokedAt))
    .limit(listLimit);

  const mine = (aboutOfficer: boolean, askedBy: string | null, about: string | null) =>
    (aboutOfficer ? superAdmin : officer) && askedBy !== actor.userId && about !== actor.userId;
  // The super admin sees only what waits for the super admin. Officers see everything.
  const requests = waiting
    .filter((row) => officer || row.aboutOfficer)
    .map((row) => ({
      ...row,
      canDecide: mine(row.aboutOfficer, row.requestedById, row.targetUserId),
    }));
  const removals = removed
    .map((row) => ({ ...row, aboutOfficer: officers.some((office) => office === row.role) }))
    .filter((row) => officer || row.aboutOfficer)
    .map((row) => ({ ...row, canReview: mine(row.aboutOfficer, row.removedById, row.userId) }));

  await recordAudit(db, {
    actorId: actor.userId,
    action: 'access.viewed',
    targetType: 'page',
    targetId: 'staff_access',
  });
  return { people, requests, removals, canChange: officer };
}

/** IT sees sign-in, session and refusal events only, never business decisions. */
const technicalPrefixes = [
  'session.',
  'sign_in.',
  'password.',
  'two_step.',
  'email.',
  'identity.',
  'job.',
];
const technicalActions = ['access.refused'];
export const auditPageSize = 50;

export async function getAuditHistory(
  db: Database,
  actor: Actor,
  filter: { action?: string; page?: number },
) {
  const everything = decide(actor, 'audit:view') === 'allowed';
  if (!everything && decide(actor, 'audit_technical:view') !== 'allowed')
    throw new AccessError('not_allowed');

  const visible: SQL | undefined = everything
    ? undefined
    : or(
        ...technicalPrefixes.map((prefix) =>
          like(auditEvent.action, `${prefix.replaceAll('_', '\\_')}%`),
        ),
        inArray(auditEvent.action, technicalActions),
      );
  const history = await readHistory(db, visible, filter, auditPageSize);
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'audit.viewed',
    targetType: 'page',
    targetId: 'audit_history',
    metadata: { action: history.action ?? 'all', page: history.page },
  });
  return history;
}

/** One page of the events that `visible` lets through, newest first. */
async function readHistory(
  db: Database,
  visible: SQL | undefined,
  filter: { action?: string; page?: number },
  size: number,
) {
  const actions = (
    await db
      .selectDistinct({ action: auditEvent.action })
      .from(auditEvent)
      .where(visible)
      .orderBy(asc(auditEvent.action))
  ).map((row) => row.action);
  // Only a known action filters, so nothing typed into the address reaches the audit record.
  const action = actions.find((known) => known === filter.action);
  const page = Math.min(Math.max(Math.trunc(filter.page ?? 1) || 1, 1), 1000);
  const where = and(visible, action ? eq(auditEvent.action, action) : undefined);

  const target = aliasedTable(user, 'target');
  const rows = await db
    .select({
      id: auditEvent.id,
      occurredAt: auditEvent.occurredAt,
      actor: user.name,
      action: auditEvent.action,
      targetType: auditEvent.targetType,
      targetId: auditEvent.targetId,
      target: target.name,
      reason: auditEvent.reason,
      metadata: auditEvent.metadata,
    })
    .from(auditEvent)
    .leftJoin(user, eq(user.id, auditEvent.actorId))
    .leftJoin(target, and(eq(auditEvent.targetType, 'user'), eq(target.id, auditEvent.targetId)))
    .where(where)
    .orderBy(desc(auditEvent.id))
    .limit(size)
    .offset((page - 1) * size);
  const [total] = await db.select({ value: count() }).from(auditEvent).where(where);
  return { rows, actions, action, page, total: total!.value };
}

/** Looking at something, signing in and being refused are not changes. */
const notChanges = [
  '%.viewed',
  // By name: a request that was opened is a change.
  'file.opened',
  'receipt.opened',
  '%.listed',
  '%.read',
  '%.failed',
  '%.refused',
  'session.%',
  'sign\\_in.%',
  'identity.%',
];

/**
 * For the administrators' dashboard: what this person changed, and what anybody changed on the website. Decisions of
 * other people in the portal are never in it. `latest` gives a few lines for the overview, which are not recorded as a
 * view: the full page is.
 */
export async function getChangeHistory(
  db: Database,
  actor: Actor,
  filter: { action?: string; page?: number; latest?: number },
) {
  if (decide(actor, 'system_workspace:view') !== 'allowed') throw new AccessError('not_allowed');
  const visible = and(
    or(eq(auditEvent.actorId, actor.userId), like(auditEvent.action, 'website.%')),
    ...notChanges.map((pattern) => notLike(auditEvent.action, pattern)),
  );
  const history = await readHistory(db, visible, filter, filter.latest ?? auditPageSize);
  if (!filter.latest)
    await recordAudit(db, {
      actorId: actor.userId,
      action: 'audit.viewed',
      targetType: 'page',
      targetId: 'change_history',
      metadata: { action: history.action ?? 'all', page: history.page },
    });
  return history;
}

/** Wrong passwords and codes, and pages that somebody was refused, in the last days. Totals only. */
export async function countSignInProblems(db: Database, actor: Actor, days: number) {
  if (decide(actor, 'audit_technical:view') !== 'allowed') throw new AccessError('not_allowed');
  const rows = await db
    .select({ action: auditEvent.action, total: count() })
    .from(auditEvent)
    .where(
      and(
        inArray(auditEvent.action, ['sign_in.failed', 'two_step.failed', 'access.refused']),
        sql`${auditEvent.occurredAt} > now() - make_interval(days => ${days})`,
      ),
    )
    .groupBy(auditEvent.action);
  const of = (action: string) => rows.find((row) => row.action === action)?.total ?? 0;
  return {
    passwords: of('sign_in.failed'),
    codes: of('two_step.failed'),
    refused: of('access.refused'),
  };
}
