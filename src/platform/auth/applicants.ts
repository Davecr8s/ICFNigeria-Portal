import { randomUUID } from 'node:crypto';
import { and, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '../audit/record';
import { getEnv } from '../config/env';
import type { Database, Executor } from '../database/client';
import { notification, roleAssignment, user } from '../database/schema';
import { queueMessage } from '../messages/queue';
import { getActiveRoles } from '../permissions/active-roles';
import { withinLimit } from './limits';
import { isDeployed, isTestIdentity } from './test-identity';

const address = z.string().trim().toLowerCase().pipe(z.email().max(254));

export type StartResult = 'sent' | 'closed' | 'invalid_email' | 'too_many';

/** True for someone with no role now who was never an applicant. A removed applicant cannot let themselves back in. */
async function mayBecomeApplicant(db: Executor, userId: string): Promise<boolean> {
  if ((await getActiveRoles(db, userId)).length) return false;
  const before = await db
    .select({ id: roleAssignment.id })
    .from(roleAssignment)
    .where(and(eq(roleAssignment.userId, userId), eq(roleAssignment.role, 'applicant')))
    .limit(1);
  return !before.length;
}

/**
 * Emails a link to choose a password, which also proves the address. Nobody can set a password for an
 * address they do not control. The answer never says whether the address is known.
 */
export async function startApplicant(
  db: Database,
  input: { email: unknown; network: string },
): Promise<StartResult> {
  const env = getEnv();
  if (env.APPLICATIONS_MODE !== 'open') return 'closed';
  const parsed = address.safeParse(input.email);
  // On a real server a test address would stop the portal from starting again.
  if (!parsed.success || (isDeployed(env.APP_ENV) && isTestIdentity(parsed.data)))
    return 'invalid_email';
  const email = parsed.data;
  if (!(await withinLimit(db, 'join', input.network))) return 'too_many';
  if (!(await withinLimit(db, 'email', email))) return 'too_many';

  await db.transaction(async (tx) => {
    const id = randomUUID();
    // The name is asked for in the application. Two requests at once make one account.
    await tx.insert(user).values({ id, name: 'Applicant', email }).onConflictDoNothing();
    const [person] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(sql`lower(${user.email})`, email));
    const invited = await mayBecomeApplicant(tx, person!.id);
    await queueMessage(tx, {
      kind: invited ? 'join.start' : 'join.account_exists',
      to: person!.id,
      about: ['user', person!.id],
      key: randomUUID(),
    });
  });
  return 'sent';
}

/** Gives the applicant role to someone who has just used the link from `startApplicant`. */
export async function admitApplicant(db: Database, userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const invited = await tx
      .select({ id: notification.id })
      .from(notification)
      .where(
        and(
          eq(notification.recipientUserId, userId),
          eq(notification.kind, 'join.start'),
          // The link works for a day. A later password reset is not an answer to it.
          gt(notification.createdAt, sql`now() - interval '2 days'`),
        ),
      )
      .limit(1);
    if (!invited.length || !(await mayBecomeApplicant(tx, userId))) return false;
    const [given] = await tx
      .insert(roleAssignment)
      .values({ userId, role: 'applicant', grantReason: 'Confirmed their email to apply' })
      .onConflictDoNothing()
      .returning({ id: roleAssignment.id });
    if (!given) return false;
    await recordAudit(tx, {
      actorId: null,
      action: 'role.granted',
      targetType: 'user',
      targetId: userId,
      reason: 'Confirmed their email to apply',
      metadata: { role: 'applicant' },
    });
    return true;
  });
}
