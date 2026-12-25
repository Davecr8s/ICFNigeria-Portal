import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgSequence,
  pgTable,
  pgView,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './access';
import { createdAt, currency, currencyCheck, instant, key, money, oneOf, quoted } from './columns';
import { application, membershipTerm } from './membership';
import { globalStatusCheck, member } from './people';
import { approvalRequest, storedFile } from './shared';

const by = (name: string) => text(name).references(() => user.id, { onDelete: 'restrict' });
const approval = () =>
  uuid('approval_request_id')
    .unique()
    .references(() => approvalRequest.id, { onDelete: 'restrict' });

const file = (name: string) => uuid(name).references(() => storedFile.id, { onDelete: 'restrict' });

/** Fees exist only as approved, dated versions. No fee is built in (D02). */
export const feeSchedule = pgTable(
  'fee_schedule',
  {
    id: key(),
    name: text('name').notNull(),
    version: integer('version').notNull(),
    currency: currency(),
    effectiveFrom: date('effective_from').notNull(),
    effectiveTo: date('effective_to'),
    status: text('status', { enum: ['draft', 'approved', 'retired'] })
      .notNull()
      .default('draft'),
    draftedBy: by('drafted_by').notNull(),
    approvalRequestId: approval(),
    approvedAt: instant('approved_at'),
    createdAt: createdAt(),
    // The membership year these dues are for. Empty when the schedule holds no dues.
    renewalYear: integer('renewal_year'),
    termStartsOn: date('term_starts_on'),
    termEndsOn: date('term_ends_on'),
    // One of the two is needed before approval: a fixed day, or days after the invoice is issued.
    dueOn: date('due_on'),
    dueDays: integer('due_days'),
  },
  (t) => [
    unique('fee_schedule_version').on(t.name, t.version),
    currencyCheck('fee_schedule_currency', t.currency),
    oneOf('fee_schedule_status', t.status, ['draft', 'approved', 'retired']),
    check(
      'fee_schedule_period',
      sql`${t.effectiveTo} is null or ${t.effectiveTo} >= ${t.effectiveFrom}`,
    ),
    check('fee_schedule_approved', sql`(${t.status} = 'draft') = (${t.approvedAt} is null)`),
    check('fee_schedule_year', sql`${t.renewalYear} between 2000 and 2200`),
    check('fee_schedule_term', sql`${t.termEndsOn} >= ${t.termStartsOn}`),
    check(
      'fee_schedule_due',
      sql`num_nonnulls(${t.dueOn}, ${t.dueDays}) <= 1 and (${t.dueDays} is null or ${t.dueDays} between 0 and 366)`,
    ),
  ],
);

export const feePurposes = ['membership', 'joining', 'renewal', 'event', 'other'] as const;
/** Purposes that concern membership. Only these can lead to an activation. */
export const duesPurposes = ['membership', 'joining', 'renewal'] as const;
/** What a tier may ask for. A claim or an unclear finding never proves a tier, so neither is here. */
export const tierGlobalStatuses = ['not_claimed', 'valid', 'expired'] as const;

export const feeRule = pgTable(
  'fee_rule',
  {
    id: key(),
    scheduleId: uuid('schedule_id')
      .notNull()
      .references(() => feeSchedule.id, { onDelete: 'restrict' }),
    code: text('code').notNull(),
    purpose: text('purpose', { enum: feePurposes }).notNull(),
    description: text('description').notNull(),
    amountMinor: money('amount_minor').notNull(),
    tierCode: text('tier_code'),
    tierName: text('tier_name'),
    // The ICF Global statuses that lead to this tier. Two tiers of one purpose cannot share a status.
    globalStatuses: text('global_statuses', { enum: tierGlobalStatuses }).array(),
  },
  (t) => [
    unique('fee_rule_code').on(t.scheduleId, t.code),
    check(
      'fee_rule_global_statuses',
      sql`${t.globalStatuses} <@ array[${quoted(tierGlobalStatuses)}]::text[]`,
    ),
    oneOf('fee_rule_purpose', t.purpose, feePurposes),
    check('fee_rule_amount', sql`${t.amountMinor} >= 0`),
  ],
);

