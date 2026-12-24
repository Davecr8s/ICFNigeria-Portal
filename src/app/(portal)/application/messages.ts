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
  agreement_needed: 'Tick all three statements to send your application.',
};
