/** Status changes the database accepts. DRAFT from docs/workflows.md: rules D03 and D28 are not decided. */
export const chapterStatuses = ['pending', 'active', 'lapsed', 'suspended', 'closed'] as const;
export const chapterTransitions = {
  // The first entry. An imported member enters with the status Membership approved.
  '': chapterStatuses,
  pending: ['active', 'closed'],
  active: ['lapsed', 'suspended', 'closed'],
  lapsed: ['active', 'closed'],
  suspended: ['active', 'closed'],
} as const;

export const applicationStatuses = [
  'draft',
  'submitted',
  'information_requested',
  'approved',
  'declined',
  'withdrawn',
] as const;
export const applicationTransitions = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['information_requested', 'approved', 'declined', 'withdrawn'],
  information_requested: ['submitted', 'declined', 'withdrawn'],
} as const;
