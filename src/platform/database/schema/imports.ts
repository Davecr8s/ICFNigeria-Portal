import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import {
  createdAt,
  currency,
  currencyCheck,
  instant,
  key,
  money,
  oneOf,
  updatedAt,
} from './columns';
import { member } from './people';
import { approvalRequest, storedFile } from './shared';

/** The three `interim` sources are the sheets of the January register. They are only ever committed together. */
export const importSources = [
  'master_list',
  'global_report',
  'historic_form',
  'payment_history',
  'opening_balance',
  'interim_renewals',
  'interim_payments',
  'interim_unmatched',
] as const;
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
/** What a balance without a minus sign means in the file. A person says so; it is never guessed. */
export const balanceSigns = ['owes', 'credit'] as const;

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
    /** Only for opening balances. */
    positiveMeans: text('positive_means', { enum: balanceSigns }),
    /** What every amount is in, as a person said, when the file has no column for it. */
    currency: text('currency'),
    requestedBy: text('requested_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    requestedAt: instant('requested_at').notNull().defaultNow(),
  },
  (t) => [
    unique('import_check_number').on(t.importId, t.number),
    oneOf('import_check_date_format', t.dateFormat, importDateFormats),
    oneOf('import_check_positive_means', t.positiveMeans, balanceSigns),
    currencyCheck('import_check_currency', t.currency),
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
  'details_added',
  'payment_recorded',
  'balance_recorded',
  'renewal_recorded',
  'unmatched_listed',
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

/** Append-only. What one dry run read, so that a second run of the same file can be compared with it. */
export const importReport = pgTable(
  'import_report',
  {
    checkId: uuid('check_id')
      .primaryKey()
      .references(() => importCheck.id, { onDelete: 'restrict' }),
    /** As a spreadsheet numbers it. The January register has a title above its headings. */
    headingRow: integer('heading_row').notNull(),
    rows: integer('rows').notNull(),
    /** Rows of the January register that hold only a number printed in advance. */
    emptyRows: integer('empty_rows').notNull(),
    /** A fingerprint of every row, its result and its reasons. */
    resultSha256: text('result_sha256').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check('import_report_sha256', sql`${t.resultSha256} ~ '^[0-9a-f]{64}$'`),
    check(
      'import_report_rows',
      sql`${t.rows} >= 0 and ${t.emptyRows} >= 0 and ${t.headingRow} > 0`,
    ),
  ],
);

/** Append-only. What the owner of the source says it holds, to compare with what was read. */
export const importControl = pgTable(
  'import_control',
  {
    checkId: uuid('check_id')
      .notNull()
      .references(() => importCheck.id, { onDelete: 'restrict' }),
    currency: currency(),
    rows: integer('rows').notNull(),
    amountMinor: money('amount_minor').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.checkId, t.currency] }),
    currencyCheck('import_control_currency', t.currency),
    check('import_control_rows', sql`${t.rows} >= 0`),
  ],
);

export const importTotalStages = ['file', 'before', 'added', 'after'] as const;

/** Append-only. Money by calendar year: in the file, and in the portal before and after an approval. */
export const importTotal = pgTable(
  'import_total',
  {
    checkId: uuid('check_id')
      .notNull()
      .references(() => importCheck.id, { onDelete: 'restrict' }),
    stage: text('stage', { enum: importTotalStages }).notNull(),
    /** A year, or `unknown` when the row has no readable date. */
    period: text('period').notNull(),
    currency: currency(),
    rows: integer('rows').notNull(),
    amountMinor: money('amount_minor').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.checkId, t.stage, t.period, t.currency] }),
    oneOf('import_total_stage', t.stage, importTotalStages),
    currencyCheck('import_total_currency', t.currency),
    check('import_total_period', sql`${t.period} ~ '^([0-9]{4}|unknown)$'`),
  ],
);

/** Append-only. Why a file, its stated totals and what goes in do not agree. The newest counts. */
export const importExplanation = pgTable(
  'import_explanation',
  {
    id: key(),
    checkId: uuid('check_id')
      .notNull()
      .references(() => importCheck.id, { onDelete: 'restrict' }),
    /** A fingerprint of the difference it explains. Another difference needs another explanation. */
    difference: text('difference').notNull(),
    reason: text('reason').notNull(),
    explainedBy: text('explained_by')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    explainedAt: instant('explained_at').notNull().defaultNow(),
  },
  (t) => [
    check('import_explanation_difference', sql`${t.difference} ~ '^[0-9a-f]{64}$'`),
    index('import_explanation_check_idx').on(t.checkId, t.explainedAt),
  ],
);

const imported = () => ({
  id: key(),
  memberId: uuid('member_id')
    .notNull()
    .references(() => member.id, { onDelete: 'restrict' }),
  amountMinor: money('amount_minor').notNull(),
  currency: currency(),
  /** The row it came from, and through it the file, the approval and the reason. */
  rowId: uuid('row_id')
    .notNull()
    .unique()
    .references(() => importRow.id, { onDelete: 'restrict' }),
  createdAt: createdAt(),
});

/**
 * Append-only. A payment from before the portal, as ICF Nigeria's own records give it. It is not a `payment`: no
 * provider or bank line confirmed it here, so it settles no invoice, activates nobody and never gets a new receipt.
 */
