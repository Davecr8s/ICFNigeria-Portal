export type IdentityProblem =
  | 'not_allowed'
  | 'closed'
  | 'invalid_input'
  | 'invalid_file'
  | 'not_found'
  | 'own_record'
  | 'own_request'
  | 'already_requested'
  | 'not_open'
  | 'held'
  | 'nothing_to_change'
  | 'not_possible'
  | 'needs_payment'
  | 'tier_not_open'
  | 'confirmation_needed'
  | 'email_in_use'
  | 'has_account'
  | 'no_chapter_id'
  | 'invite_open'
  | 'invitations_closed'
  | 'account_has_record'
  | 'changed'
  | 'too_many'
  | 'not_team'
  | 'not_assigned';

/** A business refusal, named so that pages can explain it. */
export class IdentityError extends Error {
  constructor(readonly code: IdentityProblem) {
    super(code);
  }
}
