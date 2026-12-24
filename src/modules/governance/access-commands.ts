import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { createPasswordLink } from '@/platform/auth/links';
import { isDeployed, isTestIdentity } from '@/platform/auth/test-identity';
import { getEnv } from '@/platform/config/env';
import type { Database, Transaction } from '@/platform/database/client';
import {
  accessRequest,
  account,
  approvalDecision,
  approvalRequest,
  roleAssignment,
  session,
  twoFactor,
  user,
} from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import {
  decide,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import { AccessError } from './errors';

export const officers = ['president', 'secretary'] as const;
type Officer = (typeof officers)[number];

/** An officer can ask for these. The super admin, not the other officer, approves the last two. */
export const requestableRoles = [
  'membership_director',
  'membership_support',
  'finance_director',
  'education_director',
  'education_team',
  'vice_president',
  'board_member',
  'it_admin',
  ...officers,
] as const satisfies readonly Role[];
const removableRoles: readonly Role[] = requestableRoles;
const inviteHours = 72;

const reason = z.string().trim().min(5).max(500);
const day = z.iso.date();
const email = z.email().trim().toLowerCase().max(254);
const grantInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(email),
  role: z.enum(requestableRoles),
  startsOn: z.union([z.literal(''), day]),
  endsOn: z.union([z.literal(''), day]),
  reason,
});

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new AccessError('invalid_input');
  return result.data;
}

/** Every command checks for itself, whatever the page has already checked. */
function authorise(actor: Actor, ...anyOf: Permission[]): void {
  if (!anyOf.some((permission) => decide(actor, permission) === 'allowed'))
    throw new AccessError('not_allowed');
  if (!recentlyConfirmed(actor)) throw new AccessError('confirmation_needed');
}

const isOffice = (role: Role | null) => officers.includes(role as Officer);
const officesOf = (actor: Actor) => officers.filter((office) => actor.roles.includes(office));

/** One change to access at a time, so that two officers cannot cross each other. */
async function lockAccess(tx: Transaction, actor?: Actor) {
  await tx.execute(sql`select pg_advisory_xact_lock(72419002)`);
  if (!actor) return;
  // The actor may have been removed while this request waited.
  const held = await getActiveRoles(tx, actor.userId);
  const used = actor.roles.filter((role) => isOffice(role) || role === 'it_admin');
  if (!used.every((role) => held.includes(role))) throw new AccessError('not_allowed');
}

/** Midnight in Lagos, which has no daylight saving. An end date includes that whole day. */
const startOf = (date: string) => new Date(`${date}T00:00:00+01:00`);
const endOf = (date: string) => new Date(startOf(date).getTime() + 86_400_000);

async function findUser(tx: Transaction, address: string) {
  const [found] = await tx
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(sql`lower(${user.email})`, address));
  return found;
}

async function openRequest(
  tx: Transaction,
  actor: Actor,
  why: string,
  details: Omit<typeof accessRequest.$inferInsert, 'approvalRequestId' | 'requestedAs'>,
): Promise<string> {
  const pending = await tx
    .select({ id: accessRequest.id })
    .from(accessRequest)
    .innerJoin(approvalRequest, eq(approvalRequest.id, accessRequest.approvalRequestId))
    .leftJoin(approvalDecision, eq(approvalDecision.requestId, approvalRequest.id))
    .where(
      and(
        eq(accessRequest.targetEmail, details.targetEmail),
        eq(accessRequest.action, details.action),
        details.role ? eq(accessRequest.role, details.role) : isNull(accessRequest.role),
        isNull(approvalRequest.withdrawnAt),
        isNull(approvalDecision.id),
      ),
    );
  if (pending.length) throw new AccessError('already_requested');
  const [approval] = await tx
    .insert(approvalRequest)
    // The requester counts as the first of the two officers, so one more must agree.
    .values({ kind: 'access_change', requiredApprovals: 1, requestedBy: actor.userId, reason: why })
    .returning({ id: approvalRequest.id });
  const [request] = await tx
    .insert(accessRequest)
    .values({ ...details, approvalRequestId: approval!.id, requestedAs: officesOf(actor)[0]! })
    .returning({ id: accessRequest.id });
  return request!.id;
}

