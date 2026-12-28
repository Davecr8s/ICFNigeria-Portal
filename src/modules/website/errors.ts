/** Stable names, so that screens and tests do not depend on wording. */
export type WebsiteProblem =
  | 'not_allowed'
  | 'invalid_input'
  | 'not_found'
  | 'changed_elsewhere'
  | 'link'
  | 'own_page'
  | 'long'
  | 'number'
  | 'count'
  | 'price'
  | 'picture'
  | 'in_use'
  | 'missing'
  | 'nothing_new';

export class WebsiteError extends Error {
  constructor(
    readonly code: WebsiteProblem,
    /** The fields it is about, by their name in the registry of pages or lists. */
    readonly fields: string[] = [],
  ) {
    super(code);
    this.name = 'WebsiteError';
  }
}
