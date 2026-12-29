import type { ApplicationProblem } from '@/modules/membership';

export const problemMessages: Record<ApplicationProblem, string> = {
  not_allowed: 'Your account does not allow this.',
  closed: 'Applications are not open at the moment. What you saved is kept.',
  changed:
    'Your application was changed in another tab or on another device. Reload this page to see the latest version.',
  not_open: 'This application can no longer be changed. Reload the page.',
  too_many: 'You have made many changes. Try again in an hour.',
  invalid_file: 'That file could not be added. Choose it again.',
  too_many_files: 'You have reached the limit for documents.',
  incomplete: 'Some required details are missing. Complete the earlier steps first.',
  document_needed: 'Add one document that supports your credential or ICF Global membership.',
  being_checked: 'A document is still being checked. Wait a moment and try again.',
  agreement_needed: 'Tick every statement to send your application.',
  document_sent: 'Membership already has this document, so it cannot be removed.',
  invalid_input: 'Check the form. A reason needs at least five characters.',
  own_application: 'You cannot work on your own application.',
  not_team: 'Choose someone who has a Membership role now.',
  evidence_incomplete:
    'Record a finding for every document first. A claim also needs at least one accepted document.',
  duplicates_unchecked: 'Confirm that you have checked the possible duplicates.',
  already_member:
    'This person already has a member record, so this cannot be approved as a new one.',
  reason_away: 'Say why the Membership Director cannot decide.',
  confirmation_needed: 'Confirm that it is you, then try again.',
};
