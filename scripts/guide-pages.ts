/** The pictures of the guides. A unit test holds this list, the files and the guides to one another. */
import type { ProtectedPath } from '../src/app/routes';
import type { Role } from '../src/platform/permissions/roles';

export interface Picture {
  /** Also the name of the file in docs/guides/pictures. */
  name: string;
  guide: string;
  role: Role;
  path: ProtectedPath | `/account/${string}`;
  /** Opens this record of the list first. */
  record?: string;
  /** Shows the page from these words on. */
  from?: string;
  phone?: boolean;
}

const of = (guide: string, role: Role, list: Omit<Picture, 'guide' | 'role'>[]): Picture[] =>
  list.map((one) => ({ ...one, guide, role }));

export const pictures: Picture[] = [
  ...of('member', 'member', [
    { name: 'member-home', path: '/member', phone: true },
    { name: 'member-correction', path: '/member/profile', from: 'Ask to correct your record' },
    { name: 'member-invoices', path: '/member/billing' },
    { name: 'member-events', path: '/member/events' },
    { name: 'member-security', path: '/account/security' },
  ]),
  ...of('membership', 'membership_director', [
    { name: 'membership-home', path: '/staff/membership' },
    { name: 'membership-application', path: '/staff/membership', record: 'SAMPLE-APP-2' },
    { name: 'membership-member', path: '/staff/membership/members', record: 'SAMPLE-0002' },
    { name: 'membership-renewal-dates', path: '/staff/membership/renewals', from: 'Renewal dates' },
  ]),
  ...of('finance', 'finance_director', [
    { name: 'finance-home', path: '/staff/finance' },
    { name: 'finance-invoice', path: '/staff/finance/invoices', record: 'SAMPLE-INV-PART' },
    { name: 'finance-transfers', path: '/staff/finance/transfers' },
    { name: 'finance-money-to-check', path: '/staff/finance/exceptions' },
    { name: 'finance-payout', path: '/staff/finance/payouts', record: 'SAMPLE-SETTLED' },
    { name: 'finance-report', path: '/staff/finance/reports', from: 'Download a report' },
  ]),
  ...of('education', 'education_director', [
    { name: 'education-attention', path: '/staff/education/attention' },
    { name: 'education-event', path: '/staff/education/events', record: 'SAMPLE open event' },
    {
      name: 'education-attendance',
      path: '/staff/education/attendance',
      record: 'SAMPLE finished event',
    },
    { name: 'education-certificates', path: '/staff/education/certificates' },
  ]),
  ...of('secretary', 'secretary', [
    { name: 'secretary-minutes', path: '/staff/governance' },
    { name: 'secretary-decisions', path: '/staff/governance/decisions' },
    { name: 'secretary-access', path: '/staff/access', from: 'Ask for a new role' },
    { name: 'secretary-handover', path: '/staff/handovers', from: 'Ask for a handover' },
  ]),
  ...of('president', 'president', [
    { name: 'president-home', path: '/staff' },
    { name: 'president-transfer', path: '/staff/transfers' },
    { name: 'president-list', path: '/staff/attendance' },
  ]),
  ...of('board', 'board_member', [
    { name: 'board-overview', path: '/board' },
    { name: 'board-minutes', path: '/board/minutes' },
  ]),
  ...of('super-admin', 'it_admin', [
    { name: 'super-admin-jobs', path: '/staff/jobs' },
    { name: 'super-admin-support', path: '/staff/support' },
    { name: 'super-admin-audit', path: '/staff/audit' },
  ]),
];
