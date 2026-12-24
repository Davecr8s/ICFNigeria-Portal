import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { getDatabase } from '../database/client';
import { getActiveRoles } from '../permissions/active-roles';
import { decide, type Actor, type Permission } from '../permissions/policy';
import { getAuth } from './auth';

/** The signed-in person, read from the database once per request. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const current = await getAuth().api.getSession({ headers: await headers() });
  if (!current) return null;
  return {
    userId: current.user.id,
    roles: await getActiveRoles(getDatabase(), current.user.id),
    mfaEnabled: current.user.twoFactorEnabled === true,
  };
});

/**
 * Call in every protected page, server action and query. Layouts are not enough:
 * they do not run again on client-side navigation.
 */
export async function requirePermission(...anyOf: [Permission, ...Permission[]]): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect('/sign-in');
  const decisions = anyOf.map((permission) => decide(actor, permission));
  if (decisions.includes('allowed')) return actor;
  redirect(decisions.includes('mfa_required') ? '/no-access?reason=mfa' : '/no-access');
}
