import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { roles } from '../../permissions/roles';
import { roleAssignment, user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { approvalRequest } from './shared';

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
