import { countWaitingApprovals, getEducationTotals, listWaitingEvents } from '@/modules/education';
import {
  countWaitingSchedules,
  getFinanceTotals,
  listAccounts,
  listAttempts,
  listCorrections,
  listCycles,
  listDifferences,
  listExceptions,
  listInvoices,
  listNotices,
  listPayments,
  listPayouts,
  listTransfers,
  listWaitingClosures,
  listWaitingCorrections,
  listWaitingExemptions,
  listWaitingExplanations,
  listWaitingMatches,
  listWaitingPlans,
  type Period,
} from '@/modules/finance';
import {
  countHandoversToDecide,
  countMinutesToStandIn,
  countSupportToDecide,
  countWaitingMinutes,
  getGovernanceTotals,
  minutesOpen,
} from '@/modules/governance';
import {
  countReviews,
  getMembershipTotals,
  lastGlobalReport,
  listAccountRequests,
  listMembers,
  listPrivacy,
  listRenewals,
  listStatusRequests,
} from '@/modules/identity';
import {
  countWaitingRegisters,
  getApplicationTotals,
  listApplications,
} from '@/modules/membership';
import { countNoticesToDecide, countResourcesToDecide } from '@/modules/notifications';
import type { Database } from '@/platform/database/client';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';

export type Money = { currency: string; minor: bigint };
/** `part` of `whole`. Shown as a percentage together with both numbers. */
export type Share = { part: number; whole: number };
/** A Board total that is not shown, because it would say something about very few people, or its feature is closed. */
export type Hidden = 'few' | 'closed';
export type Fact = { label: string; value: number | Money[] | Share | Hidden };
/** What a figure says now. `count` is the number of records its link lists. */
export type Reading = {
  count?: number;
  facts?: Fact[];
  /** The day of the oldest one that waits, or of the report behind the figure. */
  since?: { label: string; day: Date | string | null };
};
export class ReportingError extends Error {
  constructor(readonly code: 'not_allowed') {
    super(code);
    this.name = 'ReportingError';
  }
}
export const boardParts = ['Membership', 'Finance', 'Education', 'Governance'] as const;
/** The Board sees a share only when it is about at least this many people. */
export const fewestPeople = 5;
const forBoard = (share: Share): Share | Hidden =>
  share.whole > 0 && share.whole < fewestPeople ? 'few' : share;

export type Area = 'membership' | 'finance' | 'approvals' | 'board';

/**
 * Everything a reader needs to trust one figure. The page shows all of it. A figure for staff reads the same list that
 * its link opens, so the two cannot disagree; the Board's figures have no link.
 */
export interface Figure {
  key: string;
  area: Area;
  /** Something to do comes before how things stand. */
  group: 'todo' | 'standing';
  /** The part of the Board overview that it stands in. */
  part?: (typeof boardParts)[number];
  label: string;
  means: string;
  /** "now" counts what is open at this moment, whatever the chosen period is. */
  period: 'now' | 'chosen';
  source: string;
  owner: string;
  next?: string;
  permission: Permission;
  href?: (period: Period) => string;
  /** The open decision that the rule behind this figure waits for. */
  draft?: string;
  load: (db: Database, actor: Actor, period: Period) => Promise<Reading>;
}

type Shared = 'area' | 'group' | 'period' | 'href' | 'load';
type Listed = Omit<Figure, Shared> & { group?: Figure['group']; status?: string };
type List = (
  db: Database,
  actor: Actor,
  state: { q: string; status: string; page: number },
) => Promise<{ total: number }>;
/** A figure that is the number of results of one list with one filter. */
const listed = (area: Area, path: string, list: List, figure: Listed): Figure => {
  const { status = '', group = 'todo', ...words } = figure;
  return {
    ...words,
    area,
    group,
    period: 'now',
    href: () => (status ? `${path}?${new URLSearchParams({ status })}` : path),
    load: async (db, actor) => ({
      count: (await list(db, actor, { q: '', status, page: 1 })).total,
    }),
  };
};
/** The number of items on an approver's page. */
const waiting = (
  path: string,
  count: (db: Database, actor: Actor) => Promise<number>,
  figure: Omit<Figure, Shared>,
): Figure => ({
  ...figure,
  area: 'approvals',
  group: 'todo',
  period: 'now',
  href: () => path,
  load: async (db, actor) => ({ count: await count(db, actor) }),
});

