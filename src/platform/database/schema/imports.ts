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
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, instant, key, oneOf, updatedAt } from './columns';
import { member } from './people';
import { storedFile } from './shared';

export const importSources = ['master_list', 'global_report'] as const;
export const importStatuses = [
  'uploaded',
  'checking',
  'failed',
  'review',
  'committed',
  'cancelled',
] as const;

/** One file that someone wants to import. Nothing in it reaches a member record before an approval. */
export const importBatch = pgTable(
  'import_batch',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    source: text('source', { enum: importSources }).notNull(),
    fileId: uuid('file_id')
      .notNull()
      .unique()
      .references(() => storedFile.id, { onDelete: 'restrict' }),
    fileSha256: text('file_sha256').notNull(),
    /** What the sender calls this version of the file, and the date it describes. */
    versionLabel: text('version_label').notNull(),
    fileDate: date('file_date').notNull(),
    status: text('status', { enum: importStatuses }).notNull().default('uploaded'),
    /** Why the whole file could not be read. */
    problem: text('problem'),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf('import_batch_source', t.source, importSources),
    oneOf('import_batch_status', t.status, importStatuses),
    check('import_batch_sha256', sql`${t.fileSha256} ~ '^[0-9a-f]{64}$'`),
    check('import_batch_problem', sql`(${t.status} = 'failed') = (${t.problem} is not null)`),
    index('import_batch_content_idx').on(t.source, t.fileSha256),
    index('import_batch_status_idx').on(t.status, t.createdAt),
  ],
);

export const importDateFormats = ['ymd', 'dmy', 'mdy'] as const;

/** Append-only. One dry run, with the column matching it used. The highest number counts. */
export const importCheck = pgTable(
  'import_check',
  {
    id: key(),
    importId: uuid('import_id')
      .notNull()
      .references(() => importBatch.id, { onDelete: 'restrict' }),
    number: integer('number').notNull(),
    /** Our field and the heading chosen for it. */
    columns: jsonb('columns').$type<Record<string, string>>().notNull(),
    /** Headings nobody chose. Their contents are not copied. */
    ignored: jsonb('ignored').$type<string[]>().notNull(),
    dateFormat: text('date_format', { enum: importDateFormats }).notNull(),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    requestedAt: instant('requested_at').notNull().defaultNow(),
  },
  (t) => [
    unique('import_check_number').on(t.importId, t.number),
    oneOf('import_check_date_format', t.dateFormat, importDateFormats),
  ],
);

export const importResults = [
  'ready',
  'no_change',
  'duplicate',
  'conflict',
  'held',
  'rejected',
] as const;
export type ImportCandidate = {
  memberId: string;
  reasons: string[];
  confidence: 'high' | 'medium' | 'low';
};

/** Append-only. One row of the file as read by one dry run: a proposal, never a fact. */
export const importRow = pgTable(
  'import_row',
  {
    id: key(),
    checkId: uuid('check_id')
      .notNull()
      .references(() => importCheck.id, { onDelete: 'restrict' }),
    /** As a spreadsheet numbers it: the headings are row 1. */
    rowNumber: integer('row_number').notNull(),
    data: jsonb('data').$type<Record<string, string>>().notNull(),
    result: text('result', { enum: importResults }).notNull(),
    reasons: jsonb('reasons').$type<string[]>().notNull(),
    /** Worth knowing, without changing the result. */
    notes: jsonb('notes').$type<string[]>().notNull(),
    /** Found by an exact Chapter ID or a verified Global ID only. */
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
    /** People who may be the same. A hint, never a match. */
    candidates: jsonb('candidates').$type<ImportCandidate[]>().notNull(),
  },
  (t) => [
    unique('import_row_number').on(t.checkId, t.rowNumber),
    oneOf('import_row_result', t.result, importResults),
    index('import_row_result_idx').on(t.checkId, t.result, t.rowNumber),
  ],
);

export const importDecisions = ['same_person', 'new_person', 'leave_out'] as const;

/** Append-only. What a reviewer said about one row. The newest counts. */
export const importRowDecision = pgTable(
  'import_row_decision',
  {
    id: key(),
    rowId: uuid('row_id')
      .notNull()
      .references(() => importRow.id, { onDelete: 'restrict' }),
    decision: text('decision', { enum: importDecisions }).notNull(),
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    decidedBy: text('decided_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    decidedAt: instant('decided_at').notNull().defaultNow(),
  },
  (t) => [
    oneOf('import_row_decision_value', t.decision, importDecisions),
    check(
      'import_row_decision_member',
      sql`(${t.decision} = 'same_person') = (${t.memberId} is not null)`,
    ),
    index('import_row_decision_row_idx').on(t.rowId, t.decidedAt),
  ],
);

/** Append-only. The approval. One for each import, never by the person who uploaded the file. */
export const importCommit = pgTable('import_commit', {
  id: key(),
  importId: uuid('import_id')
    .notNull()
    .unique()
    .references(() => importBatch.id, { onDelete: 'restrict' }),
  checkId: uuid('check_id')
    .notNull()
    .references(() => importCheck.id, { onDelete: 'restrict' }),
  reason: text('reason').notNull(),
  approvedBy: text('approved_by')
    .notNull()
    .references(() => user.id, { onDelete: 'restrict' }),
  approvedAt: instant('approved_at').notNull().defaultNow(),
});

export const importOutcomes = [
  'member_created',
  'chapter_id_added',
  'global_id_linked',
  'status_recorded',
  'no_change',
  'left_out',
] as const;

/** Append-only. What happened to every row of an approved import, so that the totals always add up. */
export const importRowOutcome = pgTable(
  'import_row_outcome',
  {
    rowId: uuid('row_id')
      .primaryKey()
      .references(() => importRow.id, { onDelete: 'restrict' }),
    commitId: uuid('commit_id')
      .notNull()
      .references(() => importCommit.id, { onDelete: 'restrict' }),
    outcome: text('outcome', { enum: importOutcomes }).notNull(),
    /** Why a row was left out. */
    why: text('why'),
    memberId: uuid('member_id').references(() => member.id, { onDelete: 'restrict' }),
  },
  (t) => [
    oneOf('import_row_outcome_value', t.outcome, importOutcomes),
    check('import_row_outcome_why', sql`(${t.outcome} = 'left_out') = (${t.why} is not null)`),
    index('import_row_outcome_commit_idx').on(t.commitId, t.outcome),
  ],
);
