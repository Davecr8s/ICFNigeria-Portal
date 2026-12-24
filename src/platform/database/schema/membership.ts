import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, steps, updatedAt } from './columns';
import { member } from './people';
import { storedFile } from './shared';
import { applicationStatuses, applicationTransitions } from './transitions';

/** `status` changes only through application_change. */
export const application = pgTable(
  'application',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    applicantUserId: text('applicant_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
    status: text('status', { enum: applicationStatuses }).notNull().default('draft'),
    // Field list waits for D05, so answers stay flexible and are validated by the application.
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf('application_status', t.status, applicationStatuses),
    uniqueIndex('application_one_open')
      .on(t.applicantUserId)
      .where(sql`${t.status} in ('draft', 'submitted', 'information_requested')`),
    index('application_status_idx').on(t.status, t.createdAt),
  ],
);

export const applicationChange = pgTable(
  'application_change',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    fromStatus: text('from_status', { enum: applicationStatuses }).notNull(),
    toStatus: text('to_status', { enum: applicationStatuses }).notNull(),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    reason: text('reason'),
    changedAt: instant('changed_at').notNull().defaultNow(),
  },
  (t) => [
    steps('application_change_allowed', t.fromStatus, t.toStatus, applicationTransitions),
    check(
      'application_change_reason',
      sql`${t.toStatus} not in ('information_requested', 'approved', 'declined') or ${t.reason} is not null`,
    ),
    index('application_change_application_idx').on(t.applicationId, t.changedAt),
  ],
);

/** What the applicant sent. Whether it is acceptable is recorded separately in evidence_review. */
export const applicationEvidence = pgTable(
  'application_evidence',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    fileId: uuid('file_id')
      .notNull()
      .unique()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    kind: text('kind').notNull(),
    submittedBy: text('submitted_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [index('application_evidence_application_idx').on(t.applicationId)],
);

export const declarations = ['accurate', 'privacy_notice', 'global_check'] as const;

/** Append-only. What the applicant agreed to when sending, and which version of the words they saw. */
export const applicationDeclaration = pgTable(
  'application_declaration',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    statement: text('statement', { enum: declarations }).notNull(),
    wording: text('wording').notNull(),
    agreedAt: instant('agreed_at').notNull().defaultNow(),
  },
  (t) => [
    oneOf('application_declaration_statement', t.statement, declarations),
    unique('application_declaration_once').on(t.applicationId, t.statement),
  ],
);

/**
 * Append-only. Someone already known who may be the same person. A hint for Membership only: nothing is
 * merged, and the applicant is never told.
 */
export const applicationMatch = pgTable(
  'application_match',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
    otherApplicationId: uuid('other_application_id').references(() => application.id, {
      onDelete: 'restrict',
    }),
    /** What agrees, such as `phone`. Never the value. */
    reasons: jsonb('reasons').$type<string[]>().notNull(),
    foundAt: instant('found_at').notNull().defaultNow(),
  },
  (t) => [
    check('application_match_one', sql`num_nonnulls(${t.memberId}, ${t.otherApplicationId}) = 1`),
    check('application_match_not_itself', sql`${t.otherApplicationId} <> ${t.applicationId}`),
    index('application_match_application_idx').on(t.applicationId),
  ],
);

/**
 * Append-only. What Membership received each time the applicant sent the application, so a later reply
 * never replaces what was reviewed before.
 */
export const applicationVersion = pgTable(
  'application_version',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    answers: jsonb('answers').$type<Record<string, string>>().notNull(),
    fileIds: jsonb('file_ids').$type<string[]>().notNull(),
    note: text('note'),
    /** Version of the statement that the details are true. */
    accurateWording: text('accurate_wording').notNull(),
    sentAt: instant('sent_at').notNull().defaultNow(),
  },
  (t) => [
    unique('application_version_once').on(t.applicationId, t.version),
    check('application_version_number', sql`${t.version} > 0`),
  ],
);

/** Append-only. The newest row says who looks after the application. Empty means nobody. */
export const applicationAssignment = pgTable(
  'application_assignment',
  {
    id: key(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => application.id, { onDelete: 'restrict' }),
    assignedTo: text('assigned_to').references(() => user.id, { onDelete: 'restrict' }),
    assignedBy: text('assigned_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    assignedAt: instant('assigned_at').notNull().defaultNow(),
  },
  (t) => [index('application_assignment_application_idx').on(t.applicationId, t.assignedAt)],
);

export const evidenceOutcomes = ['accepted', 'rejected', 'unclear'] as const;

export const evidenceReview = pgTable(
  'evidence_review',
  {
    id: key(),
    evidenceId: uuid('evidence_id')
      .notNull()
      .references(() => applicationEvidence.id, { onDelete: 'restrict' }),
    outcome: text('outcome', { enum: evidenceOutcomes }).notNull(),
    reason: text('reason').notNull(),
    reviewedBy: text('reviewed_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    reviewedAt: instant('reviewed_at').notNull().defaultNow(),
  },
  (t) => [
    oneOf('evidence_review_outcome', t.outcome, evidenceOutcomes),
    index('evidence_review_evidence_idx').on(t.evidenceId, t.reviewedAt),
  ],
);

/** A period of membership. Dates and tiers come from approved rules (D02, D03). Terms cannot overlap. */
export const membershipTerm = pgTable(
  'membership_term',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    tierCode: text('tier_code').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    endedEarlyOn: date('ended_early_on'),
    endReason: text('end_reason'),
  },
  (t) => [
    check('membership_term_period', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'membership_term_early_end',
      sql`(${t.endedEarlyOn} is null) = (${t.endReason} is null) and (${t.endedEarlyOn} is null or ${t.endedEarlyOn} between ${t.startsOn} and ${t.endsOn})`,
    ),
  ],
);
