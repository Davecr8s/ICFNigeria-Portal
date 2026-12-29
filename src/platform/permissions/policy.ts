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
  // How the portal does against what ICF Nigeria wants to reach. Totals only.
  'measure:view',
  // How many people wrote through the Contact page, by subject. Never who, or what.
  'enquiry_totals:view',
  // Reads one, and marks it as answered or as spam, which erases it (decision 55).
  'enquiry:handle',
  // How often the public pages were opened. Totals only.
  'page_view_totals:view',
  // The words of the public website. Two permissions, so that publishing can go to somebody else later.
  'website:edit',
  'website:publish',
  // A person's own records. Staff access to other people's arrives with each feature.
  'own_application:view',
  'own_application:edit',
  'own_profile:view',
  'own_profile:edit',
  'own_profile:request',
  'own_invoice:view',
  'own_payment:start',
  'own_receipt:view',
  'own_registration:view',
  'own_registration:change',
  'own_certificate:view',
  // Other members, but only what each of them chose to show
  'directory:view',
  'member_resource:view',
  // Notices to many members, and what members can read. Who approves is a default (D23, D24).
  'notice:view',
  'notice:draft',
  'notice:approve',
  'resource:view',
  'resource:draft',
  'resource:approve',
  'application_queue:view',
  'application:prepare',
  'application:decide',
  'import:prepare',
  'import:approve',
  'import:export',
  // Payments, balances and the January register from before the portal. DRAFT until D15.
  'history:prepare',
  'history:approve',
  // The January register goes in once, after two approvals. DRAFT until D15 and D32.
  'register:request',
  'register:approve',
  // Member records
  'identity:view',
  'identity:prepare',
  'identity:approve',
  'member_list:export',
  // The super admin sees every member, with less than Membership, and may ask to suspend or close (decision 53).
  'member_record:oversee',
  'member_record:request_end',
  // Reads the applications that were sent, and approves one while the Membership Director is away (decision 54).
  'application:stand_in',
  'chapter_status:request',
  'chapter_status:approve',
  'privacy_request:handle',
  'privacy_request:close',
  // Fees, invoices and what Membership may see of them
  'fee_schedule:view',
  'fee_schedule:draft',
  'fee_schedule:approve',
  'invoice:view',
  'invoice:issue',
  'invoice:void',
  'billing_status:view',
  'payment_attempt:view',
  'payment_attempt:recheck',
  // Accounts, instalments, extra money and corrections. DRAFT until D07.
  'ledger:view',
  'correction:request',
  'correction:approve',
  'own_ledger:view',
  // Bank transfers. DRAFT until D08 and D27.
  'transfer:view',
  'transfer:propose',
  'transfer:manage',
  'transfer:approve',
  // Payouts of the payment provider, differences and reports. DRAFT until ICF Nigeria decides who agrees (D30).
  'settlement:view',
  'settlement:manage',
  'difference:approve',
  'finance_report:export',
  'membership_review:view',
  'membership_review:close',
  // Renewals
  'own_renewal:confirm',
  'renewal:view',
  'renewal:export',
  'renewal_cycle:draft',
  'renewal_cycle:approve',
  'exemption:request',
  'exemption:approve',
  // Events. The Membership Director approves; the others step in when they are away (D12).
  'event:view',
  'event:draft',
  'event:approve',
  'event_attendee:view',
  'attendance:manage',
  'zoom:manage',
  // Who qualifies. The approver is a default until ICF Nigeria names one (D11).
  'eligibility:prepare',
  'eligibility:approve',
  'certificate:prepare',
  'certificate:credit',
  'education_report:view',
  'education_report:export',
  // Minutes and decisions. Who reads and approves them is a default until ICF Nigeria decides (D14).
  'minutes:view',
  'minutes:prepare',
  'minutes:approve',
  // Decides while the President is away or helped to write them (decision 34)
  'minutes:stand_in',
  'minutes:close',
  // Only what was approved and opened to the Board
  'minutes_shared:view',
  'decision:view',
  'decision:record',
  'decision:export',
  // Staff and Board access
  'access:view',
  'access:request',
  'access:authorise',
  'access:authorise_officer',
  'access:remove',
  // Handover of an office, by any two of three offices. A default until ICF Nigeria decides (D15).
  'handover:view',
  'handover:request',
  'handover:authorise',
  // The super admin as the second person, only while no other of the three is free
  'handover:stand_in',
  // A few facts of one member record, for a short time and after someone else agreed (D15)
  'support_access:request',
  'support_access:approve',
  'audit:view',
  'audit_technical:view',
  'jobs:manage',
  // Private files. src/platform/files/access.ts says which file each one opens.
  'credential_file:upload',
  'credential_file:view',
  'headshot_file:upload',
  'headshot_file:view',
  'minutes_file:upload',
  'minutes_file:view',
  'finance_file:upload',
  'bank_file:upload',
  'bank_file:view',
  'match_evidence:view',
  'receipt_file:view',
  'certificate_file:view',
] as const;

export type Permission = (typeof permissions)[number];

const officer = [
  'access:view',
  'access:request',
  'access:authorise',
  'access:remove',
] as const satisfies Permission[];

/** Any two of the President, the Membership Director and the Secretary (decision 35). */
const authoriser = [
  'handover:view',
  'handover:request',
  'handover:authorise',
  'support_access:approve',
] as const satisfies Permission[];

