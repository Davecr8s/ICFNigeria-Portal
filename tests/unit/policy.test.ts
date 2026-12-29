import { describe, expect, it } from 'vitest';
import {
  confirmationMinutes,
  decide,
  decideOwn,
  delegable,
  grants,
  permissions,
  recentlyConfirmed,
  type Permission,
} from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';

const own = permissions.filter((permission) => permission.startsWith('own_'));
const isMember = (role: Role) => role === 'member' || role === 'applicant';

// Written out by hand from docs/role-matrix.md, so that a mistake in the policy file is caught.
const officer = ['access:view', 'access:request', 'access:authorise', 'access:remove'];
const ownFiles = ['credential_file:upload', 'headshot_file:upload'];
const membership = [
  'membership_workspace:view',
  'application_queue:view',
  'application:prepare',
  'import:prepare',
  'identity:view',
  'identity:prepare',
  'privacy_request:handle',
  'billing_status:view',
  'renewal:view',
  'membership_review:view',
  'credential_file:upload',
  'credential_file:view',
  'headshot_file:view',
];
const recordReader = ['minutes:view', 'minutes:close', 'decision:view'];
// The Membership Director approves events. The other directors and the super admin step in (D12).
const eventApprover = ['event:view', 'event:approve'];
// Any two of three offices agree to a handover (D15). The super admin only fills a gap.
const authoriser = [
  'handover:view',
  'handover:request',
  'handover:authorise',
  'support_access:approve',
];
// Membership writes to members, and another office approves it (D23, D24).
const memberEditor = ['notice:view', 'notice:draft', 'resource:view', 'resource:draft'];
const memberApprover = ['notice:view', 'notice:approve', 'resource:view', 'resource:approve'];
const matrix: Record<Role, string[]> = {
  applicant: [
    'application_area:view',
    'own_application:view',
    'own_application:edit',
    'own_invoice:view',
    'own_ledger:view',
    'own_payment:start',
    'own_receipt:view',
    ...ownFiles,
  ],
  member: [
    'member_area:view',
    'own_profile:view',
    'own_profile:edit',
    'own_profile:request',
    'own_invoice:view',
    'own_ledger:view',
    'own_payment:start',
    'own_renewal:confirm',
    'own_receipt:view',
    'own_registration:view',
    'own_registration:change',
    'own_certificate:view',
    'directory:view',
    'member_resource:view',
    ...ownFiles,
  ],
  membership_director: [
    ...membership,
    'application:decide',
    'import:approve',
    'import:export',
    'measure:view',
    'identity:approve',
    'member_list:export',
    'chapter_status:request',
    'privacy_request:close',
    'renewal:export',
    'renewal_cycle:draft',
    'membership_review:close',
    'fee_schedule:view',
    'fee_schedule:draft',
    'register:approve',
    'eligibility:approve',
    ...eventApprover,
    'minutes:stand_in',
    ...authoriser,
    ...memberEditor,
    'resource:approve',
  ],
  membership_support: [...membership, ...memberEditor],
  finance_director: [
    'finance_workspace:view',
    'measure:view',
    'fee_schedule:view',
    'fee_schedule:draft',
    'invoice:view',
    'invoice:issue',
    'invoice:void',
    'payment_attempt:view',
    'payment_attempt:recheck',
    'ledger:view',
    'history:prepare',
    'history:approve',
    'register:request',
    'register:approve',
    'correction:request',
    'exemption:request',
    'transfer:view',
    'transfer:manage',
    'transfer:approve',
    'settlement:view',
    'settlement:manage',
    'finance_report:export',
    'finance_file:upload',
    'bank_file:upload',
    'bank_file:view',
    'match_evidence:view',
    'receipt_file:view',
    ...eventApprover,
  ],
  finance_support: [
    'finance_workspace:view',
    'history:prepare',
    'register:request',
    'transfer:view',
    'transfer:propose',
    'finance_file:upload',
    'bank_file:upload',
    'bank_file:view',
  ],
  education_director: [
    'education_workspace:view',
    'measure:view',
    'certificate_file:view',
    'event:draft',
    'event_attendee:view',
    'attendance:manage',
    'zoom:manage',
    'eligibility:prepare',
    'certificate:prepare',
    'certificate:credit',
    'education_report:view',
    'education_report:export',
    ...eventApprover,
  ],
  education_team: [
    'education_workspace:view',
    'certificate_file:view',
    'event:view',
    'event:draft',
    'event_attendee:view',
    'attendance:manage',
    'zoom:manage',
    'eligibility:prepare',
    'certificate:prepare',
    'education_report:view',
  ],
  president: [
    'board_overview:view',
    'measure:view',
    'governance_workspace:view',
    'audit:view',
    'minutes_file:view',
    ...recordReader,
    'minutes:approve',
    'match_evidence:view',
    'chapter_status:approve',
    'fee_schedule:view',
    'fee_schedule:approve',
    'renewal_cycle:approve',
    'exemption:approve',
    'correction:approve',
    'transfer:approve',
    'difference:approve',
    'eligibility:approve',
    ...officer,
    ...authoriser,
    ...memberApprover,
  ],
  vice_president: ['board_overview:view', 'measure:view', 'minutes_shared:view'],
  board_member: ['board_overview:view', 'measure:view', 'minutes_shared:view'],
  secretary: [
    'governance_workspace:view',
    'minutes_file:upload',
    'minutes_file:view',
    ...recordReader,
    'minutes:prepare',
    'minutes:stand_in',
    'decision:record',
    'decision:export',
    ...officer,
    ...authoriser,
    ...memberApprover,
  ],
  it_admin: [
    'system_workspace:view',
    'audit_technical:view',
    'access:view',
    'access:authorise_officer',
    'handover:view',
    'handover:stand_in',
    'support_access:request',
    'jobs:manage',
    'enquiry_totals:view',
    'enquiry:handle',
    'page_view_totals:view',
    'website:edit',
    'website:publish',
    'member_record:oversee',
    'member_record:request_end',
    'application:stand_in',
    ...eventApprover,
  ],
};

