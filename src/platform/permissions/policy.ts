import type { Role } from './roles';

export const permissions = [
  'application_area:view',
  'member_area:view',
  'membership_workspace:view',
  'finance_workspace:view',
  'education_workspace:view',
  'governance_workspace:view',
  'system_workspace:view',
  'board_overview:view',
] as const;

export type Permission = (typeof permissions)[number];

/**
 * PROVISIONAL: drafted from proposal section 7. ICF Nigeria must ratify the matrix
 * at Gate 0. A role holds only what is listed here; everything else is denied.
 */
export const grants: Readonly<Record<Role, readonly Permission[]>> = {
  applicant: ['application_area:view'],
  member: ['member_area:view'],
  membership_director: ['membership_workspace:view'],
  membership_support: ['membership_workspace:view'],
  finance_director: ['finance_workspace:view'],
  education_director: ['education_workspace:view'],
  education_team: ['education_workspace:view'],
  president: ['board_overview:view', 'governance_workspace:view'],
  vice_president: ['board_overview:view'],
  board_member: ['board_overview:view'],
  secretary: ['governance_workspace:view'],
  it_admin: ['system_workspace:view'],
};

const rolesWithoutMfa: ReadonlySet<Role> = new Set<Role>(['applicant', 'member']);

export interface Actor {
  userId: string;
  roles: readonly Role[];
  mfaEnabled: boolean;
}

export type Decision = 'allowed' | 'unauthenticated' | 'mfa_required' | 'denied';

/** Deny by default. A role that requires MFA counts only once the person has enabled it. */
export function decide(actor: Actor | null, permission: Permission): Decision {
  if (!actor) return 'unauthenticated';
  const holders = actor.roles.filter((role) => grants[role].includes(permission));
  if (holders.length === 0) return 'denied';
  if (actor.mfaEnabled || holders.some((role) => rolesWithoutMfa.has(role))) return 'allowed';
  return 'mfa_required';
}
