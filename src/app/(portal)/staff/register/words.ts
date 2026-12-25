import type { ImportProblem } from '@/modules/membership';
import { importMessages } from '../membership/imports/messages';

/** The words for a register are the words for its files, except where three files change together. */
const own: Partial<Record<ImportProblem, string>> = {
  out_of_date:
    'Something changed since the check or the request: a sheet, a decision about a row, or a member record. Check the sheets again, then ask again. Nothing was added.',
  own_file: 'You prepared one of the sheets, so another director must decide.',
  own_record: 'Your own renewal is in this register, so somebody else in your role must decide.',
};
export const registerProblem = (code: ImportProblem, reference?: string) =>
  (own[code] ?? importMessages[code]) + (reference ? ` See ${reference}.` : '');