/** Writes to members. Somebody from another office approves it (decision 36). */
const memberEditor = [
  'notice:view',
  'notice:draft',
  'resource:view',
  'resource:draft',
] as const satisfies Permission[];

const memberApprover = [
  'notice:view',
  'notice:approve',
  'resource:view',
  'resource:approve',
] as const satisfies Permission[];

const recordReader = [
  'minutes:view',
  'minutes:close',
  'decision:view',
] as const satisfies Permission[];

const eventApprover = ['event:view', 'event:approve'] as const satisfies Permission[];

/**
 * PROVISIONAL: drafted from proposal section 7. ICF Nigeria must ratify the matrix
 * at Gate 0. A role holds only what is listed here; everything else is denied.
 */
export const grants: Readonly<Record<Role, readonly Permission[]>> = {
  applicant: [
    'application_area:view',
    'own_application:view',
    'own_application:edit',
    'own_invoice:view',
    'own_ledger:view',
    'own_payment:start',
    'own_receipt:view',
    'credential_file:upload',
    'headshot_file:upload',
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
    'credential_file:upload',
    'headshot_file:upload',
  ],
  membership_director: [
    ...eventApprover,
    'eligibility:approve',
    'membership_workspace:view',
    'measure:view',
    'application_queue:view',
    'application:prepare',
    'application:decide',
    'import:prepare',
    'import:approve',
    'import:export',
    'register:approve',
    'identity:view',
    'identity:prepare',
    'identity:approve',
    'member_list:export',
    'chapter_status:request',
    'privacy_request:handle',
    'privacy_request:close',
    'fee_schedule:view',
    'fee_schedule:draft',
    'billing_status:view',
    'renewal:view',
    'renewal:export',
    'renewal_cycle:draft',
    'membership_review:view',
    'membership_review:close',
    'credential_file:upload',
    'credential_file:view',
    'headshot_file:view',
    // Only minutes that wait for a decision, never the register.
    'minutes:stand_in',
    ...authoriser,
    ...memberEditor,
    // What Membership support added. Their own needs another office.
    'resource:approve',
  ],
  membership_support: [
    ...memberEditor,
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
  ],
  finance_director: [
    ...eventApprover,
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
  ],
  // DRAFT (D27): prepares, so that the Finance Director can approve what somebody else proposed.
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
    // As the Board's delegate, until ICF Nigeria names the approver (D02)
    'fee_schedule:view',
    'fee_schedule:approve',
    'renewal_cycle:approve',
    'exemption:approve',
    'correction:approve',
    'transfer:approve',
    'difference:approve',
    // Stands in for the Membership Director, by default (D11).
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
  // Also the super admin: approves only what concerns the President or the Secretary.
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
    // Closed on every server until the privacy lead agrees (D21).
    'enquiry:handle',
    'page_view_totals:view',
    // Publishes alone, as the product lead decided on 28 December 2026.
    'website:edit',
    'website:publish',
    // Closed on every server until the President and the Secretary agree (D15).
    'member_record:oversee',
    'member_record:request_end',
    'application:stand_in',
    // Steps in for events too, as the product lead asked. To ratify (D12, D15).
    ...eventApprover,
  ],
};

/**
 * What a person may ask someone else to do for them. Empty until ICF Nigeria decides (D15), so a
 * delegation recorded in the database has no effect yet.
 */
export const delegable: ReadonlySet<Permission> = new Set<Permission>();

const rolesWithoutMfa: ReadonlySet<Role> = new Set<Role>(['applicant', 'member']);
export const needsMfa = (role: Role) => !rolesWithoutMfa.has(role);

export interface Actor {
  userId: string;
  sessionId: string;
  roles: readonly Role[];
  /** Two-step verification is switched on for the account. */
  mfaEnabled: boolean;
  /** This session itself passed two-step verification. */
  mfaVerified: boolean;
  /** When this session last proved who is using it. */
  confirmedAt: Date | null;
  /** Delegated by someone who holds the permission, and in force now. */
  delegated: readonly Permission[];
}

export type Decision = 'allowed' | 'unauthenticated' | 'mfa_required' | 'denied';

/** Deny by default. A role that requires MFA counts only in a session that passed it. */
export function decide(
  actor: Actor | null,
  permission: Permission,
  mayDelegate: ReadonlySet<Permission> = delegable,
): Decision {
  if (!actor) return 'unauthenticated';
  const passedMfa = actor.mfaEnabled && actor.mfaVerified;
  const holders = actor.roles.filter((role) => grants[role].includes(permission));
  const delegated = mayDelegate.has(permission) && actor.delegated.includes(permission);
  if (holders.length === 0 && !delegated) return 'denied';
  if (passedMfa || holders.some((role) => !needsMfa(role))) return 'allowed';
  return 'mfa_required';
}

/** A record is open only to its owner. A record without an owner is open to nobody. */
export function decideOwn(
  actor: Actor | null,
  permission: Permission,
  ownerId: string | null,
): Decision {
  const decision = decide(actor, permission);
  if (decision !== 'allowed') return decision;
  return ownerId !== null && actor?.userId === ownerId ? 'allowed' : 'denied';
}

export const confirmationMinutes = 10;

/** Sensitive decisions need a recent password, and a code when two-step verification is on. */
export function recentlyConfirmed(actor: Actor, now = Date.now()): boolean {
  if (!actor.confirmedAt) return false;
  const age = now - actor.confirmedAt.getTime();
  return age >= -60_000 && age < confirmationMinutes * 60_000;
}
