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
  | 'already_replaced';

/** A refusal with a stable name, so that screens and tests do not depend on wording. */
export class FinanceError extends Error {
  constructor(readonly code: FinanceProblem) {
    super(code);
  }
}
