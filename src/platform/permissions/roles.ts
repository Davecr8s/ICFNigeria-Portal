export const roles = [
  'applicant',
  'member',
  'membership_director',
  'membership_support',
  'finance_director',
  'education_director',
  'education_team',
  'president',
  'vice_president',
  'board_member',
  'secretary',
  'it_admin',
] as const;

export type Role = (typeof roles)[number];