export async function requestRole(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'access:request');
  const details = parse(grantInput, input);
  if (isDeployed(getEnv().APP_ENV) && isTestIdentity(details.email))
    throw new AccessError('test_address');
  const startsAt = details.startsOn ? startOf(details.startsOn) : null;
  const endsAt = details.endsOn ? endOf(details.endsOn) : null;
  if (endsAt && endsAt <= (startsAt ?? new Date())) throw new AccessError('invalid_input');

  return db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const target = await findUser(tx, details.email);
    if (target?.id === actor.userId) throw new AccessError('own_access');
    if (target && (await getActiveRoles(tx, target.id)).includes(details.role))
      throw new AccessError('already_held');
    const id = await openRequest(tx, actor, details.reason, {
      action: 'grant_role',
      targetUserId: target?.id,
      targetName: target?.name ?? details.name,
      targetEmail: details.email,
      role: details.role,
      startsAt,
      endsAt,
    });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'role.requested',
      targetType: 'access_request',
      targetId: id,
      reason: details.reason,
      metadata: { role: details.role },
    });
    return id;
  });
}

/** For a person who lost both their phone and their backup codes. */
export async function requestTwoStepReset(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<string> {
  authorise(actor, 'access:request');
  const details = parse(z.object({ userId: z.string().min(1).max(64), reason }), input);
  if (details.userId === actor.userId) throw new AccessError('own_access');
  return db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const [target] = await tx.select().from(user).where(eq(user.id, details.userId));
    if (!target?.twoFactorEnabled) throw new AccessError('no_two_step');
    const id = await openRequest(tx, actor, details.reason, {
      action: 'reset_two_step',
      targetUserId: target.id,
      targetName: target.name,
      targetEmail: target.email.toLowerCase(),
    });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'two_step.reset_requested',
      targetType: 'access_request',
      targetId: id,
      reason: details.reason,
    });
    return id;
  });
}

type AccessRequestRow = typeof accessRequest.$inferSelect;

async function notify(tx: Transaction, to: string, subject: string, text: string) {
  await enqueue(tx, 'email.send', { to, subject, text });
}

async function hasPassword(tx: Transaction, userId: string) {
  const rows = await tx
    .select({ id: account.id })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
  return rows.length > 0;
}

async function invite(tx: Transaction, userId: string, to: string, opening: string) {
  const link = await createPasswordLink(tx, userId, inviteHours);
  await notify(
    tx,
    to,
    'Your ICF Nigeria Portal access',
    `${opening}\n\nUse this link within ${inviteHours} hours to choose your own password:\n\n${link}\n\nThen sign in and set up two-step verification. If the link has expired, use "Forgotten your password?" on the sign-in page.\n\nIf you did not expect this, please ignore it and tell ICF Nigeria.`,
  );
}

/** Finds the account or creates one that has no password, so nobody else ever knows it. */
async function findOrCreateUser(tx: Transaction, address: string, name: string) {
  const found = await findUser(tx, address);
  if (found) return found.id;
  const id = crypto.randomUUID();
  await tx.insert(user).values({ id, name, email: address });
  return id;
}

/** A role whose period has ended still counts as open in the history, so close it first. */
async function assignRole(
  tx: Transaction,
  values: Pick<typeof roleAssignment.$inferInsert, 'userId' | 'role' | 'grantReason'> &
    Partial<typeof roleAssignment.$inferInsert>,
): Promise<string> {
  if ((await getActiveRoles(tx, values.userId)).includes(values.role))
    throw new AccessError('already_held');
  await tx
    .update(roleAssignment)
    .set({ revokedAt: new Date(), revokeReason: 'The approved period ended' })
    .where(
      and(
        eq(roleAssignment.userId, values.userId),
        eq(roleAssignment.role, values.role),
        isNull(roleAssignment.revokedAt),
        sql`${roleAssignment.endsAt} <= now()`,
      ),
    );
  const [assigned] = await tx
    .insert(roleAssignment)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: roleAssignment.id });
  if (!assigned) throw new AccessError('already_held'); // For example one that starts later.
  return assigned.id;
}

