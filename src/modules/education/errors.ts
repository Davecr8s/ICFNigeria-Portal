export type EventProblem =
  | 'not_allowed'
  | 'closed'
  | 'confirmation_needed'
  | 'invalid_input'
  | 'invalid_time'
  | 'invalid_link'
  | 'not_found'
  | 'not_open'
  | 'changed'
  | 'incomplete'
  | 'in_past'
  | 'credit_words'
  | 'file_not_ready'
  | 'own_request'
  | 'reason_away'
  | 'nothing_new'
  | 'change_open'
  | 'too_few_places'
  | 'full'
  | 'started'
  | 'members_only'
  | 'already_guest'
  | 'too_many'
  | 'link_expired';

/** A refusal with a stable name, so that screens and tests do not depend on wording. */
export class EventError extends Error {
  constructor(
    readonly code: EventProblem,
    /** Which part is missing. Shown to staff, never logged. */
    readonly detail?: string,
  ) {
    super(code);
  }
}