export const earlierPayment = pgTable(
  'earlier_payment',
  {
    ...imported(),
    /** The reference in the source. It keeps the same payment from being added twice. */
    sourceReference: text('source_reference').notNull().unique(),
    paidOn: date('paid_on').notNull(),
    /** The number of the receipt that was already issued, exactly as written. */
    receiptNumber: text('receipt_number'),
    payerName: text('payer_name'),
    purpose: text('purpose'),
  },
  (t) => [
    currencyCheck('earlier_payment_currency', t.currency),
    check('earlier_payment_amount', sql`${t.amountMinor} > 0`),
    index('earlier_payment_member_idx').on(t.memberId, t.paidOn),
  ],
);

/** Append-only. What a member owed on one day, from before the portal. Never an invoice. Below zero is a credit. */
export const openingBalance = pgTable(
  'opening_balance',
  { ...imported(), asAt: date('as_at').notNull() },
  (t) => [
    unique('opening_balance_once').on(t.memberId, t.currency, t.asAt),
    currencyCheck('opening_balance_currency', t.currency),
  ],
);

const sheet = (name: string) =>
  uuid(name)
    .notNull()
    .references(() => importCheck.id, { onDelete: 'restrict' });

/**
 * Append-only. Asks two directors to add one January register: exactly these three checks, for this membership year.
 * It is added when both have approved, all three sheets together. One register for each year.
 */
export const registerRequest = pgTable(
  'register_request',
  {
    id: key(),
    approvalRequestId: uuid('approval_request_id')
      .notNull()
      .unique()
      .references(() => approvalRequest.id, { onDelete: 'restrict' }),
    /** The year the dues are for, as a person said. No sheet has a column for it. */
    renewalYear: integer('renewal_year').notNull(),
    renewalsCheckId: sheet('renewals_check_id'),
    paymentsCheckId: sheet('payments_check_id'),
    unmatchedCheckId: sheet('unmatched_check_id'),
    /** A fingerprint of what would go in. A later decision about a row needs a new request. */
    contents: text('contents').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check('register_request_contents', sql`${t.contents} ~ '^[0-9a-f]{64}$'`),
    check('register_request_year', sql`${t.renewalYear} between 2000 and 2100`),
  ],
);

const registered = () => ({
  id: key(),
  amountMinor: money('amount_minor').notNull(),
  currency: currency(),
  /** The row it came from, and through it the file. */
  rowId: uuid('row_id')
    .notNull()
    .unique()
    .references(() => importRow.id, { onDelete: 'restrict' }),
  requestId: uuid('request_id')
    .notNull()
    .references(() => registerRequest.id, { onDelete: 'restrict' }),
  createdAt: createdAt(),
});

/**
 * Append-only. Dues that the January register asked a member for. Not an invoice: it opens no membership period, and it
 * stops the portal from billing the same person again for that year.
 */
export const interimRenewal = pgTable(
  'interim_renewal',
  {
    ...registered(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    renewalYear: integer('renewal_year').notNull(),
    renewalReference: text('renewal_reference').notNull().unique(),
    /** As written in the register. Not a tier of the approved fees. */
    tier: text('tier'),
    purpose: text('purpose'),
    confirmedOn: date('confirmed_on').notNull(),
  },
  (t) => [
    unique('interim_renewal_once').on(t.memberId, t.renewalYear),
    currencyCheck('interim_renewal_currency', t.currency),
    check('interim_renewal_amount', sql`${t.amountMinor} > 0`),
  ],
);

/** Append-only. Money that the January register counted. Not a `payment`, and it never gets a new receipt. */
export const interimPayment = pgTable(
  'interim_payment',
  {
    ...registered(),
    renewalId: uuid('renewal_id')
      .notNull()
      .references(() => interimRenewal.id, { onDelete: 'restrict' }),
    /** The payment number of the register. */
    sourceReference: text('source_reference').notNull().unique(),
    bankReference: text('bank_reference'),
    paidOn: date('paid_on').notNull(),
    payerName: text('payer_name'),
    /** The receipt that was already issued, exactly as written. */
    receiptNumber: text('receipt_number'),
  },
  (t) => [
    index('interim_payment_renewal_idx').on(t.renewalId, t.paidOn),
    uniqueIndex('interim_payment_receipt').on(sql`upper(${t.receiptNumber})`),
    // The portal looks for it whenever a line of a bank statement is matched.
    uniqueIndex('interim_payment_bank').on(sql`upper(${t.bankReference})`),
    currencyCheck('interim_payment_currency', t.currency),
    check('interim_payment_amount', sql`${t.amountMinor} > 0`),
  ],
);

/** Append-only. Money of the January register whose owner nobody knows. It counts for nobody. */
export const interimUnmatched = pgTable(
  'interim_unmatched',
  {
    ...registered(),
    sourceReference: text('source_reference').notNull().unique(),
    bankReference: text('bank_reference'),
    paidOn: date('paid_on').notNull(),
    refundRequested: boolean('refund_requested').notNull(),
  },
  (t) => [
    currencyCheck('interim_unmatched_currency', t.currency),
    check('interim_unmatched_amount', sql`${t.amountMinor} > 0`),
  ],
);
