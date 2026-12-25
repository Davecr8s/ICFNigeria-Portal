export type FinanceProblem =
  | 'not_allowed'
  | 'closed'
  | 'renewals_closed'
  | 'payments_closed'
  | 'confirmation_needed'
  | 'invalid_input'
  | 'invalid_amount'
  | 'not_found'
  | 'not_open'
  | 'changed'
  | 'code_used'
  | 'incomplete'
  | 'own_request'
  | 'own_record'
  | 'overlaps'
  | 'starts_too_early'
  | 'held'
  | 'mixed_schedules'
  | 'no_lines'
  | 'has_money'
  | 'payment_waiting'
  | 'already_replaced'
  | 'corrections_closed'
  | 'correction_open'
  | 'several_invoices'
  | 'too_much'
  | 'reference_used'
  | 'invalid_file'
  | 'invalid_day'
  | 'invalid_parts'
  | 'transfers_closed'
  | 'unreadable_statement'
  | 'statement_headings'
  | 'statement_row'
  | 'statement_days'
  | 'statement_balance'
  | 'statement_conflict'
  | 'same_statement'
  | 'nothing_new'
  | 'file_not_ready'
  | 'same_evidence'
  | 'evidence_changed'
  | 'evidence_needed'
  | 'invalid_person'
  | 'assigned_elsewhere'
  | 'online_payment'
  | 'lookalike'
  | 'unbalanced'
  | 'invoice_not_open'
  | 'share_too_much'
  | 'part_not_agreed'
  | 'already_decided'
  | 'out_of_date';

/** A refusal with a stable name, so that screens and tests do not depend on wording. */
export class FinanceError extends Error {
  constructor(
    readonly code: FinanceProblem,
    /** Which row, day, document or invoice. Shown to staff, never logged. */
    readonly detail?: string,
  ) {
    super(code);
  }
}
