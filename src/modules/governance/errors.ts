/** Stable names, so that screens and tests do not depend on wording. */
export type AccessErrorCode =
  | 'not_allowed'
  | 'confirmation_needed'
  | 'own_access'
  | 'invalid_input'
  | 'test_address'
  | 'needs_super_admin'
  | 'already_held'
  | 'already_requested'
  | 'needs_other_officer'
  | 'requester_left'
  | 'not_open'
  | 'no_two_step'
  // Handovers and support access
  | 'closed'
  | 'not_found'
  | 'same_person'
  | 'file_not_ready'
  | 'nobody_left'
  | 'not_vacant'
  | 'too_many';

export class AccessError extends Error {
  constructor(readonly code: AccessErrorCode) {
    super(code);
  }
}

export type RecordProblem =
  | 'not_allowed'
  | 'closed'
  | 'confirmation_needed'
  | 'invalid_input'
  | 'not_found'
  | 'not_open'
  | 'changed'
  | 'waiting'
  | 'file_not_ready'
  | 'file_used'
  | 'own_minutes'
  | 'reason_away'
  | 'not_shared'
  | 'needs_approved_minutes'
  | 'approval_not_found'
  | 'already_linked';

export class RecordError extends Error {
  constructor(readonly code: RecordProblem) {
    super(code);
  }
}
