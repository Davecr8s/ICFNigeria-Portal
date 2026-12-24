import type { Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';

/** Someone who has passed every check, holding the given roles. Override what a test needs. */
export const actorWith = (roles: readonly Role[], more: Partial<Actor> = {}): Actor => ({
  userId: 'u',
  sessionId: 's',
  roles,
  mfaEnabled: true,
  mfaVerified: true,
  confirmedAt: new Date(),
  delegated: [],
  ...more,
});