async function applyGrant(tx: Transaction, actor: Actor, request: AccessRequestRow, why: string) {
  const userId = await findOrCreateUser(tx, request.targetEmail, request.targetName);
  if (userId === actor.userId) throw new AccessError('own_access');
  const now = new Date();
  if (request.endsAt && request.endsAt <= now) throw new AccessError('not_open');
  const roleAssignmentId = await assignRole(tx, {
    userId,
    role: request.role!,
    startsAt: request.startsAt && request.startsAt > now ? request.startsAt : now,
    endsAt: request.endsAt,
    grantedBy: actor.userId,
    grantReason: why,
  });
  await tx
    .update(accessRequest)
    .set({ appliedAt: now, targetUserId: userId, roleAssignmentId })
    .where(eq(accessRequest.id, request.id));
  await recordAudit(tx, {
    actorId: actor.userId,
    action: 'role.granted',
    targetType: 'user',
    targetId: userId,
    reason: why,
    metadata: { role: request.role, request: request.id },
  });
  if (await hasPassword(tx, userId))
    await notify(
      tx,
      request.targetEmail,
      'Your ICF Nigeria Portal access has changed',
      `You have been given a new role in the ICF Nigeria Portal. Sign in to see it:\n\n${getEnv().APP_URL}/sign-in`,
    );
  else
    await invite(
      tx,
      userId,
      request.targetEmail,
      'You have been given access to the ICF Nigeria Portal.',
    );
}

async function applyReset(tx: Transaction, actor: Actor, request: AccessRequestRow, why: string) {
  const userId = request.targetUserId!;
  await tx.delete(twoFactor).where(eq(twoFactor.userId, userId));
  await tx.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId));
  // Without this, someone who knew only the password could enrol their own phone.
  await tx
    .delete(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
  const ended = await tx
    .delete(session)
    .where(eq(session.userId, userId))
    .returning({ id: session.id });
  await tx
    .update(accessRequest)
    .set({ appliedAt: new Date() })
    .where(eq(accessRequest.id, request.id));
  await recordAudit(tx, {
    actorId: actor.userId,
    action: 'two_step.reset',
    targetType: 'user',
    targetId: userId,
    reason: why,
    metadata: { request: request.id, sessions: ended.length },
  });
  await invite(tx, userId, request.targetEmail, 'Your two-step verification has been reset.');
}

const decisionInput = z.object({
  requestId: z.uuid(),
  decision: z.enum(['approved', 'returned']),
  reason,
});

/**
 * The other officer decides. When the President or the Secretary is the person concerned, the super
 * admin decides instead. Either way two different people agree. Approval takes effect in the same transaction.
 */
export async function decideAccessRequest(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'access:authorise', 'access:authorise_officer');
  const details = parse(decisionInput, input);
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const [found] = await tx
      .select({ request: accessRequest, approval: approvalRequest })
      .from(accessRequest)
      .innerJoin(approvalRequest, eq(approvalRequest.id, accessRequest.approvalRequestId))
      .where(eq(accessRequest.id, details.requestId));
    if (!found) throw new AccessError('not_open');
    const { request, approval } = found;
    const decided = await tx
      .select({ id: approvalDecision.id })
      .from(approvalDecision)
      .where(eq(approvalDecision.requestId, approval.id));
    if (decided.length || approval.withdrawnAt) throw new AccessError('not_open');
    if (approval.requestedBy === actor.userId) throw new AccessError('needs_other_officer');
    const target = await findUser(tx, request.targetEmail);
    if (request.targetUserId === actor.userId || target?.id === actor.userId)
      throw new AccessError('own_access');
    const aboutOfficer =
      isOffice(request.role) ||
      (target ? (await getActiveRoles(tx, target.id)).some(isOffice) : false);
    const actingRole = aboutOfficer
      ? actor.roles.find((role) => role === 'it_admin')
      : officesOf(actor).find((office) => office !== request.requestedAs);
    if (!actingRole)
      throw new AccessError(aboutOfficer ? 'needs_super_admin' : 'needs_other_officer');
    const requesterRoles = await getActiveRoles(tx, approval.requestedBy);
    if (details.decision === 'approved' && !requesterRoles.includes(request.requestedAs))
      throw new AccessError('requester_left');

    await tx.insert(approvalDecision).values({
      requestId: approval.id,
      decidedBy: actor.userId,
      actingRole,
      decision: details.decision,
      reason: details.reason,
    });
    if (details.decision === 'returned')
      await recordAudit(tx, {
        actorId: actor.userId,
        action: 'access_request.returned',
        targetType: 'access_request',
        targetId: request.id,
        reason: details.reason,
      });
    else if (request.action === 'grant_role') await applyGrant(tx, actor, request, details.reason);
    else await applyReset(tx, actor, request, details.reason);
  });
}

