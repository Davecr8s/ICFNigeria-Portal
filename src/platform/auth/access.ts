import 'server-only';
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { recordAudit } from '../audit/record';
import { getDatabase } from '../database/client';
import { session } from '../database/schema';
import { getActiveRoles } from '../permissions/active-roles';
import { getDelegatedPermissions } from '../permissions/delegations';
import {
  decide,
  delegable,
  recentlyConfirmed,
  type Actor,
  type Permission,
} from '../permissions/policy';
import { decideRecord, type RecordKind } from '../permissions/records';
import { getStanding, type Standing } from '../permissions/standing';
import { getAuth } from './auth';
import { withinLimit } from './limits';

/** The signed-in person, read from the database once per request. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const current = await getAuth().api.getSession({ headers: await headers() });
  if (!current) return null;
  const db = getDatabase();
  const userId = current.user.id;
  const [checks] = await db
    .select({ mfaVerifiedAt: session.mfaVerifiedAt, confirmedAt: session.reauthenticatedAt })
    .from(session)
    .where(eq(session.id, current.session.id));
  if (!checks) return null;
  return {
    userId,
    sessionId: current.session.id,
    roles: await getActiveRoles(db, userId),
    mfaEnabled: current.user.twoFactorEnabled === true,
    mfaVerified: checks.mfaVerifiedAt !== null,
    confirmedAt: checks.confirmedAt,
    delegated: delegable.size ? await getDelegatedPermissions(db, userId) : [],
  };
});

/** Any signed-in person, for pages about their own account. */
export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect('/sign-in');
  return actor;
}

/** Records a refusal, at most once a minute for each person and target. */
export async function auditRefusal(actor: Actor, targetType: string, asked: string) {
  // The address can hold anything. Only something shaped like an ID may enter the history.
  const targetId = /^[\w:.-]{1,100}$/.test(asked) ? asked : 'malformed';
  const db = getDatabase();
  if (!(await withinLimit(db, 'refusal', `${actor.userId}:${targetType}:${targetId}`))) return;
  await recordAudit(db, {
    actorId: actor.userId,
    action: 'access.refused',
    targetType,
    targetId,
  });
}

/**
 * Call in every protected page, server action and query. Layouts are not enough:
 * they do not run again on client-side navigation.
 */
export async function requirePermission(...anyOf: [Permission, ...Permission[]]): Promise<Actor> {
  const actor = await requireActor();
  const decisions = anyOf.map((permission) => decide(actor, permission));
  if (decisions.includes('allowed')) return actor;
  if (decisions.includes('mfa_required')) redirect('/no-access?reason=mfa');
  await auditRefusal(actor, 'permission', anyOf[0]);
  redirect('/no-access');
}

/** For a part of the member area that only some Chapter statuses open. Read on every request. */
export async function requireStanding(actor: Actor, ...allowed: Standing[]): Promise<void> {
  if (allowed.includes(await getStanding(getDatabase(), actor.userId))) return;
  await auditRefusal(actor, 'permission', 'membership_standing');
  redirect('/no-access?reason=membership');
}

/** For a page, file or action about one person's record. A missing and a forbidden record look the same. */
export async function requireOwnRecord(kind: RecordKind, id: string): Promise<Actor> {
  const actor = await requireActor();
  if ((await decideRecord(getDatabase(), actor, kind, id)) === 'allowed') return actor;
  await auditRefusal(actor, kind, id);
  notFound();
}

/** Call before a sensitive decision or export. Sends the person to confirm it is them, then back. */
export function requireConfirmation(actor: Actor, returnTo: string): void {
  if (!recentlyConfirmed(actor)) redirect(`/account/confirm?next=${encodeURIComponent(returnTo)}`);
}