describe('decide', () => {
  it('allows exactly what the role matrix lists, for every role and permission', () => {
    for (const role of roles)
      for (const permission of permissions)
        expect(decide(actorWith([role]), permission), `${role} ${permission}`).toBe(
          matrix[role].includes(permission) ? 'allowed' : 'denied',
        );
  });

  it('refuses visitors and people without a role', () => {
    for (const permission of permissions) {
      expect(decide(null, permission)).toBe('unauthenticated');
      expect(decide(actorWith([]), permission)).toBe('denied');
    }
  });

  it('needs two-step verification on the account and in this session, except for applicants and members', () => {
    for (const role of roles)
      for (const permission of grants[role])
        for (const [mfaEnabled, mfaVerified] of [
          [false, false],
          [true, false],
          [false, true],
        ] as const)
          expect(decide(actorWith([role], { mfaEnabled, mfaVerified }), permission)).toBe(
            isMember(role) ? 'allowed' : 'mfa_required',
          );
  });

  it('does not let a member role stand in for the two-step rule of a staff role', () => {
    const both = actorWith(['member', 'finance_director'], { mfaVerified: false });
    expect(decide(both, 'member_area:view')).toBe('allowed');
    expect(decide(both, 'finance_workspace:view')).toBe('mfa_required');
  });
});

describe('own records', () => {
  it('open to the owner only, for every role and kind', () => {
    for (const role of roles)
      for (const permission of own) {
        const actor = actorWith([role]);
        const expected = matrix[role].includes(permission) ? 'allowed' : 'denied';
        expect(decideOwn(actor, permission, 'u'), `${role} ${permission}`).toBe(expected);
        expect(decideOwn(actor, permission, 'someone-else')).toBe('denied');
        expect(decideOwn(actor, permission, null)).toBe('denied');
        expect(decideOwn(null, permission, 'u')).toBe('unauthenticated');
      }
  });
});

describe('delegation', () => {
  const permission: Permission = 'membership_workspace:view';
  const helper = actorWith(['board_member'], { delegated: [permission] });

  it('is switched off until ICF Nigeria decides', () => {
    expect(delegable.size).toBe(0);
    expect(decide(helper, permission)).toBe('denied');
  });

  it('covers only the named permission and still needs two-step verification', () => {
    const allowed = new Set<Permission>([permission]);
    expect(decide(helper, permission, allowed)).toBe('allowed');
    expect(decide(helper, 'finance_workspace:view', allowed)).toBe('denied');
    expect(decide({ ...helper, mfaVerified: false }, permission, allowed)).toBe('mfa_required');
    expect(decide(actorWith(['member'], { delegated: [] }), permission, allowed)).toBe('denied');
  });
});

it('treats a confirmation as recent for ten minutes only', () => {
  const now = Date.now();
  const at = (minutes: number) =>
    recentlyConfirmed(actorWith([], { confirmedAt: new Date(now - minutes * 60_000) }), now);
  expect(at(0)).toBe(true);
  expect(at(confirmationMinutes - 0.1)).toBe(true);
  expect(at(confirmationMinutes)).toBe(false);
  expect(at(-5)).toBe(false);
  expect(recentlyConfirmed(actorWith([], { confirmedAt: null }))).toBe(false);
});
