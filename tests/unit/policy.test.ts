import { describe, expect, it } from 'vitest';
import { decide, grants, permissions } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';

describe('decide', () => {
  it('allows exactly the granted permissions for every role', () => {
    for (const role of roles) {
      for (const permission of permissions) {
        const actor = { userId: 'u', roles: [role], mfaEnabled: true };
        expect(decide(actor, permission), `${role} ${permission}`).toBe(
          grants[role].includes(permission) ? 'allowed' : 'denied',
        );
      }
    }
  });

  it('refuses visitors and people without a role', () => {
    expect(decide(null, 'member_area:view')).toBe('unauthenticated');
    expect(decide({ userId: 'u', roles: [], mfaEnabled: true }, 'member_area:view')).toBe('denied');
  });

  it('requires MFA for every role except applicant and member', () => {
    for (const role of roles) {
      for (const permission of grants[role]) {
        expect(decide({ userId: 'u', roles: [role], mfaEnabled: false }, permission)).toBe(
          role === 'member' || role === 'applicant' ? 'allowed' : 'mfa_required',
        );
      }
    }
  });

  it('gives IT no business workspace and Finance no Membership workspace', () => {
    const it_admin = { userId: 'u', roles: ['it_admin'] as const, mfaEnabled: true };
    const finance = { userId: 'u', roles: ['finance_director'] as const, mfaEnabled: true };
    expect(decide(it_admin, 'finance_workspace:view')).toBe('denied');
    expect(decide(finance, 'membership_workspace:view')).toBe('denied');
  });
});
