import type { IdentityProblem, RequestKind } from '@/modules/identity';
import type { BillingStatus } from '@/modules/finance';

export const kindNames: Record<RequestKind, string> = {
  global_id: 'Set the ICF Global ID',
  global_id_end: 'Remove the ICF Global ID',
  credential: 'Change the credential',
  merge: 'Join a duplicate record',
  link_account: 'Offer the record to an account',
  recover_email: 'Move the account to a new email',
  chapter_status: 'Change the Chapter status',
  full_name: 'Correct the name',
};

export const billingNames: Record<BillingStatus, string> = {
  due: 'Payment due',
  part_paid: 'Part paid',
  paid: 'Paid',
  overpaid: 'Overpaid',
  exempt: 'Exempt',
};

export const basisNames: Record<string, string> = {
  document: 'A document shows it',
  global_id: 'The same ICF Global ID, verified on one of them',
  contact: 'The person confirmed it when we contacted them',
  name_or_email: 'Only the name or email is the same',
};

/** Why a request cannot be approved now, and what to do about it. */
export const holdWords: Record<string, string> = {
  already_joined: 'One of these records was already joined to another.',
  both_chapter_ids: 'Both records have a Chapter ID. A Chapter ID is permanent, so neither can go.',
  keep_the_other: 'The other record has the Chapter ID. Open that one and join this record to it.',
  both_were_members: 'Both records have a membership history.',
  different_global_ids:
    'The records have different verified ICF Global IDs. They may be two people.',
  both_accounts: 'Both records have a sign-in account.',
  name_or_email_only: 'The same name or email does not prove that this is one person.',
  document_missing: 'The reason names a document, but none was added.',
  no_shared_global_id: 'The records do not share a verified ICF Global ID.',
  requester_left: 'The person who asked no longer holds the role for it.',
  file_not_ready: 'The document is still being checked.',
  file_refused: 'The document was not accepted.',
  changed_since: 'The record has changed since this was asked.',
  global_id_elsewhere: 'This ICF Global ID is verified for another member.',
  newer_known: 'Newer evidence for this ICF Global ID is already recorded.',
  no_such_account: 'No account uses this email.',
  has_account: 'This record already has an account.',
  no_chapter_id: 'Only a record with a Chapter ID can be offered.',
  account_has_record: 'This account already has a member record.',
  invite_open: 'This account has another record to answer first.',
  own_account: 'This is the account of the person who asked.',
  staff_account: 'This account has a staff or Board role. The officers recover it on Staff access.',
  email_in_use: 'Another account uses the new email.',
};

export const problems: Record<IdentityProblem, string> = {
  not_allowed: 'You cannot do this.',
  closed: 'Status changes are closed until ICF Nigeria approves the rules.',
  invalid_input: 'Check each field. The reason needs at least 5 characters.',
  invalid_file: 'Add a document that has not been used for anything else.',
  not_found: 'No single record has that number.',
  own_record: 'You cannot do this for your own record.',
  own_request: 'Someone other than the person who asked must decide.',
  already_requested: 'A change of this kind is already waiting for a decision.',
  not_open: 'This was already settled. Reload the page.',
  held: 'This is held and was not approved. The reasons are shown above.',
  nothing_to_change: 'That is what the record already shows.',
  not_possible: 'This change is not possible for this record.',
  needs_payment: 'A membership becomes active through a confirmed payment, never by hand.',
  tier_not_open: 'Tiers cannot be changed until ICF Nigeria approves its tiers and fees.',
  confirmation_needed: 'Confirm that it is you, then try again.',
  email_in_use: 'That email already has an account. Use "Offer to an existing account" instead.',
  has_account: 'This record already has an account.',
  no_chapter_id: 'Only a record with a Chapter ID can be offered.',
  invite_open: 'That account has another record to answer first.',
  invitations_closed:
    'Invitations are closed until both directors have signed the totals of the move to the portal.',
  account_has_record: 'That account already has a member record.',
  changed: 'Something changed at the same moment. Reload the page and look again.',
  too_many: 'You have sent many requests. Try again in an hour.',
  not_team: 'Choose someone in Membership who is not the person who asked.',
  not_assigned: 'Give the request to someone first.',
};
