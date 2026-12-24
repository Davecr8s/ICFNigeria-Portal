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
    .limit(auditPageSize)
    .offset((page - 1) * auditPageSize);
  const [total] = await db.select({ value: count() }).from(auditEvent).where(where);

  await recordAudit(db, {
    actorId: actor.userId,
    action: 'audit.viewed',
    targetType: 'page',
    targetId: 'audit_history',
    metadata: { action: action ?? 'all', page },
  });
  return { rows, actions, action, page, total: total!.value };
}
