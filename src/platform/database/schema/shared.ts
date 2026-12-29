import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { fileKinds, refusals } from '../../files/kinds';
import { roles } from '../../permissions/roles';
import { user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { eventGuest } from './education';

/**
 * Details of a private file. The file itself lives in private storage. It opens only when it is clean,
 * not removed, and linked to a record the person may see: see src/platform/files/access.ts.
 */
export const storedFile = pgTable(
  'stored_file',
  {
    id: key(),
    /** Empty only for rows made before P09, which nobody can open. */
    kind: text('kind', { enum: fileKinds }),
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
    // The file that was let out of quarantine. A rebuilt headshot differs from what was uploaded.
    checkedAt: instant('checked_at'),
    refusal: text('refusal'),
    releasedType: text('released_type'),
    releasedSize: bigint('released_size', { mode: 'number' }),
    releasedSha256: text('released_sha256'),
  },
  (t) => [
    oneOf('stored_file_scan_status', t.scanStatus, ['pending', 'clean', 'rejected']),
    check('stored_file_size', sql`${t.byteSize} > 0`),
    check('stored_file_sha256', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('stored_file_removal', sql`(${t.removedAt} is null) = (${t.removeReason} is null)`),
    oneOf('stored_file_kind', t.kind, fileKinds),
    oneOf('stored_file_refusal', t.refusal, Object.keys(refusals)),
    check(
      'stored_file_checked',
      sql`(${t.scanStatus} = 'clean') = (num_nonnulls(${t.releasedType}, ${t.releasedSize}, ${t.releasedSha256}) = 3) and (${t.scanStatus} = 'rejected') = (${t.refusal} is not null) and (${t.scanStatus} = 'pending') = (${t.checkedAt} is null)`,
    ),
    index('stored_file_uploader_idx').on(t.uploadedBy, t.createdAt),
  ],
);

export const mailboxes = ['membership', 'support', 'enquiries'] as const;

const notificationStatuses = ['queued', 'sending', 'held', 'sent', 'failed', 'cancelled'] as const;

/**
 * One row per intended message. The job queue delivers it; this stops it being sent twice. The words
 * come from the kind, so no personal details or links are kept here.
 */
export const notification = pgTable(
  'notification',
  {
    id: key(),
    dedupeKey: text('dedupe_key').notNull().unique(),
    kind: text('kind').notNull(),
    recipientUserId: text('recipient_user_id').references(() => user.id, { onDelete: 'restrict' }),
    /** A shared mailbox instead of a person. Its address is a setting, never stored here. */
    recipientMailbox: text('recipient_mailbox', { enum: mailboxes }),
    /** Someone without an account who asked for a place on an event. */
    recipientGuestId: uuid('recipient_guest_id').references((): AnyPgColumn => eventGuest.id, {
      onDelete: 'restrict',
    }),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    status: text('status', { enum: notificationStatuses }).notNull().default('queued'),
    createdAt: createdAt(),
    settledAt: instant('settled_at'),
    byEmail: boolean('by_email').notNull().default(true),
    inPortal: boolean('in_portal').notNull().default(false),
    readAt: instant('read_at'),
    attempts: integer('attempts').notNull().default(0),
    claimedAt: instant('claimed_at'),
    lastError: text('last_error'),
  },
  (t) => [
    oneOf('notification_status', t.status, notificationStatuses),
    oneOf('notification_mailbox', t.recipientMailbox, mailboxes),
    check(
      'notification_one_recipient',
      sql`num_nonnulls(${t.recipientUserId}, ${t.recipientMailbox}, ${t.recipientGuestId}) <= 1`,
    ),
    index('notification_target_idx').on(t.targetType, t.targetId),
    index('notification_recipient_idx').on(t.recipientUserId, t.createdAt),
    check('notification_guest_email', sql`${t.recipientGuestId} is null or not ${t.inPortal}`),
    index('notification_waiting_idx')
      .on(t.createdAt)
      .where(sql`${t.status} in ('queued', 'sending', 'held')`),
    check('notification_error_code', sql`${t.lastError} ~ '^[a-z_]{1,40}$'`),
  ],
);

export const supportCategories = [
  'joining',
  'signing_in',
  'membership',
  'payments',
  'events',
  'certificates',
  'profile',
  'technical',
  'other',
] as const;

/**
 * What a visitor asked on the Support page, until the email with it has gone. Then the words, the name and the address
 * are erased here, and support works from its mailbox. How long that mailbox keeps them is for D21.
 */
export const supportRequest = pgTable(
  'support_request',
  {
    id: key(),
    category: text('category', { enum: supportCategories }).notNull(),
    fullName: text('full_name'),
    email: text('email'),
    subject: text('subject'),
    message: text('message'),
    createdAt: createdAt(),
    erasedAt: instant('erased_at'),
  },
  (t) => [
    oneOf('support_request_category', t.category, supportCategories),
    check(
      'support_request_whole',
      sql`num_nonnulls(${t.fullName}, ${t.email}, ${t.subject}, ${t.message}) = case when ${t.erasedAt} is null then 4 else 0 end`,
    ),
    check(
      'support_request_size',
      sql`length(${t.subject}) <= 120 and length(${t.message}) <= 2000`,
    ),
  ],
);

export const enquiryCategories = [
  'general',
  'coaching',
  'events',
  'partnership',
  'media',
  'shop',
  'other',
] as const;

export const enquiryEndings = ['answered', 'spam'] as const;

/**
 * What a visitor asked on the Contact page of the website. Erased once somebody marks it as answered or as spam, or as
 * soon as its email has gone where the list of enquiries is closed. Kept apart from questions to support.
 */
export const contactEnquiry = pgTable(
  'contact_enquiry',
  {
    id: key(),
    category: text('category', { enum: enquiryCategories }).notNull(),
    fullName: text('full_name'),
    email: text('email'),
    /** Only if the person gave one. */
    phone: text('phone'),
    subject: text('subject'),
    message: text('message'),
    createdAt: createdAt(),
    erasedAt: instant('erased_at'),
    /** How it ended, and who said so. Empty if it was erased because its email had gone. */
    settledAs: text('settled_as', { enum: enquiryEndings }),
    settledBy: text('settled_by').references(() => user.id, { onDelete: 'restrict' }),
  },
  (t) => [
    oneOf('contact_enquiry_ending', t.settledAs, enquiryEndings),
    check(
      'contact_enquiry_settled',
      sql`(${t.settledAs} is null) = (${t.settledBy} is null) and (${t.settledAs} is null or ${t.erasedAt} is not null)`,
    ),
    index('contact_enquiry_open_idx')
      .on(t.createdAt)
      .where(sql`${t.erasedAt} is null`),
    oneOf('contact_enquiry_category', t.category, enquiryCategories),
    check(
      'contact_enquiry_whole',
      sql`num_nonnulls(${t.fullName}, ${t.email}, ${t.subject}, ${t.message}) = case when ${t.erasedAt} is null then 4 else 0 end`,
    ),
    check('contact_enquiry_phone', sql`${t.phone} is null or ${t.erasedAt} is null`),
    check(
      'contact_enquiry_size',
      sql`length(${t.subject}) <= 120 and length(${t.message}) <= 2000 and length(${t.phone}) <= 40`,
    ),
  ],
);

/**
 * Append-only. Whether a person agreed to optional messages, such as news. The latest row counts, and
 * no row means no. Nothing optional can be sent yet: the wording and purpose wait for D21 and D24.
 */
export const optionalMessageChoice = pgTable(
  'optional_message_choice',
  {
    id: key(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    agreed: boolean('agreed').notNull(),
    /** The version of the words the person was shown. */
    wording: text('wording').notNull(),
    chosenAt: instant('chosen_at').notNull().defaultNow(),
  },
  (t) => [index('optional_message_choice_user_idx').on(t.userId, t.chosenAt)],
);

export const approvalKinds = [
  'fee_schedule',
  'payment_match',
  'adjustment',
  'event_publication',
  'certificate_release',
  'minutes',
  'access_change',
  'member_change',
  'renewal_cycle',
  'instalment_plan',
  'finance_exception',
  'finance_difference',
  'interim_register',
  'event_change',
  'attendance_rule',
  'certificate_template',
  'certificate_change',
  'role_handover',
  'support_access',
  'member_notice',
  'member_resource',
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
      sql`${t.kind} not in ('payment_match', 'interim_register') or ${t.requiredApprovals} = 2`,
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
