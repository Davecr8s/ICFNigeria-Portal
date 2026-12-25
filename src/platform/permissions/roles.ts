export const roles = [
  'applicant',
  'member',
  'membership_director',
  'membership_support',
  'finance_director',
  'finance_support',
  'education_director',
  'education_team',
  'president',
  'vice_president',
  'board_member',
  'secretary',
  'it_admin',
] as const;

export type Role = (typeof roles)[number];

export const roleNames: Record<Role, string> = {
  applicant: 'Applicant',
  member: 'Member',
  membership_director: 'Membership Director',
  membership_support: 'Membership support',
  finance_director: 'Finance Director',
  finance_support: 'Finance support',
  education_director: 'Education Director',
  education_team: 'Education team',
  president: 'President',
  vice_president: 'Vice President',
  board_member: 'Board member',
  secretary: 'Secretary',
  it_admin: 'Super admin (IT)',
};