/** Takes effect at once and signs the person out everywhere. Someone else reviews it later. */
export async function removeRole(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'access:remove');
  const details = parse(z.object({ assignmentId: z.uuid(), reason }), input);
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const [assignment] = await tx
      .select()
      .from(roleAssignment)
      .where(eq(roleAssignment.id, details.assignmentId));
    if (!assignment || assignment.revokedAt || !removableRoles.includes(assignment.role))
      throw new AccessError('not_open');
    if (assignment.userId === actor.userId) throw new AccessError('own_access');
    await tx
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: actor.userId, revokeReason: details.reason })
      .where(eq(roleAssignment.id, assignment.id));
    const ended = await tx
      .delete(session)
      .where(eq(session.userId, assignment.userId))
      .returning({ id: session.id });
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'role.revoked',
      targetType: 'user',
      targetId: assignment.userId,
      reason: details.reason,
      metadata: { role: assignment.role, assignment: assignment.id, sessions: ended.length },
    });
  });
}

export async function reviewRemoval(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'access:authorise', 'access:authorise_officer');
  const { assignmentId } = parse(z.object({ assignmentId: z.uuid() }), input);
  await db.transaction(async (tx) => {
    await lockAccess(tx, actor);
    const [assignment] = await tx
      .select()
      .from(roleAssignment)
      .where(eq(roleAssignment.id, assignmentId));
    if (!assignment?.revokedBy || assignment.removalReviewedAt) throw new AccessError('not_open');
    if (assignment.userId === actor.userId) throw new AccessError('own_access');
    const aboutOfficer = isOffice(assignment.role);
    if (aboutOfficer && !actor.roles.includes('it_admin'))
      throw new AccessError('needs_super_admin');
    if (assignment.revokedBy === actor.userId || (!aboutOfficer && !officesOf(actor).length))
      throw new AccessError('needs_other_officer');
    await tx
      .update(roleAssignment)
      .set({ removalReviewedAt: new Date(), removalReviewedBy: actor.userId })
      .where(eq(roleAssignment.id, assignment.id));
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'role.removal_reviewed',
      targetType: 'user',
      targetId: assignment.userId,
      metadata: { role: assignment.role, assignment: assignment.id },
    });
  });
}

const person = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().pipe(email),
});
const firstOfficersInput = z
  .object({ president: person, secretary: person, approval: z.string().trim().min(5).max(500) })
  .refine((value) => value.president.email !== value.secretary.email);

/** Starts the two-officer rule on a new database. Works once: afterwards officers manage access. */
export async function setUpFirstOfficers(db: Database, input: unknown): Promise<void> {
  const details = parse(firstOfficersInput, input);
  const { APP_ENV } = getEnv();
  if (isDeployed(APP_ENV) && officers.some((office) => isTestIdentity(details[office].email)))
    throw new AccessError('test_address');
  await db.transaction(async (tx) => {
    await lockAccess(tx);
    const existing = await tx
      .select({ id: roleAssignment.id })
      .from(roleAssignment)
      .where(sql`${roleAssignment.role} in ('president', 'secretary')`)
      .limit(1);
    if (existing.length) throw new AccessError('already_held');
    for (const role of officers) {
      const { email: address, name } = details[role];
      const userId = await findOrCreateUser(tx, address, name);
      await assignRole(tx, { userId, role, grantReason: details.approval });
      await recordAudit(tx, {
        actorId: null,
        action: 'role.granted',
        targetType: 'user',
        targetId: userId,
        reason: details.approval,
        metadata: { role, first: true },
      });
      await invite(tx, userId, address, 'You have been given access to the ICF Nigeria Portal.');
    }
  });
}
