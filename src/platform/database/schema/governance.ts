import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgSequence,
  pgTable,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { applicationChange } from './membership';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });

export const minutesNumber = pgSequence('minutes_number');
export const decisionNumber = pgSequence('decision_number');

/**
 * One meeting, as it was first entered. What counts now, also for the title and the day, is in minutes_version, so
 * nothing is ever overwritten.
 */
export const minutes = pgTable('minutes', {
  id: key(),
  reference: text('reference').notNull().unique(),
  meetingTitle: text('meeting_title').notNull(),
  meetingOn: date('meeting_on').notNull(),
  createdBy: by('created_by').notNull(),
  createdAt: createdAt(),
});

/** The Secretary and the President, or the whole Board as well. Never anyone else. */
export const minutesAudiences = ['officers', 'board'] as const;

export const minutesVersion = pgTable(
  'minutes_version',
  {
    id: key(),
    minutesId: uuid('minutes_id')
      .notNull()
      .references(() => minutes.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
    meetingTitle: text('meeting_title').notNull(),
    meetingOn: date('meeting_on').notNull(),
    /** Who answers for these minutes. Gives no access: that follows the role. */
    ownerId: by('owner_id').notNull(),
    audience: text('audience', { enum: minutesAudiences }).notNull().default('officers'),
    fileId: uuid('file_id')
      .notNull()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    changeNote: text('change_note'),
    draftedBy: by('drafted_by').notNull(),
    approvalRequestId: uuid('approval_request_id')
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    approvedAt: instant('approved_at'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('minutes_version_number').on(t.minutesId, t.version),
    check('minutes_version_positive', sql`${t.version} > 0`),
    oneOf('minutes_version_audience', t.audience, minutesAudiences),
  ],
);

/** Papers that belong to one version. A private one stays with the Secretary and the President. */
export const minutesAttachment = pgTable(
  'minutes_attachment',
  {
    id: key(),
    minutesVersionId: uuid('minutes_version_id')
      .notNull()
      .references(() => minutesVersion.id, { onDelete: 'restrict' }),
    fileId: uuid('file_id')
      .notNull()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    label: text('label').notNull(),
    isPrivate: boolean('is_private').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique('minutes_attachment_once').on(t.minutesVersionId, t.fileId),
    index('minutes_attachment_file_idx').on(t.fileId),
  ],
);

/** Append-only. Ends what the Board may see of one approved version, at once. Only a new approval opens it again. */
export const minutesClosure = pgTable('minutes_closure', {
  id: key(),
  minutesVersionId: uuid('minutes_version_id')
    .notNull()
    .unique()
    .references(() => minutesVersion.id, { onDelete: 'restrict' }),
  reason: text('reason').notNull(),
  closedBy: by('closed_by').notNull(),
  closedAt: instant('closed_at').notNull().defaultNow(),
});

export const decisionStatuses = ['open', 'in_progress', 'done', 'superseded'] as const;

/** Append-only register. A change is a new version, so the old wording stays readable. */
export const decision = pgTable(
  'decision',
  {
    id: key(),
    reference: text('reference').notNull(),
    version: integer('version').notNull().default(1),
    summary: text('summary').notNull(),
    decidedOn: date('decided_on').notNull(),
    ownerId: by('owner_id'),
    dueOn: date('due_on'),
    status: text('status', { enum: decisionStatuses }).notNull().default('open'),
    minutesVersionId: uuid('minutes_version_id').references(() => minutesVersion.id, {
      onDelete: 'restrict',
    }),
    supersedesId: uuid('supersedes_id')
      .unique()
      .references((): AnyPgColumn => decision.id, { onDelete: 'restrict' }),
    /** Why this version differs from the one before. */
    changeNote: text('change_note'),
    recordedBy: by('recorded_by').notNull(),
    recordedAt: instant('recorded_at').notNull().defaultNow(),
  },
  (t) => [
    unique('decision_version').on(t.reference, t.version),
    oneOf('decision_status', t.status, decisionStatuses),
    check('decision_first_version', sql`(${t.version} = 1) = (${t.supersedesId} is null)`),
  ],
);

/**
 * Joins a decision to one approval in Membership, Finance or Education. Staff there read the number, the day, the status
 * and the note, and nothing else.
 */
export const decisionLink = pgTable(
  'decision_link',
  {
    id: key(),
    decisionId: uuid('decision_id')
      .notNull()
      .references(() => decision.id, { onDelete: 'restrict' }),
    applicationChangeId: uuid('application_change_id').references(() => applicationChange.id, {
      onDelete: 'restrict',
    }),
    approvalRequestId: uuid('approval_request_id').references(() => approvalRequest.id, {
      onDelete: 'restrict',
    }),
    note: text('note').notNull(),
    linkedBy: by('linked_by').notNull(),
    linkedAt: instant('linked_at').notNull().defaultNow(),
    endedAt: instant('ended_at'),
    endedBy: by('ended_by'),
    endReason: text('end_reason'),
  },
  (t) => [
    check(
      'decision_link_one_target',
      sql`num_nonnulls(${t.applicationChangeId}, ${t.approvalRequestId}) = 1`,
    ),
    check(
      'decision_link_ended',
      sql`num_nonnulls(${t.endedAt}, ${t.endedBy}, ${t.endReason}) in (0, 3)`,
    ),
    index('decision_link_decision_idx').on(t.decisionId),
    index('decision_link_request_idx').on(t.approvalRequestId),
    index('decision_link_change_idx').on(t.applicationChangeId),
  ],
);
