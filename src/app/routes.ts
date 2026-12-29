import { decide, type Actor, type Permission } from '@/platform/permissions/policy';

type Route = {
  path: string;
  label: string;
  anyOf: readonly [Permission, ...Permission[]];
  /** False keeps the page out of every menu until its feature opens. The page still checks access. */
  inMenu: boolean;
};

const member = ['member_area:view'] as const;

/** Every protected page. A unit test fails if a page is missing here or checks something else. */
export const protectedRoutes = [
  {
    path: '/application',
    label: 'Your application',
    anyOf: ['application_area:view'],
    inMenu: true,
  },
  {
    path: '/application/form',
    label: 'Application form',
    anyOf: ['application_area:view'],
    inMenu: false,
  },
  { path: '/member', label: 'Your membership', anyOf: member, inMenu: true },
  { path: '/member/profile', label: 'Your profile', anyOf: member, inMenu: true },
  { path: '/member/renewal', label: 'Renew your membership', anyOf: member, inMenu: false },
  { path: '/member/billing', label: 'Your invoices', anyOf: member, inMenu: false },
  { path: '/member/directory', label: 'Member directory', anyOf: member, inMenu: false },
  { path: '/member/events', label: 'Learning and events', anyOf: member, inMenu: false },
  { path: '/member/certificates', label: 'Your certificates', anyOf: member, inMenu: false },
  { path: '/member/resources', label: 'Resources for members', anyOf: member, inMenu: false },
  {
    path: '/payment',
    label: 'Your online payment',
    anyOf: ['own_payment:start'],
    inMenu: false,
  },
  {
    path: '/payment/receipts',
    label: 'Your receipts',
    anyOf: ['own_receipt:view', 'receipt_file:view'],
    inMenu: false,
  },
  {
    path: '/payment/history',
    label: 'Your payment history',
    anyOf: ['own_ledger:view'],
    inMenu: false,
  },
  // Development and tests only. The page answers "not found" anywhere else.
  {
    path: '/payment/practice',
    label: 'Practice payment page',
    anyOf: ['own_payment:start'],
    inMenu: false,
  },
  {
    path: '/staff',
    label: 'Staff home',
    anyOf: [
      'membership_workspace:view',
      'finance_workspace:view',
      'education_workspace:view',
      'governance_workspace:view',
      'system_workspace:view',
    ],
    inMenu: true,
  },
  {
    path: '/staff/membership',
    label: 'Membership',
    anyOf: ['membership_workspace:view'],
    inMenu: true,
  },
  {
    path: '/staff/membership/imports',
    label: 'Imports',
    anyOf: ['import:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/membership/members',
    label: 'Members',
    anyOf: ['identity:view'],
    inMenu: false,
  },
  {
    path: '/staff/membership/activation',
    label: 'Account requests',
    anyOf: ['identity:view'],
    inMenu: false,
  },
  {
    path: '/staff/membership/renewals',
    label: 'Renewals',
    anyOf: ['renewal:view'],
    inMenu: false,
  },
  {
    path: '/staff/membership/reviews',
    label: 'Membership reviews',
    anyOf: ['membership_review:view'],
    inMenu: false,
  },
  {
    path: '/staff/membership/privacy',
    label: 'Privacy requests',
    anyOf: ['privacy_request:handle'],
    inMenu: false,
  },
  {
    path: '/staff/status',
    label: 'Membership status requests',
    anyOf: ['chapter_status:approve'],
    inMenu: true,
  },
  { path: '/staff/finance', label: 'Finance', anyOf: ['finance_workspace:view'], inMenu: true },
  { path: '/staff/finance/fees', label: 'Fees', anyOf: ['fee_schedule:draft'], inMenu: false },
  { path: '/staff/finance/invoices', label: 'Invoices', anyOf: ['invoice:view'], inMenu: false },
  {
    path: '/staff/finance/invoices/new',
    label: 'New invoice',
    anyOf: ['invoice:issue'],
    inMenu: false,
  },
  {
    path: '/staff/finance/payments',
    label: 'Online payments',
    anyOf: ['payment_attempt:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/notices',
    label: 'Payment notices',
    anyOf: ['payment_attempt:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/exceptions',
    label: 'Money to check',
    anyOf: ['ledger:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/corrections',
    label: 'Corrections',
    anyOf: ['ledger:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/history',
    label: 'Records from before the portal',
    anyOf: ['history:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/finance/accounts',
    label: 'Member accounts',
    anyOf: ['ledger:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/accounts/payment',
    label: 'Recorded payment',
    anyOf: ['ledger:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/transfers',
    label: 'Bank transfers',
    anyOf: ['transfer:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/evidence',
    label: 'Transfer evidence',
    anyOf: ['transfer:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/payouts',
    label: 'Provider payouts',
    anyOf: ['settlement:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/differences',
    label: 'Differences',
    anyOf: ['settlement:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/reports',
    label: 'Payments and reports',
    anyOf: ['ledger:view'],
    inMenu: false,
  },
  {
    path: '/staff/finance/statements/columns',
    label: 'Columns of a bank file',
    anyOf: ['bank_file:upload'],
    inMenu: false,
  },
  {
    path: '/staff/finance/statements',
    label: 'Bank statements',
    anyOf: ['bank_file:upload'],
    inMenu: false,
  },
  {
    path: '/staff/finance/renewals',
    label: 'Renewal invoices',
    anyOf: ['invoice:issue'],
    inMenu: false,
  },
  {
    path: '/staff/renewals',
    label: 'Renewal approvals',
    anyOf: ['renewal_cycle:approve'],
    inMenu: true,
  },
  {
    path: '/staff/corrections',
    label: 'Finance approvals',
    anyOf: ['correction:approve'],
    inMenu: true,
  },
  {
    path: '/staff/transfers',
    label: 'Transfer approvals',
    anyOf: ['transfer:approve'],
    inMenu: true,
  },
  // Reached from Membership and from Finance. A director's home stays the workspace.
  {
    path: '/staff/register',
    label: 'January register',
    anyOf: ['register:request', 'register:approve'],
    inMenu: false,
  },
  { path: '/staff/fees', label: 'Fee approvals', anyOf: ['fee_schedule:approve'], inMenu: true },
  {
    path: '/staff/education',
    label: 'Education',
    anyOf: ['education_workspace:view'],
    inMenu: true,
  },
  {
    path: '/staff/education/events',
    label: 'Events',
    anyOf: ['event:draft'],
    inMenu: false,
  },
  {
    path: '/staff/education/attendance',
    label: 'Attendance',
    anyOf: ['attendance:manage'],
    inMenu: false,
  },
  {
    path: '/staff/education/results',
    label: 'Attendance results',
    anyOf: ['eligibility:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/education/rules',
    label: 'Attendance rules',
    anyOf: ['eligibility:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/education/designs',
    label: 'Certificate designs',
    anyOf: ['certificate:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/education/certificates',
    label: 'Certificates',
    anyOf: ['certificate:prepare'],
    inMenu: false,
  },
  {
    path: '/staff/education/reports',
    label: 'Education reports',
    anyOf: ['education_report:view'],
    inMenu: false,
  },
  {
    path: '/staff/education/attention',
    label: 'Education: needs attention',
    anyOf: ['education_report:view'],
    inMenu: false,
  },
  {
    path: '/staff/education/zoom',
    label: 'Zoom',
    anyOf: ['zoom:manage'],
    inMenu: false,
  },
  {
    path: '/staff/attendance',
    label: 'Attendance and certificates',
    anyOf: ['eligibility:approve'],
    inMenu: true,
  },
  {
    path: '/staff/events',
    label: 'Event approvals',
    anyOf: ['event:approve'],
    inMenu: true,
  },
  {
    path: '/staff/minutes',
    label: 'Minutes approvals',
    anyOf: ['minutes:stand_in'],
    inMenu: true,
  },
  {
    path: '/staff/governance',
    label: 'Governance',
    anyOf: ['governance_workspace:view'],
    inMenu: true,
  },
  {
    path: '/staff/governance/decisions',
    label: 'Decision register',
    anyOf: ['decision:view'],
    inMenu: false,
  },
  {
    path: '/staff/governance/approvals',
    label: 'Approvals in the portal',
    anyOf: ['decision:view'],
    inMenu: false,
  },
  { path: '/staff/notices', label: 'Member notices', anyOf: ['notice:view'], inMenu: true },
  { path: '/staff/resources', label: 'Member resources', anyOf: ['resource:view'], inMenu: true },
  { path: '/staff/access', label: 'Staff access', anyOf: ['access:view'], inMenu: true },
  { path: '/staff/handovers', label: 'Handovers', anyOf: ['handover:view'], inMenu: true },
  {
    path: '/staff/support',
    label: 'Support access',
    anyOf: ['support_access:request', 'support_access:approve'],
    inMenu: true,
  },
  {
    path: '/staff/audit',
    label: 'Audit history',
    anyOf: ['audit:view', 'audit_technical:view'],
    inMenu: true,
  },
  { path: '/staff/jobs', label: 'Background jobs', anyOf: ['jobs:manage'], inMenu: true },
  // For the super admin. It stands outside the menu of the portal and has the header of the website.
  {
    path: '/admin/dashboard',
    label: 'Administrator Control Dashboard',
    anyOf: ['system_workspace:view'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/pages',
    label: 'Pages',
    anyOf: ['website:edit'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/content',
    label: 'Content',
    anyOf: ['website:edit'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/pictures',
    label: 'Pictures',
    anyOf: ['website:edit'],
    inMenu: false,
  },
  {
    path: '/admin/preview',
    label: 'Preview',
    anyOf: ['website:edit'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/members',
    label: 'Members',
    anyOf: ['member_record:oversee'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/applications',
    label: 'Applications',
    anyOf: ['application:stand_in'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/enquiries',
    label: 'Enquiries',
    anyOf: ['enquiry:handle'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/page-views',
    label: 'Page views',
    anyOf: ['page_view_totals:view'],
    inMenu: false,
  },
  {
    path: '/admin/dashboard/history',
    label: 'Change history',
    anyOf: ['system_workspace:view'],
    inMenu: false,
  },
  { path: '/board', label: 'Board overview', anyOf: ['board_overview:view'], inMenu: true },
  {
    path: '/board/minutes',
    label: 'Minutes and decisions',
    anyOf: ['minutes_shared:view'],
    inMenu: true,
  },
  // Reached from each workspace and from the Board overview.
  { path: '/measures', label: 'Measures', anyOf: ['measure:view'], inMenu: false },
] as const satisfies readonly Route[];

export type ProtectedPath = (typeof protectedRoutes)[number]['path'];

/** Pages and endpoints that anyone may reach, or that make their own check. */
export const openRoutes = [
  '/',
  '/about',
  '/leadership',
  '/membership-directory',
  '/news-and-articles',
  '/news-and-articles/[address]',
  '/international-coaching-week',
  '/gallery',
  '/gallery/[album]',
  '/shop',
  '/shop/cart',
  '/shop/[item]',
  '/faqs',
  '/contact',
  '/search',
  '/search/results',
  '/join',
  '/activate',
  '/activate/confirm',
  '/events',
  '/events/[id]',
  '/events/place',
  '/sign-in',
  '/admin',
  '/support',
  '/terms-and-conditions',
  '/privacy',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/account/security',
  '/account/messages',
  '/account/confirm',
  '/account/claim',
  '/account/privacy',
  '/email-change',
  '/no-access',
  '/go',
  '/style-guide',
  '/style-guide/queue',
  '/style-guide/files',
  '/api/health',
  '/api/session',
  '/api/files',
  '/api/imports',
  '/api/renewals',
  '/api/finance-reports',
  '/api/education-reports',
  '/api/decision-register',
  '/api/member-list',
  '/api/webhooks/payments',
  '/api/join',
  '/api/activate',
  '/api/support',
  '/api/contact',
  '/api/page-view',
  '/api/email-change',
  '/api/events',
  '/api/event-picture/[id]',
  '/api/website-picture',
  '/api/website-picture/[id]',
  '/api/attendance-template',
  '/api/certificate-sample',
  '/api/guest-certificate',
  '/api/photo/[id]',
  '/api/files/[id]',
  '/api/auth/[...all]',
];

function find(path: ProtectedPath): Route {
  return protectedRoutes.find((route) => route.path === path)!;
}

/** The permissions that open a page: `await requirePermission(...accessTo('/member'))`. */
export const accessTo = (path: ProtectedPath) => find(path).anyOf;
export const labelOf = (path: ProtectedPath) => find(path).label;

const reachable = (actor: Actor, route: Route, answer = 'allowed') =>
  route.anyOf.some((permission) => decide(actor, permission) === answer);

export function staffWorkspaces(actor: Actor) {
  return protectedRoutes.filter(
    (route) => route.path.startsWith('/staff/') && route.inMenu && reachable(actor, route),
  );
}

/** Convenience only: hiding a link is not access control. */
export function menuFor(actor: Actor) {
  const routes = protectedRoutes.filter((route) => route.inMenu && reachable(actor, route));
  // A person with one workspace goes straight to it.
  const single = staffWorkspaces(actor).length === 1;
  return routes
    .filter((route) => !(single && route.path === '/staff'))
    .map(({ label, path }) => ({ label, href: path }));
}

/** Where a person lands after signing in. A page they cannot open yet explains why. */
export function homeFor(actor: Actor): ProtectedPath {
  const areas = ['/staff', '/board', '/member', '/application'] as const;
  return (
    areas.find((path) => reachable(actor, find(path))) ??
    areas.find((path) => reachable(actor, find(path), 'mfa_required')) ??
    '/member'
  );
}