const membership = 'Membership Director';
const finance = 'Finance Director';
const education = 'Education Director';
const members = '/staff/membership/members';
const renewals = '/staff/membership/renewals';

/** In the order in which they are shown: the most urgent first. */
const register: readonly Figure[] = [
  {
    key: 'applications',
    area: 'membership',
    group: 'todo',
    label: 'Applications to review',
    means: 'Applications that were sent and that nobody has decided or returned.',
    period: 'now',
    source: 'Applications',
    owner: membership,
    next: 'Start with the oldest.',
    permission: 'application_queue:view',
    href: () => `/staff/membership?${new URLSearchParams({ status: 'Awaiting review' })}`,
    load: async (db, actor) => {
      const { total, rows } = await listApplications(db, actor, {
        q: '',
        status: 'Awaiting review',
        page: 1,
      });
      return {
        count: total,
        since: rows[0] && { label: 'The oldest was sent on', day: rows[0].sentAt },
      };
    },
  },
  {
    key: 'reviews',
    area: 'membership',
    group: 'todo',
    label: 'Open membership reviews',
    means: 'Memberships whose dues went back after they had counted, and that nobody has closed.',
    period: 'now',
    source: 'Membership reviews',
    owner: membership,
    next: 'Decide what the returned money means for the membership.',
    permission: 'membership_review:view',
    href: () => '/staff/membership/reviews',
    draft: 'D07 and D28',
    load: async (db, actor) => ({ count: await countReviews(db, actor) }),
  },
  {
    key: 'register',
    area: 'membership',
    group: 'todo',
    label: 'January register to approve',
    means:
      'A request to add the January register that waits for the Finance Director and the Membership Director, including one you decided.',
    period: 'now',
    source: 'January register',
    owner: 'Finance Director and Membership Director',
    next: 'Compare the totals with the register, then decide.',
    permission: 'register:approve',
    href: () => '/staff/register',
    draft: 'D15 and D32',
    load: async (db, actor) => ({ count: await countWaitingRegisters(db, actor) }),
  },
  listed('membership', '/staff/membership/activation', listAccountRequests, {
    key: 'account_requests',
    label: 'Account requests to check',
    means:
      'People who confirmed their email and say that they are already members. Your own request is left out.',
    source: 'Account requests',
    owner: membership,
    next: 'Compare each one with the member records.',
    permission: 'identity:view',
    status: 'Waiting',
  }),
  listed('membership', '/staff/membership/privacy', listPrivacy, {
    key: 'privacy',
    label: 'Open privacy requests',
    means: 'Open requests about personal data. Your own request is left out.',
    source: 'Privacy requests',
    owner: membership,
    next: 'Answer the oldest first.',
    permission: 'privacy_request:handle',
    status: 'Open',
  }),
  {
    ...listed('membership', members, listMembers, {
      key: 'global_check',
      label: 'ICF Global mismatches',
      means:
        'Pending, active and lapsed members whose ICF Global status is expired, not known or only claimed, or says "not claimed" although a verified ICF Global ID is on record.',
      source: 'The newest ICF Global finding on each member record',
      owner: membership,
      next: 'Check these people against a newer ICF Global report.',
      permission: 'identity:view',
      status: 'ICF Global to check',
      draft: 'D03',
    }),
    load: async (db, actor) => ({
      count: (await listMembers(db, actor, { q: '', status: 'ICF Global to check', page: 1 }))
        .total,
      since: { label: 'Newest ICF Global report', day: await lastGlobalReport(db, actor) },
    }),
  },
  listed('membership', renewals, listRenewals, {
    key: 'renewals_hold',
    label: 'Renewals that need ICF Global evidence',
    means: 'Active and lapsed members whose dues cannot be set because the evidence is not clear.',
    source: 'Renewals of the open membership years',
    owner: membership,
    next: 'Record newer evidence.',
    permission: 'renewal:view',
    status: 'ICF Global evidence to review',
    draft: 'D03',
  }),
  listed('membership', renewals, listRenewals, {
    key: 'renewals_late',
    label: 'Unpaid after the days of grace',
    means: 'Active and lapsed members who have not settled their dues and whose grace is over.',
    source: 'Renewals of the open membership years',
    owner: membership,
    next: 'Contact them, or download the unpaid list.',
    permission: 'renewal:view',
    status: 'Unpaid after grace',
    draft: 'D03 and D24',
  }),
  listed('membership', renewals, listRenewals, {
    key: 'renewals_settled',
    label: 'Settled, not renewed',
    means: 'Members whose dues are settled but whose membership did not renew by itself.',
    source: 'Renewals of the open membership years',
    owner: membership,
    next: 'Open the record to see what holds it back.',
    permission: 'renewal:view',
    status: 'Settled, not renewed',
    draft: 'D03',
  }),
  listed('membership', members, listMembers, {
    key: 'profiles',
    label: 'Profiles not complete',
    means:
      'Active members without a photo, biography, coaching niche, LinkedIn, phone, city, state or country. None of these is required.',
    source: 'Member profiles',
    owner: membership,
    next: 'Ask members to complete their own profile.',
    permission: 'identity:view',
    status: 'Profile not complete',
    draft: 'D05',
  }),
  ...(
    [
      ['Active', 'Members whose membership is active now.'],
      ['Lapsed', 'Members whose membership ended because dues were not paid in time.'],
      ['Pending', 'People on record whose membership has not started.'],
    ] as const
  ).map(([status, means]) =>
    listed('membership', members, listMembers, {
      key: `members_${status.toLowerCase()}`,
      group: 'standing',
      label: `${status} members`,
      means,
      source: 'Chapter status on member records',
      owner: membership,
      permission: 'identity:view',
      status,
      draft: 'D03',
    }),
  ),
  listed('membership', members, listMembers, {
    key: 'global_valid',
    group: 'standing',
    label: 'ICF Global valid',
    means: 'Pending, active and lapsed members whose ICF Global membership is valid today.',
    source: 'The newest ICF Global finding on each member record',
    owner: membership,
    permission: 'identity:view',
    status: 'ICF Global valid',
  }),
  listed('membership', renewals, listRenewals, {
    key: 'renewals_unpaid',
    group: 'standing',
    label: 'Unpaid dues',
    means:
      'Active and lapsed members who have not settled the dues of an open membership year. Someone with two open years counts twice.',
    source: 'Renewals of the open membership years',
    owner: membership,
    permission: 'renewal:view',
    status: 'Unpaid',
    draft: 'D03',
  }),
  listed('membership', renewals, listRenewals, {
    key: 'renewals_done',
    group: 'standing',
    label: 'Renewed',
    means: 'Active and lapsed members who have renewed for an open membership year.',
    source: 'Renewals of the open membership years',
    owner: membership,
    permission: 'renewal:view',
    status: 'Renewed',
    draft: 'D03',
  }),

  {
    key: 'register_finance',
    area: 'finance',
    group: 'todo',
    label: 'January register to approve',
    means:
      'A request to add the January register that waits for the Finance Director and the Membership Director, including one you decided.',
    period: 'now',
    source: 'January register',
    owner: 'Finance Director and Membership Director',
    next: 'Compare the totals with the register, then decide.',
    permission: 'register:approve',
    href: () => '/staff/register',
    draft: 'D15 and D32',
    load: async (db, actor) => ({ count: await countWaitingRegisters(db, actor) }),
  },
  listed('finance', '/staff/finance/payments', listAttempts, {
    key: 'payments_check',
    label: 'Online payments to check',
    means: 'Online payments whose answer from the provider does not fit the invoice.',
    source: 'Online payments',
    owner: finance,
    next: 'Compare the two sides and ask the provider again.',
    permission: 'payment_attempt:view',
    status: 'Needs checking',
  }),
  listed('finance', '/staff/finance/notices', listNotices, {
    key: 'notices',
    label: 'Payment notices to check',
    means: 'Messages from the payment provider that the portal could not use by itself.',
    source: 'Payment notices',
    owner: finance,
    next: 'Read why each one was held.',
    permission: 'payment_attempt:view',
    status: 'Needs checking',
  }),
  listed('finance', '/staff/finance/exceptions', listExceptions, {
    key: 'exceptions',
    label: 'Money to check',
    means: 'Payments and notices that do not agree, extra money, and credit on no invoice.',
    source: 'Money to check',
    owner: finance,
    next: 'Start with the oldest.',
    permission: 'ledger:view',
    draft: 'D07',
  }),
  listed('finance', '/staff/finance/transfers', listTransfers, {
    key: 'transfers',
    label: 'Transfers without an owner',
    means: 'Money on a bank statement that nobody has matched to a member and a purpose.',
    source: 'Lines of the bank statements that were added',
    owner: finance,
    next: 'Add evidence and propose whose money it is.',
    permission: 'transfer:view',
    status: 'To allocate',
    draft: 'D08 and D27',
  }),
  listed('finance', '/staff/finance/corrections', listCorrections, {
    key: 'refunds',
    label: 'Refunds to make',
    means: 'Approved refunds that are not recorded as sent.',
    source: 'Corrections',
    owner: finance,
    next: 'Send the money outside the portal, then record it.',
    permission: 'ledger:view',
    status: 'Refund to make',
    draft: 'D07',
  }),
  listed('finance', '/staff/finance/payouts', listPayouts, {
    key: 'payouts',
    label: 'Payouts not in the bank yet',
    means: 'Payouts of the payment provider that nobody has agreed with a bank line.',
    source: 'Provider payouts',
    owner: finance,
    next: 'Add the bank statement and agree the two.',
    permission: 'settlement:view',
    status: 'Not in the bank yet',
    draft: 'D09',
  }),
  listed('finance', '/staff/finance/differences', listDifferences, {
    key: 'differences',
    label: 'Differences to explain',
    means: 'Payments, payouts and bank lines that do not agree and have no explanation.',
    source: 'Differences',
    owner: finance,
    next: 'Put the record right, or explain it with evidence.',
    permission: 'settlement:view',
    status: 'To explain',
    draft: 'D30',
  }),
  listed('finance', '/staff/finance/invoices', listInvoices, {
    key: 'invoices_late',
    label: 'Invoices past the due date',
    means: 'Issued invoices with a balance whose due date was before today.',
    source: 'Invoices',
    owner: finance,
    next: 'Remind the payer, or look for a transfer that belongs to it.',
    permission: 'invoice:view',
    status: 'Past the due date',
  }),
  listed('finance', '/staff/finance/payments', listAttempts, {
    key: 'payments_failed',
    label: 'Failed payments, still unpaid',
    means:
      'Online payments that failed and whose invoice still has a balance. Someone who tried twice counts twice.',
    source: 'Online payments',
    owner: finance,
    next: 'See whether the payer needs help.',
    permission: 'payment_attempt:view',
    status: 'Failed, still unpaid',
  }),
  listed('finance', '/staff/finance/transfers', listTransfers, {
    key: 'transfers_waiting',
    group: 'standing',
    label: 'Transfers waiting for approval',
    means: 'Proposed transfers that do not have both approvals.',
    source: 'Bank transfers',
    owner: 'Finance Director and President',
    permission: 'transfer:view',
    status: 'Waiting for approval',
    draft: 'D08 and D27',
  }),
  listed('finance', '/staff/finance/corrections', listCorrections, {
    key: 'corrections_waiting',
    group: 'standing',
    label: 'Corrections waiting for approval',
    means: 'Refunds, chargebacks and reversals that nobody has decided.',
    source: 'Corrections',
    owner: 'President',
    permission: 'ledger:view',
    status: 'Waiting for approval',
    draft: 'D07',
  }),
  listed('finance', '/staff/finance/differences', listDifferences, {
    key: 'differences_waiting',
    group: 'standing',
    label: 'Explanations waiting for approval',
    means: 'Differences that Finance explained and nobody has accepted.',
    source: 'Differences',
    owner: 'President',
    permission: 'settlement:view',
    status: 'Waiting for approval',
    draft: 'D30',
  }),
  {
    ...listed('finance', '/staff/finance/invoices', listInvoices, {
      key: 'invoices_open',
      group: 'standing',
      label: 'Invoices to pay',
      means:
        'Issued invoices with a balance, unpaid and part paid, and what is owed on them. Extra money on one invoice does not lower another.',
      source: 'Invoices and the payments applied to them',
      owner: finance,
      permission: 'invoice:view',
      status: 'To pay',
    }),
    load: async (db, actor) => {
      const { total, owed } = await listInvoices(db, actor, { q: '', status: 'To pay', page: 1 });
      return { count: total, facts: [{ label: 'Outstanding', value: owed }] };
    },
  },
  {
    ...listed('finance', '/staff/finance/invoices', listInvoices, {
      key: 'invoices_part',
      group: 'standing',
      label: 'Part-paid invoices',
      means: 'Issued invoices with some money applied and some still owed. Also in "to pay".',
      source: 'Invoices and the payments applied to them',
      owner: finance,
      permission: 'invoice:view',
      status: 'Part paid',
    }),
    load: async (db, actor) => {
      const { total, owed } = await listInvoices(db, actor, {
        q: '',
        status: 'Part paid',
        page: 1,
      });
      return { count: total, facts: [{ label: 'Still owed', value: owed }] };
    },
  },
  listed('finance', '/staff/finance/accounts', listAccounts, {
    key: 'credit',
    group: 'standing',
    label: 'Members with credit',
    means: 'Members with verified money that is not on any invoice.',
    source: 'Member accounts',
    owner: finance,
    permission: 'ledger:view',
    status: 'Credit not applied',
    draft: 'D07',
  }),
  {
    key: 'payments_received',
    area: 'finance',
    group: 'standing',
    label: 'Payments received',
    means:
      'Confirmed payments by the day they were paid, with what became of them up to now. A later refund changes an earlier period.',
    period: 'chosen',
    source: 'Payments and reports',
    owner: finance,
    permission: 'ledger:view',
    href: (period) => `/staff/finance/reports?${new URLSearchParams(period)}`,
    load: async (db, actor, period) => {
      const { total, totals } = await listPayments(db, actor, period, {
        q: '',
        status: '',
        page: 1,
      });
      const sum = (key: 'receivedMinor' | 'appliedMinor' | 'returnedMinor' | 'creditMinor') =>
        totals.map((row): Money => ({ currency: row.currency, minor: row[key] }));
      return {
        count: total,
        facts: [
          { label: 'Received', value: sum('receivedMinor') },
          { label: 'On invoices', value: sum('appliedMinor') },
          { label: 'Went back', value: sum('returnedMinor') },
          { label: 'Credit not applied', value: sum('creditMinor') },
        ],
      };
    },
  },

  waiting('/staff/transfers', async (db, actor) => (await listWaitingMatches(db, actor)).length, {
    key: 'approve_transfers',
    label: 'Bank transfers to approve',
    means: 'Proposed transfers that do not have both approvals, including those you decided.',
    source: 'Transfer approvals',
    owner: 'Finance Director and President',
    next: 'Compare the bank line, the evidence and the invoices.',
    permission: 'transfer:approve',
    draft: 'D08 and D27',
  }),
  waiting(
    '/staff/corrections',
    async (db, actor) =>
      (
        await Promise.all([
          listWaitingCorrections(db, actor),
          listWaitingClosures(db, actor),
          listWaitingPlans(db, actor),
          listWaitingExplanations(db, actor),
        ])
      ).reduce((sum, rows) => sum + rows.length, 0),
    {
      key: 'approve_corrections',
      label: 'Corrections, instalments and differences',
      means: 'Everything on the finance approvals page that nobody has decided.',
      source: 'Finance approvals',
      owner: 'President',
      next: 'Read the reason and the evidence, then decide.',
      permission: 'correction:approve',
      draft: 'D07 and D30',
    },
  ),
  waiting('/staff/status', async (db, actor) => (await listStatusRequests(db, actor)).open.length, {
    key: 'approve_status',
    label: 'Status requests to decide',
    means: 'Requests to suspend, reopen or close a membership.',
    source: 'Membership status requests',
    owner: 'President',
    next: 'Read the reason, then decide.',
    permission: 'chapter_status:approve',
    draft: 'D28',
  }),
  waiting(
    '/staff/renewals',
    async (db, actor) =>
      (await listCycles(db, actor)).filter((cycle) => cycle.state === 'waiting').length +
      (await listWaitingExemptions(db, actor)).length,
    {
      key: 'approve_renewals',
      label: 'Renewal dates and exemptions',
      means: 'Renewal dates and requests to excuse a balance that nobody has decided.',
      source: 'Renewal approvals',
      owner: 'President',
      next: 'Check them against what ICF Nigeria decided.',
      permission: 'renewal_cycle:approve',
      draft: 'D03 and D07',
    },
  ),
  waiting('/staff/events', async (db, actor) => (await listWaitingEvents(db, actor)).length, {
    key: 'approve_events',
    label: 'Events to approve',
    means: 'New events, and changes to published ones, that nobody has decided.',
    source: 'Event approvals',
    owner: membership,
    next: 'Read the event as people will see it, then decide.',
    permission: 'event:approve',
    draft: 'D12',
  }),
  waiting('/staff/attendance', countWaitingApprovals, {
    key: 'approve_attendance',
    label: 'Attendance to approve',
    means:
      'Attendance rules, lists of people who qualify, certificate designs and corrections that nobody has decided.',
    source: 'Attendance and certificates',
    owner: membership,
    next: 'Read what was sent, then decide.',
    permission: 'eligibility:approve',
    draft: 'D11',
  }),
  waiting(
    '/staff/governance',
    async (db, actor) => (minutesOpen() ? countWaitingMinutes(db, actor) : 0),
    {
      key: 'approve_minutes',
      label: 'Minutes to approve',
      means: 'Versions of minutes that the Secretary sent and nobody has decided.',
      source: 'Governance',
      owner: 'President',
      next: 'Read the document and its attachments, then decide.',
      permission: 'minutes:approve',
      draft: 'D14',
    },
  ),
  waiting(
    '/staff/minutes',
    async (db, actor) => (minutesOpen() ? countMinutesToStandIn(db, actor) : 0),
    {
      key: 'stand_in_minutes',
      label: 'Minutes waiting for the President',
      means: 'Minutes that nobody has decided and that you did not write or send.',
      source: 'Minutes approvals',
      owner: 'President',
      next: 'If the President is away or had a part in them, read them and decide.',
      permission: 'minutes:stand_in',
      draft: 'D14',
    },
  ),
  ...(['handover:authorise', 'handover:stand_in'] as const).map((permission) =>
    waiting('/staff/handovers', countHandoversToDecide, {
      key: permission === 'handover:authorise' ? 'approve_handovers' : 'stand_in_handovers',
      label: 'Handovers to decide',
      means: 'Requests to hand a role over that wait for you as the second person.',
      source: 'Handovers',
      owner: 'President, Membership Director and Secretary',
      next: 'Check the proof and the cases that will move, then decide.',
      permission,
      draft: 'D15',
    }),
  ),
  waiting('/staff/support', countSupportToDecide, {
    key: 'approve_support',
    label: 'Support access to decide',
    means: 'Requests by IT to read one member record for a short time.',
    source: 'Support access',
    owner: 'President, Membership Director and Secretary',
    next: 'Ask IT what it is for if you do not know, then decide.',
    permission: 'support_access:approve',
    draft: 'D15',
  }),
  waiting('/staff/notices', countNoticesToDecide, {
    key: 'approve_notices',
    label: 'Notices to decide',
    means: 'Notices to members that wait for a decision and that you did not work on.',
    source: 'Member notices',
    owner: membership,
    next: 'Read the words and the number of people, then decide.',
    permission: 'notice:approve',
    draft: 'D24',
  }),
  waiting('/staff/resources', countResourcesToDecide, {
    key: 'approve_resources',
    label: 'Resources to decide',
    means: 'Documents and web pages for members that wait for you.',
    source: 'Member resources',
    owner: membership,
    next: 'Open it as members will, then decide.',
    permission: 'resource:approve',
    draft: 'D23',
  }),
  waiting('/staff/fees', countWaitingSchedules, {
    key: 'approve_fees',
    label: 'Fees to approve',
    means: 'Versions of the fees that were sent for approval.',
    source: 'Fee approvals',
    owner: 'President',
    next: 'Check them against what ICF Nigeria decided.',
    permission: 'fee_schedule:approve',
    draft: 'D02',
  }),

  {
    key: 'board_members',
    area: 'board',
    part: 'Membership',
    group: 'standing',
    label: 'Members now',
    means:
      'Member records by Chapter status. Lapsed means that dues were not paid in time. Pending means that the membership has not started.',
    period: 'now',
    source: 'Chapter status on member records',
    owner: membership,
    permission: 'board_overview:view',
    draft: 'D03',
    load: async (db, actor, period) => {
      const { active, lapsed, pending } = await getMembershipTotals(db, actor, period);
      return {
        facts: [
          { label: 'Active', value: active },
          { label: 'Lapsed', value: lapsed },
          { label: 'Pending', value: pending },
        ],
      };
    },
  },
  {
    key: 'board_growth',
    area: 'board',
    part: 'Membership',
    group: 'standing',
    label: 'Growth',
    means:
      'Changes of Chapter status in the period. Someone who left and came back counts in both. Net change is new plus returned, less left.',
    period: 'chosen',
    source: 'History of Chapter status',
    owner: membership,
    permission: 'board_overview:view',
    draft: 'D03',
    load: async (db, actor, period) => {
      const { joined, returned, left } = await getMembershipTotals(db, actor, period);
      return {
        facts: [
          { label: 'New active members', value: joined },
          { label: 'Came back', value: returned },
          { label: 'Lapsed, suspended or closed', value: left },
          { label: 'Net change', value: joined + returned - left },
        ],
      };
    },
  },
  {
    key: 'board_applications',
    area: 'board',
    part: 'Membership',
    group: 'standing',
    label: 'Membership applications',
    means:
      'Every application that was sent, by its result so far. "Awaiting review" is the backlog.',
    period: 'now',
    source: 'Applications',
    owner: membership,
    permission: 'board_overview:view',
    load: async (db, actor) => ({
      facts: (await getApplicationTotals(db, actor)).map(({ label, count }) => ({
        label,
        value: count,
      })),
    }),
  },
  {
    key: 'board_owed',
    area: 'board',
    part: 'Finance',
    group: 'standing',
    label: 'Dues and balances',
    means: 'Issued invoices with a balance, and what is owed on them. Dues are part of the whole.',
    period: 'now',
    source: 'Invoices and the payments applied to them',
    owner: finance,
    permission: 'board_overview:view',
    load: async (db, actor, period) => {
      const { toPay, dues } = await getFinanceTotals(db, actor, period);
      return {
        facts: [
          { label: 'Invoices to pay', value: toPay.total },
          { label: 'Outstanding', value: toPay.owed },
          { label: 'Of which dues', value: dues.owed },
        ],
      };
    },
  },
  {
    key: 'board_received',
    area: 'board',
    part: 'Finance',
    group: 'standing',
    label: 'Money received',
    means:
      'Confirmed payments by the day they were paid, before provider fees, with what became of them up to now.',
    period: 'chosen',
    source: 'Payments',
    owner: finance,
    permission: 'board_overview:view',
    load: async (db, actor, period) => {
      const { received } = await getFinanceTotals(db, actor, period);
      return {
        facts: [
          {
            label: 'Received',
            value: received.map((row) => ({ currency: row.currency, minor: row.receivedMinor })),
          },
          {
            label: 'On invoices',
            value: received.map((row) => ({ currency: row.currency, minor: row.appliedMinor })),
          },
          {
            label: 'Went back',
            value: received.map((row) => ({ currency: row.currency, minor: row.returnedMinor })),
          },
        ],
      };
    },
  },
  {
    key: 'board_exceptions',
    area: 'board',
    part: 'Finance',
    group: 'standing',
    label: 'Open finance exceptions',
    means:
      'Transfers without an owner, money to check, and differences that nobody has accepted. One payment can be in more than one.',
    period: 'now',
    source: 'Bank transfers, money to check and differences',
    owner: finance,
    permission: 'board_overview:view',
    draft: 'D07, D08 and D30',
    load: async (db, actor, period) => {
      const { transfers, money, differences } = await getFinanceTotals(db, actor, period);
      return {
        facts: [
          { label: 'Transfers without an owner', value: transfers },
          { label: 'Money to check', value: money },
          { label: 'Differences', value: differences },
        ],
      };
    },
  },
  {
    key: 'board_participation',
    area: 'board',
    part: 'Education',
    group: 'standing',
    label: 'Event participation',
    means:
      'Events that start in the period. Someone with a place at two events counts twice. The attendance rate is the people with a place who came, out of everyone who kept their place. It covers only events whose attendance is settled. People who came without a place are not in it. It is hidden when it is about fewer than five people.',
    period: 'chosen',
    source: 'Places and attendance reports',
    owner: education,
    permission: 'board_overview:view',
    load: async (db, actor, period) => {
      const sums = await getEducationTotals(db, actor, period);
      return {
        facts: [
          { label: 'Events that are over', value: sums.over },
          { label: 'Of which attendance not known yet', value: sums.notKnown },
          { label: 'Events still to come', value: sums.upcoming },
          { label: 'Places held', value: sums.held },
          { label: 'Attendance rate', value: forBoard(sums.attendance) },
        ],
      };
    },
  },
  {
    key: 'board_certificates',
    area: 'board',
    part: 'Education',
    group: 'standing',
    label: 'Certificate completion',
    means:
      'For events that start in the period: people with a valid, finished certificate, out of everyone on an approved list. A withdrawn certificate counts as not complete, and a corrected one counts once. Hidden when it is about fewer than five people.',
    period: 'chosen',
    source: 'Approved lists and certificates',
    owner: education,
    permission: 'board_overview:view',
    draft: 'D11',
    load: async (db, actor, period) => {
      const sums = await getEducationTotals(db, actor, period);
      return {
        facts: [
          { label: 'On approved lists', value: sums.completion.whole },
          // With very few people, this and the number on the lists would give the share away.
          {
            label: 'Waiting for a first certificate',
            value: forBoard(sums.completion) === 'few' ? 'few' : sums.waiting,
          },
          { label: 'Completion', value: forBoard(sums.completion) },
        ],
      };
    },
  },
  {
    key: 'board_handovers',
    area: 'board',
    part: 'Governance',
    group: 'standing',
    label: 'Handovers of an office',
    means:
      'Requests to pass a role on that nobody has decided, and approved ones whose day has not come. Which role and who stays with the people who decide.',
    period: 'now',
    source: 'Handovers',
    owner: 'President, Membership Director and Secretary',
    permission: 'board_overview:view',
    draft: 'D15',
    load: async (db, actor) => {
      const { handovers } = await getGovernanceTotals(db, actor);
      return {
        facts: [
          { label: 'Waiting for a decision', value: handovers?.waiting ?? 'closed' },
          { label: 'Approved, waiting for their day', value: handovers?.scheduled ?? 'closed' },
        ],
      };
    },
  },
  {
    key: 'board_decisions',
    area: 'board',
    part: 'Governance',
    group: 'standing',
    label: 'Decisions to carry out',
    means:
      'Recorded decisions whose newest version is open or in progress, and those of them whose last day has passed. Also from meetings that are not open to every Board member, so it can be more than you can read.',
    period: 'now',
    source: 'Decision register',
    owner: 'Secretary',
    permission: 'board_overview:view',
    draft: 'D14',
    load: async (db, actor) => {
      const { decisions } = await getGovernanceTotals(db, actor);
      return {
        facts: [
          { label: 'Not finished', value: decisions?.open ?? 'closed' },
          { label: 'Of which late', value: decisions?.overdue ?? 'closed' },
        ],
      };
    },
  },
];

/** A list may be open to more roles than its figure is, so each figure asks for its own permission first. */
export const figures: readonly Figure[] = register.map((figure) => ({
  ...figure,
  load: async (db, actor, period) => {
    if (decide(actor, figure.permission) !== 'allowed') throw new ReportingError('not_allowed');
    return figure.load(db, actor, period);
  },
}));

/** The figures of an area that this person may read. Each one is checked again when it is read. */
export const figuresFor = (actor: Actor, area: Area) =>
  figures.filter(
    (figure) => figure.area === area && decide(actor, figure.permission) === 'allowed',
  );
