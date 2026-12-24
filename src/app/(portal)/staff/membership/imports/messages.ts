import type { ImportProblem } from '@/modules/membership';

export const importMessages: Record<ImportProblem, string> = {
  not_allowed: 'Your role does not allow this.',
  closed: 'Imports are closed at the moment. Nothing was changed.',
  invalid_input: 'Check the details. A reason needs at least five characters.',
  future_date: 'The date of the file must be a real date, today or earlier.',
  invalid_file: 'This file cannot be used. Send it again.',
  file_not_ready: 'The file is still being checked. Wait a moment, then try again.',
  unreadable_file:
    'The file cannot be read as a table. Cancel this import and send a corrected file.',
  same_file: 'This exact file is already here',
  columns_needed:
    'Choose a different column for each required field. An end date also needs the order of day and month.',
  not_open: 'This step is no longer possible. Reload the page.',
  changed: 'Someone else changed this import. Reload the page to see the latest version.',
  own_file: 'You uploaded this file, so someone else must decide.',
  not_possible: 'That choice is not possible for this row. Reload the page.',
  confirmation_needed: 'Confirm it is you, then try again.',
  needs_migration:
    'Real members can be added only in the authorised migration. Nothing was changed.',
  out_of_date:
    'Member records have changed since this check. Run the check again, then review it. Nothing was changed.',
  same_member_twice:
    'Two rows are set to change the same member. Leave one of them out. Nothing was changed.',
};

export const fileProblems: Record<string, string> = {
  empty: 'The file has no rows under its headings.',
  broken_quotes: 'A quotation mark is out of place, so the cells cannot be told apart.',
  too_many_rows: 'The file has more than 5,000 rows. Split it into smaller files.',
  too_many_columns: 'The file has more than 60 columns.',
  empty_heading: 'A column has no heading. The first row must name every column.',
  repeated_heading: 'Two columns have the same heading.',
};

/** Plain words for every code in the holding area. */
export const rowWords: Record<string, string> = {
  // Refused rows
  wrong_columns: 'This row has a different number of cells from the headings',
  too_long: 'A cell is too long',
  formula: 'A cell starts like a spreadsheet formula',
  no_name: 'No name',
  shortened_number: 'The spreadsheet shortened a long number, so the real one is lost',
  bad_chapter_id: 'The Chapter ID has characters that are not allowed',
  bad_global_id: 'The ICF Global ID has characters that are not allowed',
  no_global_id: 'No ICF Global ID',
  bad_email: 'The email address is not valid',
  bad_date: 'The date is not real, or does not follow the order you chose',
  repeated_chapter_id: 'This Chapter ID appears more than once in the file',
  repeated_global_id: 'This ICF Global ID appears more than once in the file',
  // Everything else
  no_chapter_id: 'No Chapter ID. New IDs wait for ICF Nigeria to decide the format (D06)',
  not_known: 'Nobody in the portal has this ICF Global ID, name or email',
  may_be_known: 'May be someone the portal already knows',
  same_email_in_file: 'Another row in this file has the same email',
  same_name_in_file: 'Another row in this file has the same name',
  name_differs: 'The name differs from our record',
  email_differs: 'The email differs from our record',
  global_id_differs: 'The ICF Global ID differs from the one we verified',
  global_id_elsewhere: 'We verified this ICF Global ID for another member',
  chapter_id_spelling: 'Almost the same as an existing Chapter ID. Check the spelling',
  same_date_differs: 'We already hold a different status for the same date',
  now_unclear: 'The report is unclear, but our record is not',
  newer_known: 'We already hold a newer finding',
  new_person: 'New to the portal. The record starts as Pending',
  now_valid: 'ICF Global status becomes Valid',
  now_expired: 'ICF Global status becomes Expired',
  now_unclear_first: 'ICF Global status becomes Unclear',
  date_changed: 'The ICF Global end date has changed',
  no_chapter_membership: 'Valid with ICF Global, but no current Chapter membership recorded',
  name_close: 'One name has more parts than the other',
  global_id_new: 'The list has an ICF Global ID that we do not hold. It is not copied',
};

export const resultNames = {
  ready: 'Ready',
  no_change: 'No change',
  duplicate: 'Possible duplicate',
  conflict: 'Conflict',
  held: 'Held',
  rejected: 'Rejected',
  no_chapter_membership: 'Global, no Chapter membership',
} as const;

export const outcomeNames = {
  member_created: 'New member records (Pending)',
  chapter_id_added: 'Chapter ID added to a known person',
  global_id_linked: 'ICF Global ID linked',
  status_recorded: 'ICF Global status recorded',
  no_change: 'No change',
  left_out: 'Left out',
} as const;

export const agreementWords: Record<string, string> = {
  global_id: 'verified ICF Global ID',
  claimed_global_id: 'ICF Global ID the person gave us',
  email: 'email',
  name: 'name',
};
export const confidenceNames = { high: 'High', medium: 'Medium', low: 'Low' } as const;
export const dateOrders = {
  dmy: 'Day first, such as 31/12/2026',
  mdy: 'Month first, such as 12/31/2026',
  ymd: 'Year first, such as 2026-12-31',
} as const;
