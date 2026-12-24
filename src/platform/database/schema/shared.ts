import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, smallint, text, unique, uuid } from 'drizzle-orm/pg-core';
import { roles } from '../../permissions/roles';
import { user } from './access';
import { createdAt, instant, key, oneOf } from './columns';

/** Details of a private file. The file itself lives in private storage (step P09). */
export const storedFile = pgTable(
  'stored_file',
  {
    id: key(),
    storageKey: text('storage_key').notNull().unique(),
    originalName: text('original_name').notNull(),
    contentType: text('content_type').notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    sha256: text('sha256').notNull(),
    scanStatus: text('scan_status', { enum: ['pending', 'clean', 'rejected'] })
      .notNull()
      .default('pending'),
    uploadedBy: text('uploaded_by').references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    removedAt: instant('removed_at'),
    removeReason: text('remove_reason'),
  },
  (t) => [
    oneOf('stored_file_scan_status', t.scanStatus, ['pending', 'clean', 'rejected']),
    check('stored_file_size', sql`${t.byteSize} > 0`),
    check('stored_file_sha256', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('stored_file_removal', sql`(${t.removedAt} is null) = (${t.removeReason} is null)`),
  ],
);

const notificationStatuses = ['queued', 'sent', 'failed', 'cancelled'] as const;

/** One row per intended message. The job queue delivers it; this stops it being sent twice. */
export const notification = pgTable(
  'notification',
  {
    id: key(),
    dedupeKey: text('dedupe_key').notNull().unique(),
    kind: text('kind').notNull(),
    recipientUserId: text('recipient_user_id').references(() => user.id, { onDelete: 'restrict' }),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    status: text('status', { enum: notificationStatuses }).notNull().default('queued'),
    createdAt: createdAt(),
    settledAt: instant('settled_at'),
  },
  (t) => [
    oneOf('notification_status', t.status, notificationStatuses),
    index('notification_target_idx').on(t.targetType, t.targetId),
  ],
);

export const approvalKinds = [
  'fee_schedule',
  'payment_match',
  'adjustment',
  'event_publication',
  'certificate_release',
  'minutes',
  'access_change',
] as const;

/** Asks for approval of one exact version. Changed evidence needs a new request. */
export const approvalRequest = pgTable(
  'approval_request',
  {
    id: key(),
    kind: text('kind', { enum: approvalKinds }).notNull(),
    requiredApprovals: smallint('required_approvals').notNull(),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    createdAt: createdAt(),
    withdrawnAt: instant('withdrawn_at'),
  },
  (t) => [
    oneOf('approval_request_kind', t.kind, approvalKinds),
    check('approval_request_required', sql`${t.requiredApprovals} in (1, 2)`),
    check(
      'approval_request_match_needs_two',
      sql`${t.kind} <> 'payment_match' or ${t.requiredApprovals} = 2`,
    ),
  ],
);

/** Append-only. A trigger refuses the requester, and unique keys refuse a second vote or role. */
export const approvalDecision = pgTable(
  'approval_decision',
  {
    id: key(),
    requestId: uuid('request_id')
      .notNull()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    decidedBy: text('decided_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    actingRole: text('acting_role', { enum: roles }).notNull(),
    decision: text('decision', { enum: ['approved', 'returned'] }).notNull(),
    reason: text('reason').notNull(),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    unique('approval_decision_one_per_person').on(t.requestId, t.decidedBy),
    unique('approval_decision_one_per_role').on(t.requestId, t.actingRole),
    oneOf('approval_decision_role', t.actingRole, roles),
    oneOf('approval_decision_value', t.decision, ['approved', 'returned']),
  ],
);