/** Who pays. The beneficiary is the member on the invoice and may be someone else. */
export const payer = pgTable(
  'payer',
  {
    id: key(),
    kind: text('kind', { enum: ['person', 'organisation'] }).notNull(),
    name: text('name').notNull(),
    email: text('email'),
    memberId: uuid('member_id')
      .unique()
      .references(() => member.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [oneOf('payer_kind', t.kind, ['person', 'organisation'])],
);

/** Gives each invoice its number. A number is never used twice, and a gap means nothing. */
export const invoiceNumber = pgSequence('invoice_number');
export const receiptNumber = pgSequence('receipt_number');

/** Frozen once issued. A mistake is voided and replaced, never edited. */
export const invoice = pgTable(
  'invoice',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    payerId: uuid('payer_id').references(() => payer.id, { onDelete: 'restrict' }),
    feeScheduleId: uuid('fee_schedule_id').references(() => feeSchedule.id, {
      onDelete: 'restrict',
    }),
    currency: currency(),
    totalMinor: money('total_minor').notNull(),
    status: text('status', { enum: ['draft', 'issued', 'void'] })
      .notNull()
      .default('draft'),
    periodLabel: text('period_label'),
    termStartsOn: date('term_starts_on'),
    termEndsOn: date('term_ends_on'),
    dueOn: date('due_on'),
    createdBy: by('created_by'),
    createdAt: createdAt(),
    issuedAt: instant('issued_at'),
    issuedBy: by('issued_by'),
    voidedAt: instant('voided_at'),
    voidedBy: by('voided_by'),
    voidReason: text('void_reason'),
    replacesInvoiceId: uuid('replaces_invoice_id')
      .unique()
      .references((): AnyPgColumn => invoice.id, { onDelete: 'restrict' }),
    // Copied when issued, so that a later change to a person, a payer or a tier changes no invoice.
    beneficiaryName: text('beneficiary_name'),
    beneficiaryChapterId: text('beneficiary_chapter_id'),
    payerName: text('payer_name'),
    // Only for dues: the membership year, the tier and the evidence that led to it.
    renewalYear: integer('renewal_year'),
    tierCode: text('tier_code'),
    tierName: text('tier_name'),
    globalStatus: text('global_status', { enum: tierGlobalStatuses }),
    globalStatusCheckId: uuid('global_status_check_id').references(() => globalStatusCheck.id, {
      onDelete: 'restrict',
    }),
    applicationId: uuid('application_id').references(() => application.id, {
      onDelete: 'restrict',
    }),
  },
  (t) => [
    uniqueIndex('invoice_one_dues')
      .on(t.memberId, t.renewalYear)
      .where(sql`${t.status} = 'issued' and ${t.renewalYear} is not null`),
    unique('invoice_id_currency').on(t.id, t.currency),
    currencyCheck('invoice_currency', t.currency),
    oneOf('invoice_status', t.status, ['draft', 'issued', 'void']),
    check('invoice_total', sql`${t.totalMinor} > 0`),
    check('invoice_term', sql`${t.termEndsOn} >= ${t.termStartsOn}`),
    check('invoice_issued', sql`${t.status} <> 'issued' or ${t.issuedAt} is not null`),
    check(
      'invoice_voided',
      sql`(${t.status} = 'void') = (${t.voidedAt} is not null) and (${t.voidedAt} is null) = (${t.voidReason} is null)`,
    ),
    index('invoice_member_idx').on(t.memberId),
  ],
);

export const invoiceLine = pgTable(
  'invoice_line',
  {
    id: key(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    purpose: text('purpose', { enum: feePurposes }).notNull(),
    feeRuleId: uuid('fee_rule_id').references(() => feeRule.id, { onDelete: 'restrict' }),
    description: text('description').notNull(),
    quantity: integer('quantity').notNull().default(1),
    unitMinor: money('unit_minor').notNull(),
    amountMinor: money('amount_minor').notNull(),
  },
  (t) => [
    unique('invoice_line_position').on(t.invoiceId, t.position),
    oneOf('invoice_line_purpose', t.purpose, feePurposes),
    check('invoice_line_quantity', sql`${t.quantity} > 0`),
    check(
      'invoice_line_amount',
      sql`${t.unitMinor} >= 0 and ${t.amountMinor} = ${t.quantity} * ${t.unitMinor}`,
    ),
  ],
);

export const attemptStatuses = [
  'started',
  'pending',
  'verified',
  'failed',
  'mismatched',
  'expired',
] as const;
/** Why confirmed money waits: the invoice is no longer issued, or owes less than was paid (D07). */
export const postingHolds = ['not_issued', 'over_balance'] as const;

/**
 * One try at paying online. It never counts as a payment. Card details are never stored. What it is for is
 * fixed when it starts; only what the provider answered is added. The columns that may be empty are so only for
 * rows from before P17: a trigger asks for them.
 */
export const paymentAttempt = pgTable(
  'payment_attempt',
  {
    id: key(),
    invoiceId: uuid('invoice_id').notNull(),
    provider: text('provider').notNull(),
    providerReference: text('provider_reference').notNull(),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    status: text('status', { enum: attemptStatuses }).notNull().default('started'),
    createdAt: createdAt(),
    settledAt: instant('settled_at'),
    startedBy: by('started_by'),
    // Empty when the beneficiary pays.
    payerId: uuid('payer_id').references(() => payer.id, { onDelete: 'restrict' }),
    payerName: text('payer_name'),
    beneficiaryName: text('beneficiary_name'),
    purpose: text('purpose'),
    expiresAt: instant('expires_at'),
    checkoutUrl: text('checkout_url'),
    checkedAt: instant('checked_at'),
    // What the provider said was paid, whether or not it agrees.
    reportedMinor: money('reported_minor'),
    reportedCurrency: text('reported_currency'),
    // The provider confirmed it after the portal had given up on it.
    late: boolean('late').notNull().default(false),
    // When the provider says it was paid. Empty if it did not say.
    reportedPaidAt: instant('reported_paid_at'),
    // Confirmed money that could not be posted by itself, and why.
    holdReason: text('hold_reason', { enum: postingHolds }),
  },
  (t) => [
    unique('payment_attempt_reference').on(t.provider, t.providerReference),
    foreignKey({
      name: 'payment_attempt_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    oneOf('payment_attempt_status', t.status, attemptStatuses),
    oneOf('payment_attempt_hold', t.holdReason, postingHolds),
    check('payment_attempt_held', sql`${t.holdReason} is null or ${t.status} = 'verified'`),
    check('payment_attempt_amount', sql`${t.amountMinor} > 0`),
    index('payment_attempt_invoice_idx').on(t.invoiceId),
    uniqueIndex('payment_attempt_one_open')
      .on(t.invoiceId)
      .where(sql`${t.status} in ('started', 'pending')`),
  ],
);

export const noticeOutcomes = ['received', 'posted', 'ignored', 'held', 'resolved'] as const;
/** What a person must look into before anything else happens. */
export const noticeHolds = [
  ...postingHolds,
  'unknown_reference',
  'mismatched',
  'not_confirmed',
  'correction',
] as const;

/** Notices from a payment provider, so a repeated notice is recognised. No message bodies. */
export const providerEvent = pgTable(
  'provider_event',
  {
    id: key(),
    provider: text('provider').notNull(),
    eventKey: text('event_key').notNull(),
    kind: text('kind').notNull(),
    providerReference: text('provider_reference'),
    outcome: text('outcome', { enum: noticeOutcomes }).notNull().default('received'),
    receivedAt: instant('received_at').notNull().defaultNow(),
    processedAt: instant('processed_at'),
    attemptId: uuid('attempt_id').references(() => paymentAttempt.id, { onDelete: 'restrict' }),
    holdReason: text('hold_reason', { enum: noticeHolds }),
  },
  (t) => [
    unique('provider_event_key').on(t.provider, t.eventKey),
    oneOf('provider_event_outcome', t.outcome, noticeOutcomes),
    oneOf('provider_event_hold', t.holdReason, noticeHolds),
    // What was dealt with keeps the reason for which it waited.
    check(
      'provider_event_held',
      sql`(${t.outcome} in ('held', 'resolved')) = (${t.holdReason} is not null)`,
    ),
    index('provider_event_attempt_idx').on(t.attemptId),
  ],
);

/**
 * Which columns of one bank account's file hold what, as Finance chose them. A bank names its columns as it likes, so
 * nothing is guessed (D09). Never edited: the newest row of an account counts, and each statement keeps the one it used.
 */
export const statementLayout = pgTable(
  'statement_layout',
  {
    id: key(),
    accountLabel: text('account_label').notNull(),
    dateColumn: text('date_column').notNull(),
    descriptionColumn: text('description_column').notNull(),
    referenceColumn: text('reference_column'),
    /** Either two columns, or one in which money out has a minus sign. */
    moneyInColumn: text('money_in_column'),
    moneyOutColumn: text('money_out_column'),
    amountColumn: text('amount_column'),
    createdBy: by('created_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'statement_layout_amounts',
      sql`(${t.amountColumn} is null and num_nonnulls(${t.moneyInColumn}, ${t.moneyOutColumn}) = 2) or (${t.amountColumn} is not null and num_nonnulls(${t.moneyInColumn}, ${t.moneyOutColumn}) = 0)`,
    ),
    index('statement_layout_account_idx').on(t.accountLabel, t.createdAt),
  ],
);

export const bankStatement = pgTable(
  'bank_statement',
  {
    id: key(),
    fileSha256: text('file_sha256').notNull().unique(),
    fileId: uuid('file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    accountLabel: text('account_label').notNull(),
    currency: currency(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    openingMinor: money('opening_minor').notNull(),
    closingMinor: money('closing_minor').notNull(),
    /** Lines in the file, and how many of them an earlier statement of the same account already had. */
    lines: integer('lines'),
    alreadyKnown: integer('already_known'),
    /** The columns that were read. Empty for the portal's own headings. */
    layoutId: uuid('layout_id').references(() => statementLayout.id, { onDelete: 'restrict' }),
    importedBy: by('imported_by').notNull(),
    importedAt: instant('imported_at').notNull().defaultNow(),
  },
  (t) => [
    unique('bank_statement_id_currency').on(t.id, t.currency),
    currencyCheck('bank_statement_currency', t.currency),
    check('bank_statement_period', sql`${t.endsOn} >= ${t.startsOn}`),
    check('bank_statement_sha256', sql`${t.fileSha256} ~ '^[0-9a-f]{64}$'`),
  ],
);

/** One line of a bank statement, as the bank reported it. Money out is negative. */
export const bankEntry = pgTable(
  'bank_entry',
  {
    id: key(),
    statementId: uuid('statement_id').notNull(),
    lineNumber: integer('line_number').notNull(),
    // Made from the bank's own details, so the same line in an overlapping statement is refused.
    externalKey: text('external_key').notNull().unique(),
    bookedOn: date('booked_on').notNull(),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    narration: text('narration').notNull(),
    bankReference: text('bank_reference'),
  },
  (t) => [
    unique('bank_entry_line').on(t.statementId, t.lineNumber),
    unique('bank_entry_id_currency').on(t.id, t.currency),
    foreignKey({
      name: 'bank_entry_statement_fk',
      columns: [t.statementId, t.currency],
      foreignColumns: [bankStatement.id, bankStatement.currency],
    }).onDelete('restrict'),
    check('bank_entry_amount', sql`${t.amountMinor} <> 0`),
  ],
);

/** Proposed owner of an unclear transfer. Nothing is posted until two people approve it. */
export const paymentMatch = pgTable(
  'payment_match',
  {
    id: key(),
    bankEntryId: uuid('bank_entry_id').notNull(),
    currency: currency(),
    approvalRequestId: approval().notNull(),
    /** A match that was sent back is never edited. The next one gets the next number. */
    version: integer('version').notNull().default(1),
    /** Who sent the money, as Finance read it from the evidence. */
    payerKind: text('payer_kind', { enum: ['person', 'organisation'] }),
    payerName: text('payer_name'),
    /** What no invoice takes. Always written down, so that shares and credit equal the transfer (D07). */
    creditMinor: money('credit_minor')
      .notNull()
      .default(sql`0`),
    /** Why this is not the same money as a line that looks like it. */
    duplicateNote: text('duplicate_note'),
    evidence: text('evidence').notNull(),
    /** Before P20 a match had one file here. Now see `payment_match_evidence`. */
    evidenceFileId: uuid('evidence_file_id').references(() => storedFile.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    unique('payment_match_id_currency').on(t.id, t.currency),
    unique('payment_match_version').on(t.bankEntryId, t.version),
    check('payment_match_credit', sql`${t.creditMinor} >= 0`),
    check('payment_match_payer', sql`num_nonnulls(${t.payerKind}, ${t.payerName}) in (0, 2)`),
    oneOf('payment_match_payer_kind', t.payerKind, ['person', 'organisation']),
    foreignKey({
      name: 'payment_match_bank_entry_fk',
      columns: [t.bankEntryId, t.currency],
      foreignColumns: [bankEntry.id, bankEntry.currency],
    }).onDelete('restrict'),
    index('payment_match_bank_entry_idx').on(t.bankEntryId),
  ],
);

export const paymentMatchLine = pgTable(
  'payment_match_line',
  {
    id: key(),
    matchId: uuid('match_id').notNull(),
    invoiceId: uuid('invoice_id').notNull(),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
  },
  (t) => [
    unique('payment_match_line_invoice').on(t.matchId, t.invoiceId),
    foreignKey({
      name: 'payment_match_line_match_fk',
      columns: [t.matchId, t.currency],
      foreignColumns: [paymentMatch.id, paymentMatch.currency],
    }).onDelete('restrict'),
    foreignKey({
      name: 'payment_match_line_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    check('payment_match_line_amount', sql`${t.amountMinor} > 0`),
  ],
);

/** Money the provider or bank confirmed. Append-only: corrections are adjustments. */
export const payment = pgTable(
  'payment',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    channel: text('channel', { enum: ['gateway', 'bank_transfer'] }).notNull(),
    provider: text('provider').notNull(),
    externalReference: text('external_reference').notNull(),
    attemptId: uuid('attempt_id')
      .unique()
      .references(() => paymentAttempt.id, { onDelete: 'restrict' }),
    bankEntryId: uuid('bank_entry_id').unique(),
    matchId: uuid('match_id')
      .unique()
      .references(() => paymentMatch.id, { onDelete: 'restrict' }),
    payerId: uuid('payer_id').references(() => payer.id, { onDelete: 'restrict' }),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    paidAt: instant('paid_at').notNull(),
    verifiedAt: instant('verified_at').notNull(),
    recordedBy: by('recorded_by'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('payment_external_reference').on(t.provider, t.externalReference),
    unique('payment_id_currency').on(t.id, t.currency),
    foreignKey({
      name: 'payment_bank_entry_fk',
      columns: [t.bankEntryId, t.currency],
      foreignColumns: [bankEntry.id, bankEntry.currency],
    }).onDelete('restrict'),
    currencyCheck('payment_currency', t.currency),
    check('payment_amount', sql`${t.amountMinor} > 0`),
    check(
      'payment_channel',
      sql`(${t.channel} = 'gateway' and ${t.attemptId} is not null and ${t.bankEntryId} is null and ${t.matchId} is null) or (${t.channel} = 'bank_transfer' and ${t.bankEntryId} is not null and ${t.attemptId} is null)`,
    ),
  ],
);

const adjustmentKinds = ['refund', 'chargeback', 'reversal', 'exemption'] as const;

/** An approved correction linked to the original. It counts only once posted. */
export const adjustment = pgTable(
  'adjustment',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    kind: text('kind', { enum: adjustmentKinds }).notNull(),
    paymentId: uuid('payment_id'),
    invoiceId: uuid('invoice_id'),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    reason: text('reason').notNull(),
    approvalRequestId: approval().notNull(),
    externalReference: text('external_reference').unique(),
    createdAt: createdAt(),
    postedAt: instant('posted_at'),
    postedBy: by('posted_by'),
    // What the request rests on. The file is optional. Rows from before P19 have none.
    evidence: text('evidence'),
    evidenceFileId: file('evidence_file_id'),
    // A refund or chargeback happens at the provider or the bank. Someone records here that it did.
    executedOn: date('executed_on'),
    executedNote: text('executed_note'),
    executedFileId: file('executed_file_id'),
    // Approved, but it will not happen.
    cancelledAt: instant('cancelled_at'),
    cancelledBy: by('cancelled_by'),
    cancelReason: text('cancel_reason'),
  },
  (t) => [
    check(
      'adjustment_cancelled',
      sql`num_nonnulls(${t.cancelledAt}, ${t.cancelledBy}, ${t.cancelReason}) in (0, 3) and num_nonnulls(${t.cancelledAt}, ${t.postedAt}) < 2`,
    ),
    foreignKey({
      name: 'adjustment_payment_fk',
      columns: [t.paymentId, t.currency],
      foreignColumns: [payment.id, payment.currency],
    }).onDelete('restrict'),
    foreignKey({
      name: 'adjustment_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    oneOf('adjustment_kind', t.kind, adjustmentKinds),
    check('adjustment_amount', sql`${t.amountMinor} > 0`),
    check(
      'adjustment_target',
      sql`(${t.kind} = 'exemption' and ${t.invoiceId} is not null and ${t.paymentId} is null) or (${t.kind} <> 'exemption' and ${t.paymentId} is not null and ${t.invoiceId} is null)`,
    ),
    index('adjustment_payment_idx').on(t.paymentId),
    index('adjustment_invoice_idx').on(t.invoiceId),
  ],
);

/** Applies a payment to an invoice. A negative row undoes exactly one earlier row. */
export const allocation = pgTable(
  'allocation',
  {
    id: key(),
    paymentId: uuid('payment_id').notNull(),
    invoiceId: uuid('invoice_id').notNull(),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    reversalOfId: uuid('reversal_of_id')
      .unique()
      .references((): AnyPgColumn => allocation.id, { onDelete: 'restrict' }),
    adjustmentId: uuid('adjustment_id').references(() => adjustment.id, { onDelete: 'restrict' }),
    createdBy: by('created_by'),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: 'allocation_payment_fk',
      columns: [t.paymentId, t.currency],
      foreignColumns: [payment.id, payment.currency],
    }).onDelete('restrict'),
    foreignKey({
      name: 'allocation_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    check(
      'allocation_direction',
      sql`(${t.amountMinor} > 0 and num_nonnulls(${t.reversalOfId}, ${t.adjustmentId}) = 0) or (${t.amountMinor} < 0 and num_nonnulls(${t.reversalOfId}, ${t.adjustmentId}) = 2)`,
    ),
    index('allocation_payment_idx').on(t.paymentId),
    index('allocation_invoice_idx').on(t.invoiceId),
  ],
);

/**
 * One receipt per allocation, shown as a private page that can be printed. `balance_minor` is what the invoice still
 * owed right after this payment, fixed when the receipt was issued. Receipts from before P21 have none.
 */
export const receipt = pgTable(
  'receipt',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    allocationId: uuid('allocation_id')
      .notNull()
      .unique()
      .references(() => allocation.id, { onDelete: 'restrict' }),
    issuedAt: instant('issued_at').notNull().defaultNow(),
    fileId: uuid('file_id').references(() => storedFile.id, { onDelete: 'restrict' }),
    balanceMinor: money('balance_minor'),
    currency: text('currency'),
  },
  (t) => [check('receipt_balance', sql`num_nonnulls(${t.balanceMinor}, ${t.currency}) in (0, 2)`)],
);

/** Money the provider says it paid out, to compare with the bank. */
export const settlement = pgTable(
  'settlement',
  {
    id: key(),
    provider: text('provider').notNull(),
    providerReference: text('provider_reference').notNull(),
    currency: currency(),
    grossMinor: money('gross_minor').notNull(),
    deductionMinor: money('deduction_minor').notNull(),
    netMinor: money('net_minor').notNull(),
    settledOn: date('settled_on').notNull(),
    importedAt: instant('imported_at').notNull().defaultNow(),
    bankEntryId: uuid('bank_entry_id').unique(),
    reconciledAt: instant('reconciled_at'),
    reconciledBy: by('reconciled_by'),
    // The report it came from. Payouts from before P21 have none.
    fileId: file('file_id').unique(),
    fileSha256: text('file_sha256').unique(),
    importedBy: by('imported_by'),
  },
  (t) => [
    check(
      'settlement_file',
      sql`num_nonnulls(${t.fileId}, ${t.fileSha256}, ${t.importedBy}) in (0, 3)`,
    ),
    unique('settlement_reference').on(t.provider, t.providerReference),
    unique('settlement_id_currency').on(t.id, t.currency),
    foreignKey({
      name: 'settlement_bank_entry_fk',
      columns: [t.bankEntryId, t.currency],
      foreignColumns: [bankEntry.id, bankEntry.currency],
    }).onDelete('restrict'),
    currencyCheck('settlement_currency', t.currency),
    check('settlement_net', sql`${t.netMinor} = ${t.grossMinor} - ${t.deductionMinor}`),
    check(
      'settlement_reconciled',
      sql`num_nonnulls(${t.bankEntryId}, ${t.reconciledAt}, ${t.reconciledBy}) in (0, 3)`,
    ),
  ],
);

export const payoutLineKinds = ['payment', 'refund', 'dispute', 'other'] as const;

/**
 * One line of a payout report. Money that the provider took back is negative. `payment_id` stays empty for a line the
 * portal cannot recognise, which Finance investigates.
 */
export const settlementLine = pgTable(
  'settlement_line',
  {
    id: key(),
    settlementId: uuid('settlement_id').notNull(),
    providerReference: text('provider_reference').notNull(),
    paymentId: uuid('payment_id').unique(),
    currency: currency(),
    grossMinor: money('gross_minor').notNull(),
    deductionMinor: money('deduction_minor').notNull(),
    netMinor: money('net_minor').notNull(),
    kind: text('kind', { enum: payoutLineKinds }).notNull().default('payment'),
    /** The row in the file, and the day that the report gives. */
    lineNumber: integer('line_number'),
    paidOn: date('paid_on'),
  },
  (t) => [
    unique('settlement_line_once').on(t.settlementId, t.kind, t.providerReference),
    oneOf('settlement_line_kind', t.kind, payoutLineKinds),
    check(
      'settlement_line_direction',
      sql`(${t.kind} = 'payment' and ${t.grossMinor} > 0) or (${t.kind} in ('refund', 'dispute') and ${t.grossMinor} < 0) or ${t.kind} = 'other'`,
    ),
    check('settlement_line_payment', sql`${t.paymentId} is null or ${t.kind} = 'payment'`),
    index('settlement_line_provider_idx').on(t.providerReference),
    foreignKey({
      name: 'settlement_line_settlement_fk',
      columns: [t.settlementId, t.currency],
      foreignColumns: [settlement.id, settlement.currency],
    }).onDelete('restrict'),
    foreignKey({
      name: 'settlement_line_payment_fk',
      columns: [t.paymentId, t.currency],
      foreignColumns: [payment.id, payment.currency],
    }).onDelete('restrict'),
    check('settlement_line_net', sql`${t.netMinor} = ${t.grossMinor} - ${t.deductionMinor}`),
  ],
);

export const billingStatuses = ['due', 'part_paid', 'paid', 'overpaid', 'exempt'] as const;

/** Billing status of each issued invoice. Always calculated. Created in migration 0003. */
export const invoiceBalance = pgView('invoice_balance', {
  invoiceId: uuid('invoice_id').notNull(),
  memberId: uuid('member_id').notNull(),
  currency: text('currency').notNull(),
  totalMinor: bigint('total_minor', { mode: 'bigint' }).notNull(),
  allocatedMinor: bigint('allocated_minor', { mode: 'bigint' }).notNull(),
  exemptedMinor: bigint('exempted_minor', { mode: 'bigint' }).notNull(),
  balanceMinor: bigint('balance_minor', { mode: 'bigint' }).notNull(),
  billingStatus: text('billing_status', { enum: billingStatuses }).notNull(),
}).existing();

/**
 * Proof that a pending member became active: the paid dues invoice, the approved application and the term.
 * Written once, by the system, in the same transaction as the status change. The database checks it again.
 */
export const membershipActivation = pgTable(
  'membership_activation',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .unique()
      .references(() => member.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id').notNull().unique(),
    applicationId: uuid('application_id')
      .notNull()
      .unique()
      .references(() => application.id, { onDelete: 'restrict' }),
    termId: uuid('term_id')
      .notNull()
      .unique()
      .references(() => membershipTerm.id, { onDelete: 'restrict' }),
    // The evidence in force at that moment. Empty when the approved application is the evidence.
    globalStatusCheckId: uuid('global_status_check_id').references(() => globalStatusCheck.id, {
      onDelete: 'restrict',
    }),
    settledMinor: money('settled_minor').notNull(),
    currency: currency(),
    activatedAt: instant('activated_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'membership_activation_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    check('membership_activation_settled', sql`${t.settledMinor} > 0`),
  ],
);

/**
 * When members renew for one membership year: the first day, the last day of grace and the reminder days, all
 * approved (D03, D24). It names one approved fee version. A change is a new version.
 */
export const renewalCycle = pgTable(
  'renewal_cycle',
  {
    id: key(),
    renewalYear: integer('renewal_year').notNull(),
    version: integer('version').notNull(),
    feeScheduleId: uuid('fee_schedule_id')
      .notNull()
      .references(() => feeSchedule.id, { onDelete: 'restrict' }),
    opensOn: date('opens_on').notNull(),
    // The last day to pay before an active member without a term lapses.
    graceEndsOn: date('grace_ends_on').notNull(),
    remindOn: date('remind_on').array().notNull(),
    status: text('status', { enum: ['draft', 'approved', 'retired'] })
      .notNull()
      .default('draft'),
    draftedBy: by('drafted_by').notNull(),
    approvalRequestId: approval(),
    approvedAt: instant('approved_at'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('renewal_cycle_version').on(t.renewalYear, t.version),
    uniqueIndex('renewal_cycle_one_approved')
      .on(t.renewalYear)
      .where(sql`${t.status} = 'approved'`),
    oneOf('renewal_cycle_status', t.status, ['draft', 'approved', 'retired']),
    check('renewal_cycle_dates', sql`${t.graceEndsOn} >= ${t.opensOn}`),
    check(
      'renewal_cycle_reminders',
      sql`cardinality(${t.remindOn}) <= 12 and ${t.opensOn} <= all (${t.remindOn}) and ${t.graceEndsOn} >= all (${t.remindOn})`,
    ),
    check('renewal_cycle_approved', sql`(${t.status} = 'draft') = (${t.approvedAt} is null)`),
  ],
);

/** Proof that a renewal was settled, by verified money or an approved exemption, and which term it opened. */
export const membershipRenewal = pgTable(
  'membership_renewal',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id').notNull().unique(),
    termId: uuid('term_id')
      .notNull()
      .unique()
      .references(() => membershipTerm.id, { onDelete: 'restrict' }),
    fromStatus: text('from_status', { enum: ['active', 'lapsed'] }).notNull(),
    settledMinor: money('settled_minor').notNull(),
    exemptedMinor: money('exempted_minor').notNull(),
    currency: currency(),
    renewedAt: instant('renewed_at').notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'membership_renewal_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    oneOf('membership_renewal_from', t.fromStatus, ['active', 'lapsed']),
    check(
      'membership_renewal_settled',
      sql`${t.settledMinor} >= 0 and ${t.exemptedMinor} >= 0 and ${t.settledMinor} + ${t.exemptedMinor} > 0`,
    ),
    index('membership_renewal_member_idx').on(t.memberId),
  ],
);

/** Gives each exemption its number. */
export const exemptionNumber = pgSequence('exemption_number');

export const renewalStates = [
  'renewed',
  'on_hold',
  'not_started',
  'due',
  'part_paid',
  'settled',
  /** The dues of that year are in the January register, so the portal asks for nothing. */
  'interim',
] as const;

/**
 * Where each member stands in each approved cycle, worked out when read. Lists, reminders, lapsing and the
 * database's own checks all use this one definition. Created in migration 0012, replaced in 0019.
 */
export const renewalStatus = pgView('renewal_status', {
  cycleId: uuid('cycle_id').notNull(),
  renewalYear: integer('renewal_year').notNull(),
  opensOn: date('opens_on').notNull(),
  graceEndsOn: date('grace_ends_on').notNull(),
  memberId: uuid('member_id').notNull(),
  chapterStatus: text('chapter_status', {
    enum: ['pending', 'active', 'lapsed', 'suspended', 'closed'],
  }).notNull(),
  globalStatus: text('global_status', {
    enum: ['not_claimed', 'claimed', 'valid', 'expired', 'unclear'],
  }),
  onHold: boolean('on_hold').notNull(),
  inTermToday: boolean('in_term_today').notNull(),
  invoiceId: uuid('invoice_id'),
  reference: text('reference'),
  dueOn: date('due_on'),
  billingStatus: text('billing_status', { enum: billingStatuses }),
  state: text('state', { enum: renewalStates }).notNull(),
}).existing();

/** Gives each refund, chargeback and reversal its number. */
export const correctionNumber = pgSequence('correction_number');

/**
 * What became of each payment, always calculated: the part on invoices, the part that went back, and the credit
 * that is neither. The member is empty when one transfer paid for several people. Created in migration 0015.
 */
export const paymentBalance = pgView('payment_balance', {
  paymentId: uuid('payment_id').notNull(),
  memberId: uuid('member_id'),
  currency: text('currency').notNull(),
  amountMinor: bigint('amount_minor', { mode: 'bigint' }).notNull(),
  allocatedMinor: bigint('allocated_minor', { mode: 'bigint' }).notNull(),
  returnedMinor: bigint('returned_minor', { mode: 'bigint' }).notNull(),
  creditMinor: bigint('credit_minor', { mode: 'bigint' }).notNull(),
}).existing();

/** Permission to pay one invoice in parts (D07). It covers the balance on the day it was asked for. */
export const instalmentPlan = pgTable(
  'instalment_plan',
  {
    id: key(),
    invoiceId: uuid('invoice_id').notNull(),
    totalMinor: money('total_minor').notNull(),
    currency: currency(),
    reason: text('reason').notNull(),
    approvalRequestId: approval().notNull(),
    createdAt: createdAt(),
    approvedAt: instant('approved_at'),
    endedAt: instant('ended_at'),
    endedBy: by('ended_by'),
    endReason: text('end_reason'),
  },
  (t) => [
    foreignKey({
      name: 'instalment_plan_invoice_fk',
      columns: [t.invoiceId, t.currency],
      foreignColumns: [invoice.id, invoice.currency],
    }).onDelete('restrict'),
    check('instalment_plan_total', sql`${t.totalMinor} > 0`),
    check(
      'instalment_plan_ended',
      sql`num_nonnulls(${t.endedAt}, ${t.endedBy}, ${t.endReason}) in (0, 3)`,
    ),
    uniqueIndex('instalment_plan_one_open')
      .on(t.invoiceId)
      .where(sql`${t.approvedAt} is not null and ${t.endedAt} is null`),
  ],
);

/** One part of an arrangement. Whether it is paid follows from the balance of the invoice. */
export const instalment = pgTable(
  'instalment',
  {
    id: key(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => instalmentPlan.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    amountMinor: money('amount_minor').notNull(),
    dueOn: date('due_on').notNull(),
  },
  (t) => [
    unique('instalment_position').on(t.planId, t.position),
    check('instalment_amount', sql`${t.amountMinor} > 0`),
    check('instalment_place', sql`${t.position} between 1 and 12`),
  ],
);

/** What was found out about money or a notice that can never be recorded as a payment. */
export const closureFindings = ['returned', 'not_received', 'not_ours'] as const;

/** Ends the wait of a mismatched attempt or a held notice, after two people agreed. It never records money. */
export const exceptionClosure = pgTable(
  'exception_closure',
  {
    id: key(),
    attemptId: uuid('attempt_id').references(() => paymentAttempt.id, { onDelete: 'restrict' }),
    noticeId: uuid('notice_id').references(() => providerEvent.id, { onDelete: 'restrict' }),
    finding: text('finding', { enum: closureFindings }).notNull(),
    evidence: text('evidence').notNull(),
    evidenceFileId: file('evidence_file_id'),
    externalReference: text('external_reference'),
    approvalRequestId: approval().notNull(),
    createdAt: createdAt(),
    closedAt: instant('closed_at'),
  },
  (t) => [
    oneOf('exception_closure_finding', t.finding, closureFindings),
    check('exception_closure_target', sql`num_nonnulls(${t.attemptId}, ${t.noticeId}) = 1`),
    check(
      'exception_closure_returned',
      sql`${t.finding} <> 'returned' or ${t.externalReference} is not null`,
    ),
    uniqueIndex('exception_closure_one_attempt')
      .on(t.attemptId)
      .where(sql`${t.closedAt} is not null`),
    uniqueIndex('exception_closure_one_notice')
      .on(t.noticeId)
      .where(sql`${t.closedAt} is not null`),
  ],
);

/** settled: the dues were paid again. kept and status_change: what a person decided. */
export const reviewOutcomes = ['settled', 'kept', 'status_change'] as const;

/**
 * Money for dues went back after they had made or renewed a membership. Nothing changes by itself: a person looks,
 * and automatic lapsing waits until then (D07, D28).
 */
export const membershipReview = pgTable(
  'membership_review',
  {
    id: key(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => member.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoice.id, { onDelete: 'restrict' }),
    adjustmentId: uuid('adjustment_id')
      .notNull()
      .references(() => adjustment.id, { onDelete: 'restrict' }),
    openedAt: instant('opened_at').notNull().defaultNow(),
    closedAt: instant('closed_at'),
    // Empty when the dues were settled again.
    closedBy: by('closed_by'),
    outcome: text('outcome', { enum: reviewOutcomes }),
    note: text('note'),
  },
  (t) => [
    oneOf('membership_review_outcome', t.outcome, reviewOutcomes),
    check('membership_review_closed', sql`(${t.closedAt} is null) = (${t.outcome} is null)`),
    check(
      'membership_review_person',
      sql`(coalesce(${t.outcome}, 'settled') = 'settled') = (${t.closedBy} is null) and (${t.closedBy} is null) = (${t.note} is null)`,
    ),
    uniqueIndex('membership_review_one_open')
      .on(t.invoiceId)
      .where(sql`${t.closedAt} is null`),
    index('membership_review_member_idx').on(t.memberId),
  ],
);

/** Gives each piece of evidence, and each recorded transfer, its number. */
export const evidenceNumber = pgSequence('evidence_number');
export const transferNumber = pgSequence('transfer_number');

export const evidenceSorts = ['transfer_slip', 'payer_letter', 'bank_advice', 'other'] as const;

/**
 * A document that helps to say whose money a transfer is. Never edited: a better copy replaces it. It never records
 * money, because only the bank's own line shows that money arrived.
 */
export const transferEvidence = pgTable(
  'transfer_evidence',
  {
    id: key(),
    reference: text('reference').notNull().unique(),
    kind: text('kind', { enum: evidenceSorts }).notNull(),
    fileId: file('file_id').notNull().unique(),
    /** What the document says, as Finance read it. */
    payerName: text('payer_name').notNull(),
    amountMinor: money('amount_minor').notNull(),
    currency: currency(),
    paidOn: date('paid_on').notNull(),
    bankReference: text('bank_reference'),
    note: text('note'),
    replacesId: uuid('replaces_id')
      .unique()
      .references((): AnyPgColumn => transferEvidence.id, { onDelete: 'restrict' }),
    addedBy: by('added_by').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf('transfer_evidence_kind', t.kind, evidenceSorts),
    currencyCheck('transfer_evidence_currency', t.currency),
    check('transfer_evidence_amount', sql`${t.amountMinor} > 0`),
  ],
);

/** The exact evidence behind one version of a match. */
export const paymentMatchEvidence = pgTable(
  'payment_match_evidence',
  {
    id: key(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => paymentMatch.id, { onDelete: 'restrict' }),
    evidenceId: uuid('evidence_id')
      .notNull()
      .references(() => transferEvidence.id, { onDelete: 'restrict' }),
  },
  (t) => [
    unique('payment_match_evidence_once').on(t.matchId, t.evidenceId),
    index('payment_match_evidence_idx').on(t.evidenceId),
  ],
);

/** Finance says that a line is a payout of the payment provider, so nobody takes it for a member's transfer. */
export const bankEntryMark = pgTable(
  'bank_entry_mark',
  {
    id: key(),
    bankEntryId: uuid('bank_entry_id')
      .notNull()
      .references(() => bankEntry.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    markedBy: by('marked_by').notNull(),
    createdAt: createdAt(),
    endedAt: instant('ended_at'),
    endedBy: by('ended_by'),
    endReason: text('end_reason'),
  },
  (t) => [
    uniqueIndex('bank_entry_mark_one_open')
      .on(t.bankEntryId)
      .where(sql`${t.endedAt} is null`),
    check(
      'bank_entry_mark_end',
      sql`num_nonnulls(${t.endedAt}, ${t.endedBy}, ${t.endReason}) in (0, 3)`,
    ),
  ],
);

/** Who works on a transfer. The newest row counts, and the older ones are its history. */
export const transferAssignment = pgTable(
  'transfer_assignment',
  {
    id: key(),
    bankEntryId: uuid('bank_entry_id')
      .notNull()
      .references(() => bankEntry.id, { onDelete: 'restrict' }),
    assignedTo: by('assigned_to').notNull(),
    assignedBy: by('assigned_by').notNull(),
    reason: text('reason').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('transfer_assignment_entry_idx').on(t.bankEntryId, t.createdAt)],
);

/** How a line of a payout, a payment, a payout or a bank line can disagree with the rest. */
export const differenceKinds = [
  'payment_unknown',
  'payment_amount',
  'payment_day',
  'return_unknown',
  'return_amount',
  'other_line',
  'payment_missing',
  'payout_missing',
  'bank_unknown',
] as const;

/** What each line of a payout report agrees with. Always worked out. Created in migration 0017. */
export const payoutLineCheck = pgView('payout_line_check', {
  lineId: uuid('line_id').notNull(),
  settlementId: uuid('settlement_id').notNull(),
  paymentId: uuid('payment_id'),
  adjustmentId: uuid('adjustment_id'),
  finding: text('finding', { enum: differenceKinds }),
}).existing();

export const bankStates = ['in_bank', 'paid_out', 'differs', 'not_paid_out'] as const;

/** Whether the money of a payment is known to be in the bank. Separate from the payment itself. Created in 0017. */
export const paymentSettlement = pgView('payment_settlement', {
  paymentId: uuid('payment_id').notNull(),
  state: text('state', { enum: bankStates }).notNull(),
  lineId: uuid('line_id'),
  settlementId: uuid('settlement_id'),
  /** The bank's own line: of the transfer, or of the agreed payout. */
  bankEntryId: uuid('bank_entry_id'),
}).existing();

/**
 * Finance explains a difference with evidence, and a second person agrees. It changes no amount, and it counts only for
 * the kind of difference it was written for.
 */
export const differenceExplanation = pgTable(
  'difference_explanation',
  {
    id: key(),
    kind: text('kind', { enum: differenceKinds }).notNull(),
    lineId: uuid('line_id').references(() => settlementLine.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'restrict' }),
    settlementId: uuid('settlement_id').references(() => settlement.id, { onDelete: 'restrict' }),
    bankEntryId: uuid('bank_entry_id').references(() => bankEntry.id, { onDelete: 'restrict' }),
    evidence: text('evidence').notNull(),
    evidenceFileId: file('evidence_file_id'),
    approvalRequestId: approval().notNull(),
    createdAt: createdAt(),
    agreedAt: instant('agreed_at'),
  },
  (t) => [
    oneOf('difference_explanation_kind', t.kind, differenceKinds),
    check(
      'difference_explanation_target',
      sql`num_nonnulls(${t.lineId}, ${t.paymentId}, ${t.settlementId}, ${t.bankEntryId}) = 1 and case ${t.kind} when 'payment_missing' then ${t.paymentId} is not null when 'payout_missing' then ${t.settlementId} is not null when 'bank_unknown' then ${t.bankEntryId} is not null else ${t.lineId} is not null end`,
    ),
    index('difference_explanation_line_idx').on(t.lineId),
    index('difference_explanation_payment_idx').on(t.paymentId),
  ],
);
