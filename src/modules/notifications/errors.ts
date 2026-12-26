/** Stable names, so that screens and tests do not depend on wording. */
export type NoticeProblem =
  | 'not_allowed'
  | 'closed'
  | 'confirmation_needed'
  | 'invalid_input'
  | 'wrong_day'
  | 'not_found'
  | 'not_open'
  | 'changed'
  | 'own_work'
  | 'other_office'
  | 'nobody'
  | 'grown'
  | 'same_words'
  | 'file_not_ready';

export class NoticeError extends Error {
  constructor(readonly code: NoticeProblem) {
    super(code);
    this.name = 'NoticeError';
  }
}
