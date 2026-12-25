export type ImportProblem =
  | 'not_allowed'
  | 'closed'
  | 'invalid_input'
  | 'future_date'
  | 'invalid_file'
  | 'file_not_ready'
  | 'unreadable_file'
  | 'same_file'
  | 'columns_needed'
  | 'not_open'
  | 'changed'
  | 'own_file'
  | 'not_possible'
  | 'confirmation_needed'
  | 'needs_migration'
  | 'out_of_date'
  | 'totals_needed'
  | 'later_step'
  | 'difference_unexplained'
  | 'nothing_to_explain'
  | 'own_record'
  | 'same_payment_twice'
  | 'same_member_twice'
  | 'sheets_missing'
  | 'sheets_stale'
  | 'sheets_differ'
  | 'renewal_left_out'
  | 'already_billed'
  | 'already_added'
  | 'already_asked'
  | 'already_decided'
  | 'own_request';
/** A business refusal, named so that pages can explain it. */
export class ImportError extends Error {
  constructor(
    readonly code: ImportProblem,
    /** The other import for `same_file`, or the row or sheet that is in the way. */
    readonly reference?: string,
  ) {
    super(code);
  }
}
