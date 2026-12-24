import { sql } from 'drizzle-orm';
import {
  check,
  date,
  integer,
  pgTable,
  text,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf } from './columns';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });

/** One meeting. Its text is in minutes_version, so an approved version is never overwritten. */
export const minutes = pgTable('minutes', {
  id: key(),
  reference: text('reference').notNull().unique(),
  meetingTitle: text('meeting_title').notNull(),
  meetingOn: date('meeting_on').notNull(),
  createdBy: by('created_by').notNull(),
  createdAt: createdAt(),
});

export const minutesVersion = pgTable(
  'minutes_version',
  {
    id: key(),
    minutesId: uuid('minutes_id')
      .notNull()
      .references(() => minutes.id, { onDelete: 'restrict' }),
    version: integer('version').notNull(),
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
  ],
);

const decisionStatuses = ['open', 'in_progress', 'done', 'superseded'] as const;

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
    recordedBy: by('recorded_by').notNull(),
    recordedAt: instant('recorded_at').notNull().defaultNow(),
  },
  (t) => [
    unique('decision_version').on(t.reference, t.version),
    oneOf('decision_status', t.status, decisionStatuses),
    check('decision_first_version', sql`(${t.version} = 1) = (${t.supersedesId} is null)`),
  ],
);
