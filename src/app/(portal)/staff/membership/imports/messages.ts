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
    'Choose a different column for each required field. A date needs the order of day and month, and money needs a currency.',
  not_open: 'This step is no longer possible. Reload the page.',
  changed: 'Someone else changed this import. Reload the page to see the latest version.',
  own_file: 'You uploaded this file, so someone else must decide.',
  not_possible: 'That choice is not possible for this row. Reload the page.',
  confirmation_needed: 'Confirm it is you, then try again.',
  needs_migration:
    'Real members can be added only in the authorised migration. Nothing was changed.',
  out_of_date:
    'Member records have changed since this check. Run the check again, then review it. Nothing was changed.',
  totals_needed:
    'Enter how many rows the source has and their total, for at least one currency. Use digits, such as 25,000.50.',
  later_step:
    'The three sheets of the January register are approved together, on the page January register. Nothing was changed.',
  difference_unexplained:
    'The stated totals and what goes in do not agree. Explain the difference first. Nothing was changed.',
  nothing_to_explain: 'There is no difference to explain. Reload the page.',
  own_record:
    'This file has a row about you, so someone else must approve it. Nothing was changed.',
  same_payment_twice:
    'A row repeats a payment or a balance that the same member already has. Leave it out. Nothing was changed.',
  same_member_twice:
    'Two rows are set to change the same member. Leave one of them out. Nothing was changed.',
  sheets_missing:
    'Add and check all three sheets first: Renewals, Payments and Unmatched. Nothing was changed.',
  sheets_stale:
    'The three sheets do not describe the same moment. Give them the same date, and check Renewals first, then Payments, then Unmatched. Nothing was changed.',
  sheets_differ:
    'The register gives another amount received than its payments add up to. Correct the register and add its sheets again. Nothing was changed.',
  renewal_left_out:
    'Counted money belongs to a renewal that would stay out. Settle who the person is, or leave the payment out and explain it. Nothing was changed.',
  already_billed:
    'Somebody in the register already has a portal invoice for that year. Cancel the invoice, or leave the row out. Nothing was changed.',
  already_added: 'The register of that year was already added. It goes in only once.',
  already_asked: 'A request already waits for the directors. Withdraw it before you ask again.',
  already_decided:
    'You have decided, or somebody in your role has. A different director must decide.',
  own_request: 'You asked for this, so two other people must decide.',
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
  bad_phone:
    'The phone number is not valid. It needs its country code, or a Nigerian mobile number',
  bad_amount: 'The amount is not a plain amount, such as 25,000.50',
  bad_currency: 'The currency is not a three-letter code, such as NGN',
  after_file_date: 'The date is later than the date of the file',
  repeated_reference: 'This reference appears more than once in the file',
  // Waiting, because something is missing. Nobody fills it in here.
  no_reference: 'No reference',
  no_amount: 'No amount',
  no_date: 'No date',
  no_currency: 'No currency',
  not_confirmed: 'Nobody from Membership is named as having confirmed it',
  nobody_found: 'Nobody in the portal has this ID, name or email',
  chapter_id_not_known: 'No member has this Chapter ID',
  has_account: 'This member signs in and keeps their own details',
  // Conflicts
  ids_disagree: 'The Chapter ID and the ICF Global ID belong to two different people',
  phone_differs: 'The phone number differs from our record',
  reference_differs: 'We already hold this reference with other details',
  already_recorded: 'The portal has already recorded money with this reference',
  looks_repeated:
    'The same member, day and amount as another payment. Correct the source if both are real',
  balance_differs: 'We already hold a different balance for the same day',
  second_balance: 'A second balance for the same member and currency',
  // The January register
  no_renewals_sheet: 'Add and check the Renewals sheet first, then check this one again',
  no_payments_sheet: 'Add and check the Payments sheet first, then check this one again',
  no_such_renewal: 'The Renewals sheet has no such reference',
  not_on_statement: 'Not yet seen on the bank statement',
  not_checked: 'Nobody from Finance is named as having checked it',
  unmatched_not_said: 'The register does not say whether it came from Unmatched',
  needs_two_approvals: 'It came from Unmatched and needs approval by two different people',
  repeated_bank_reference: 'Another payment has the same bank reference',
  receipt_too_early: 'It has a receipt number before it could be counted',
  receipt_repeated: 'Another payment has the same receipt number',
  counted_differs: 'The register and the portal disagree about whether it counts',
  still_open: 'Still open. Settle it before the cutover',
  refund_requested: 'A refund was asked for. Settle it before the cutover',
  moved_not_found: 'It was moved to a payment number that the Payments sheet does not have',
  moved_differs: 'It was moved to a payment with another amount',
  moved_not_marked: 'The payment it was moved to does not say that it came from Unmatched',
  // Ready
  fills_email: 'Adds the email, which is empty now',
  fills_phone: 'Adds the phone number, which is empty now',
  fills_global_id: 'Adds the ICF Global ID, as something the person said',
  fills_credential: 'Adds the credential, as something the person said',
  earlier_payment: 'A payment from before the portal',
  opening_balance: 'A balance from before the portal',
  agrees: 'Agrees with the rest of the register',
  receipt_kept: 'Its receipt was already issued. The number is kept and no new receipt is made',
  no_receipt_given: 'The file gives no receipt number',
  no_receipt_yet: 'No receipt has been issued yet',
  person_not_settled: 'Who the renewal is for is not settled yet',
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
  details_added: 'Empty details filled in',
  payment_recorded: 'Earlier payments recorded',
  balance_recorded: 'Opening balances recorded',
  renewal_recorded: 'January renewals recorded',
  unmatched_listed: 'Kept on the list without an owner',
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
