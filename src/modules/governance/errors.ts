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
  | 'no_two_step';

export class AccessError extends Error {
  constructor(readonly code: AccessErrorCode) {
    super(code);
  }
}
