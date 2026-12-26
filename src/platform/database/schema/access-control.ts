import { sql } from 'drizzle-orm';
import { check, index, pgTable, smallint, text, unique, uuid } from 'drizzle-orm/pg-core';
import { roles } from '../../permissions/roles';
import { roleAssignment, user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { member } from './people';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });

/** A request to give a role, or to reset lost two-step verification. Applied once approved. */
export const accessRequest = pgTable(
  'access_request',
  {
    id: key(),
    action: text('action', { enum: ['grant_role', 'reset_two_step'] }).notNull(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    requestedAs: text('requested_as', { enum: ['president', 'secretary'] }).notNull(),
    targetUserId: by('target_user_id'),
    targetName: text('target_name').notNull(),
    targetEmail: text('target_email').notNull(),
    role: text('role', { enum: roles }),
    startsAt: instant('starts_at'),
    endsAt: instant('ends_at'),
    createdAt: createdAt(),
    appliedAt: instant('applied_at'),
    roleAssignmentId: uuid('role_assignment_id')
      .unique()
      .references(() => roleAssignment.id, { onDelete: 'restrict' }),
  },
  (t) => [
    oneOf('access_request_action', t.action, ['grant_role', 'reset_two_step']),
    oneOf('access_request_requested_as', t.requestedAs, ['president', 'secretary']),
    oneOf('access_request_role', t.role, roles),
    check('access_request_email', sql`${t.targetEmail} = lower(btrim(${t.targetEmail}))`),
    check(
      'access_request_content',
      sql`(${t.action} = 'grant_role' and ${t.role} is not null) or (${t.action} = 'reset_two_step' and ${t.targetUserId} is not null and num_nonnulls(${t.role}, ${t.startsAt}, ${t.endsAt}) = 0)`,
    ),
    check('access_request_period', sql`${t.endsAt} > ${t.startsAt}`),
    index('access_request_open_idx').on(t.createdAt),
  ],
);

/** One named person acts for another, for one action and a fixed time. Not in use until D15. */
export const delegation = pgTable(
  'delegation',
  {
    id: key(),
    fromUserId: by('from_user_id').notNull(),
    toUserId: by('to_user_id').notNull(),
    permission: text('permission').notNull(),
    startsAt: instant('starts_at').notNull(),
    endsAt: instant('ends_at').notNull(),
    reason: text('reason').notNull(),
    approvedBy: by('approved_by').notNull(),
    createdAt: createdAt(),
    revokedAt: instant('revoked_at'),
    revokedBy: by('revoked_by'),
  },
  (t) => [
    check('delegation_two_people', sql`${t.fromUserId} <> ${t.toUserId}`),
    check('delegation_approver', sql`${t.approvedBy} <> ${t.toUserId}`),
    check('delegation_period', sql`${t.endsAt} > ${t.startsAt}`),
    check('delegation_revoked', sql`(${t.revokedAt} is null) = (${t.revokedBy} is null)`),
    index('delegation_to_idx').on(t.toUserId),
  ],
);

/** Any two of these agree to a handover (decision 35). A default until D15. */
export const authoriserRoles = ['president', 'membership_director', 'secretary'] as const;

/**
 * One office passes from one person to the next. On its day the old role ends and the new one starts in one step.
 * A recovery has nobody who leaves: the office is empty and nobody is left who could ask in the usual way.
 */
export const roleHandover = pgTable(
  'role_handover',
  {
    id: key(),
    kind: text('kind', { enum: ['handover', 'recovery'] }).notNull(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    requestedAs: text('requested_as', { enum: authoriserRoles }).notNull(),
    role: text('role', { enum: roles }).notNull(),
    outgoingUserId: by('outgoing_user_id'),
    outgoingAssignmentId: uuid('outgoing_assignment_id').references(() => roleAssignment.id, {
      onDelete: 'restrict',
    }),
    /** The account of the new person, once there is one. */
    incomingUserId: by('incoming_user_id'),
    incomingName: text('incoming_name').notNull(),
    incomingEmail: text('incoming_email').notNull(),
    /** Empty means at once when approved. */
    effectiveAt: instant('effective_at'),
    /** Where the approval outside the portal is written down, such as a minute reference. */
    evidence: text('evidence').notNull(),
    evidenceFileId: uuid('evidence_file_id')
      .unique()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    appliedAt: instant('applied_at'),
    roleAssignmentId: uuid('role_assignment_id').references(() => roleAssignment.id, {
      onDelete: 'restrict',
    }),
    /** Stopped after it was approved and before its day. */
    cancelledAt: instant('cancelled_at'),
    cancelledBy: by('cancelled_by'),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    oneOf('role_handover_kind', t.kind, ['handover', 'recovery']),
    oneOf('role_handover_requested_as', t.requestedAs, authoriserRoles),
    oneOf('role_handover_role', t.role, roles),
    check('role_handover_not_personal', sql`${t.role} not in ('applicant', 'member')`),
    check('role_handover_email', sql`${t.incomingEmail} = lower(btrim(${t.incomingEmail}))`),
    check(
      'role_handover_outgoing',
      sql`num_nonnulls(${t.outgoingUserId}, ${t.outgoingAssignmentId}) = case ${t.kind} when 'handover' then 2 else 0 end`,
    ),
    check('role_handover_two_people', sql`${t.outgoingUserId} <> ${t.incomingUserId}`),
    check(
      'role_handover_applied',
      sql`(${t.appliedAt} is null) = (${t.roleAssignmentId} is null) and (${t.appliedAt} is null or ${t.incomingUserId} is not null)`,
    ),
    check(
      'role_handover_cancelled',
      sql`num_nonnulls(${t.cancelledAt}, ${t.cancelledBy}, ${t.cancelReason}) in (0, 3) and num_nonnulls(${t.cancelledAt}, ${t.appliedAt}) <= 1`,
    ),
    index('role_handover_open_idx')
      .on(t.effectiveAt)
      .where(sql`${t.appliedAt} is null and ${t.cancelledAt} is null`),
  ],
);

export const handoverCaseKinds = [
  'application',
  'privacy_request',
  'bank_transfer',
  'decision',
] as const;

/** Append-only. What happened to each open case of the person who left. */
export const handoverCase = pgTable(
  'handover_case',
  {
    id: key(),
    handoverId: uuid('handover_id')
      .notNull()
      .references(() => roleHandover.id, { onDelete: 'restrict' }),
    kind: text('kind', { enum: handoverCaseKinds }).notNull(),
    /** Plain text, so that history does not depend on other rows. */
    recordId: text('record_id').notNull(),
    /** A number people can look for, when the record has one. */
    reference: text('reference'),
    /** left: the case is about the new person, who may not work on it. */
    outcome: text('outcome', { enum: ['moved', 'left'] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf('handover_case_kind', t.kind, handoverCaseKinds),
    oneOf('handover_case_outcome', t.outcome, ['moved', 'left']),
    unique('handover_case_once').on(t.handoverId, t.kind, t.recordId),
  ],
);

/** The super admin may read a few facts of one member record for a short time, after someone else agreed. */
export const supportAccess = pgTable(
  'support_access',
  {
    id: key(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    requestedBy: by('requested_by').notNull(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    /** How long it lasts from the approval. Two hours at most. */
    minutes: smallint('minutes').notNull(),
    createdAt: createdAt(),
    startsAt: instant('starts_at'),
    endsAt: instant('ends_at'),
    endedAt: instant('ended_at'),
    endedBy: by('ended_by'),
  },
  (t) => [
    check('support_access_minutes', sql`${t.minutes} between 15 and 120`),
    check(
      'support_access_period',
      sql`(${t.startsAt} is null) = (${t.endsAt} is null) and (${t.startsAt} is null or ${t.endsAt} = ${t.startsAt} + ${t.minutes} * interval '1 minute')`,
    ),
    check(
      'support_access_ended',
      sql`(${t.endedAt} is null) = (${t.endedBy} is null) and (${t.endedAt} is null or ${t.startsAt} is not null)`,
    ),
    index('support_access_requester_idx').on(t.requestedBy, t.createdAt),
  ],
);
