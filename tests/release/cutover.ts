/**
 * What must be confirmed before each step of the move that cannot be taken back (P38). `npm run readiness` turns this
 * into docs/cutover-readiness.md. It is apart from the go or no-go of a release: a "Go" there allows none of these steps.
 */
import type { Item, SignOff } from './gate';
import { mistakes, table, link, unmet, type Facts } from './readiness';

/** Each needs a written permission of its own. */
export const actions = ['address', 'import', 'invite', 'payments'] as const;
export type Action = (typeof actions)[number];
export type CutoverItem = Item & { before: readonly Action[] };

export const approvals: Record<Action, SignOff & { what: string }> = {
  address: {
    what: 'Add the portal’s address to the domain',
    role: 'The person named for the domain (D17)',
    confirms: 'The exact records to add. No present record changes',
    signed: null,
  },
  import: {
    what: 'Load real records',
    role: 'Board, or the person it names in writing',
    confirms: 'Which files, which day, and who may stop it',
    signed: null,
  },
  invite: {
    what: 'Invite the first members',
    role: 'Membership Director and Finance Director together',
    confirms: 'The totals after the import, and the first group',
    signed: null,
  },
  payments: {
    what: 'Open live online payment',
    role: 'Board, on the advice of the Finance Director',
    confirms: 'The account, the first small payment, and who may close it again',
    signed: null,
  },
};

const all = actions;
export const cutoverItems: CutoverItem[] = [
  {
    id: 'CO-01',
    area: 'Domain and DNS',
    must: 'The portal’s address is chosen, two people of ICF Nigeria can change the domain, and its present records are written down',
    state: 'Not started',
    shown:
      'The records to add, and how to take them away again, are written. The Board’s website address is known',
    missing: 'The address, the host, and who holds the domain',
    who: 'Board, on the advice of the IT reviewer',
    decisions: ['D17'],
    requirements: [],
    evidence: ['docs/runbooks/web-address.md'],
    before: all,
  },
  {
    id: 'CO-02',
    area: 'Branding',
    must: 'The logo, the colours and the screens are approved in writing',
    state: 'Partly met',
    shown:
      'The product lead passed on the Board’s approval of the logo, the colours and the pictures',
    missing: 'The approval of the screens by the person whom the Board names',
    who: 'Board',
    decisions: [],
    requirements: ['UX-03'],
    evidence: ['docs/decisions/0008-brand.md'],
    before: ['invite'],
  },
  {
    id: 'CO-03',
    area: 'Service accounts',
    must: 'Hosting, email, file storage and virus scanning belong to ICF Nigeria, and two of its people can open each account',
    state: 'Not started',
    shown: 'A list of the accounts and who should hold them is ready. None of them exists',
    missing: 'A choice for each service, the accounts, and the names of two holders',
    who: 'Board, on the advice of the IT reviewer',
    decisions: ['D17', 'D18', 'D19'],
    requirements: [],
    evidence: ['docs/runbooks/cutover.md', 'docs/hosting-options.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-04',
    area: 'Payment provider',
    must: 'The live Paystack account pays into ICF Nigeria’s own bank account, and the connection passed its tests in the provider’s test mode',
    state: 'Not started',
    shown: 'Payments, notices and an outage were rehearsed with a practice provider',
    missing:
      'The account and its owner, test access, the connection itself, which is not built, and one real payment of a small amount that is returned',
    who: 'Board and Finance Director',
    decisions: ['D09'],
    requirements: ['FIN-05', 'FIN-06'],
    evidence: ['docs/decisions/0019-online-payment-attempts.md'],
    before: ['payments'],
  },
  {
    id: 'CO-05',
    area: 'Zoom',
    must: 'What the Zoom account may do is known. Release 1A does not need it, so this stops only the events of Release 1B',
    state: 'Not started',
    shown:
      'Attendance works from a file, without Zoom. The connection was tried with a practice Zoom',
    missing: 'The account, its plan, and who may give the portal access',
    who: 'Education Director',
    decisions: ['D13'],
    requirements: [],
    evidence: ['docs/zoom.md'],
    before: [],
  },
  {
    id: 'CO-06',
    area: 'Privacy notice',
    must: 'The privacy lead approved the notice, where data is kept, and for how long',
    state: 'Not met',
    shown: 'A draft and 15 questions are ready. The notice in the portal is a placeholder',
    missing: 'The privacy lead, and their written decisions',
    who: 'Board, then the privacy lead',
    decisions: ['D21'],
    requirements: ['SEC-08'],
    evidence: ['docs/privacy.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-07',
    area: 'Source files',
    must: 'It is agreed which list counts, and a trial on staging with approved, anonymous samples gave the totals of the sources',
    state: 'Not started',
    shown: 'The whole move was rehearsed with invented files only',
    missing: 'The samples, the owners of each file, and the Chapter IDs of people without one',
    who: 'Membership Director and Finance Director',
    decisions: ['D04', 'D06'],
    requirements: ['MIG-01', 'MIG-03'],
    evidence: ['docs/migration.md'],
    before: ['import', 'invite'],
  },
  {
    id: 'CO-08',
    area: 'Verified balances',
    must: 'The Finance Director compared every total with its source, explained each difference, and signed',
    state: 'Not started',
    shown: 'A command prints the totals to compare. No real balance was received',
    missing: 'The day of the opening balances, who confirms them, and the signed totals',
    who: 'Finance Director',
    decisions: [],
    requirements: ['MIG-06'],
    evidence: ['docs/runbooks/cutover.md'],
    // The totals exist only after the import, so they cannot stop it.
    before: ['invite', 'payments'],
  },
  {
    id: 'CO-09',
    area: 'Acceptance tests',
    must: 'The owners performed the tests on staging and signed them',
    state: 'Not started',
    shown: 'The developer performed them with invented data. The papers for the owners are ready',
    missing: 'A staging copy, the owners’ own results, and the independent reviewer',
    who: 'All named owners',
    decisions: ['D16'],
    requirements: 'all',
    evidence: ['docs/uat-register.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-10',
    area: 'The way back to the earlier route',
    must: 'Members can renew without the portal at any hour of the move, by a route that the Board approved',
    state: 'Not met',
    shown: 'The register, its references and the steps to go back are ready',
    missing: 'The approval of the route. Without D01 there is no route to go back to',
    who: 'Board',
    decisions: ['D01'],
    requirements: ['MIG-05'],
    evidence: ['docs/runbooks/interim-renewals.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-11',
    area: 'The day itself',
    must: 'The day, the length of the window, the people for each step, the first group, and who may stop it are agreed',
    state: 'Not started',
    shown: 'The order of the steps and the reasons to stop are written',
    missing: 'All dates, sizes and names. The runbook says "to agree" for each',
    who: 'Both directors and the IT reviewer',
    decisions: ['D16', 'D20', 'D32'],
    requirements: [],
    evidence: ['docs/runbooks/cutover.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-12',
    area: 'Backup on the real server',
    must: 'An encrypted backup of the real server was restored somewhere else within the agreed time, and two people hold the key',
    state: 'Not started',
    shown: 'Done on one computer with invented data',
    missing: 'The server, the agreed limits, and the two people',
    who: 'IT reviewer',
    decisions: ['D17', 'D20'],
    requirements: ['OPS-03'],
    evidence: ['docs/evidence/p36/cutover.md', 'docs/runbooks/backups.md'],
    before: ['import', 'invite', 'payments'],
  },
  {
    id: 'CO-13',
    area: 'The locks in the portal',
    must: 'A change that opens real records or invitations was approved for that purpose, reviewed, and tested on staging',
    state: 'Not started',
    shown:
      'Production refuses real members, payments, registers and invitations, and tests prove it',
    missing: 'That change. It is asked for only after the other items are met',
    who: 'Board, then the product lead',
    decisions: [],
    requirements: [],
    evidence: ['docs/decisions/0040-the-move-to-the-portal.md'],
    before: ['import', 'invite'],
  },
];

/** Why one step may not be taken. An empty list still needs a person to do it, by hand. */
export function openFor(
  action: Action,
  facts: Facts,
  list: readonly CutoverItem[] = cutoverItems,
  signed: Record<Action, SignOff> = approvals,
): string[] {
  const items = list.filter((item) => item.before.includes(action));
  const one = signed[action];
  const permitted =
    one.signed && /^\d{4}-\d\d-\d\d$/.test(one.signed.on) && one.signed.kept.trim() !== '';
  return [
    ...(items.length ? [] : ['No item was listed for this step']),
    ...items
      .filter((item) => item.state !== 'Met' || unmet(item, facts).length)
      .map((item) => `${item.id} ${item.area}: ${item.missing || unmet(item, facts).join(', ')}`),
    ...mistakes([...items], facts),
    ...(permitted ? [] : [`Nobody has signed the permission: ${one.role}`]),
  ];
}

/** The whole of docs/cutover-readiness.md. */
export function writeCutover(facts: Facts): string {
  const count = (state: Item['state']) =>
    cutoverItems.filter((item) => item.state === state).length;
  return `${[
    '# The move to the portal: what is confirmed',
    'Made by `npm run readiness`. Do not edit it by hand: change `tests/release/cutover.ts` and run the command again.',
    '**This is a list of checks, not a permission.** Nothing here deploys, imports, invites, takes money or changes the domain. The go or no-go of each release is apart: [Release 1A](release-1a-readiness.md), [Release 1B](release-1b-readiness.md). The steps are in the [cutover runbook](runbooks/cutover.md).',
    '## Four steps, four permissions',
    'Each needs its own signature. One signature never covers another step.',
    table(
      ['Step', 'Who permits it', 'What they confirm', 'Answer', 'Items still open', 'Signed on'],
      actions.map((action) => {
        const { what, role, confirms, signed } = approvals[action];
        const open = openFor(action, facts);
        const ids = open.flatMap((line) => /^CO-\d\d/.exec(line)?.[0] ?? []);
        return [
          what,
          role,
          confirms,
          `**${open.length ? 'No-go' : 'Go'}**`,
          ids.join(', ') || 'None',
          signed?.on ?? 'Not signed',
        ];
      }),
    ),
    '## What must be confirmed',
    `Met: ${count('Met')}. Partly met: ${count('Partly met')}. Not met: ${count('Not met')}. Not started: ${count('Not started')}.`,
    table(
      [
        'ID',
        'Item',
        'What must be true',
        'State',
        'Shown so far',
        'Still needed',
        'Who acts',
        'Decisions',
        'Stops',
        'Evidence',
      ],
      cutoverItems.map((item) => [
        item.id,
        item.area,
        item.must,
        `**${item.state}**`,
        item.shown,
        item.missing || 'Nothing',
        item.who,
        item.decisions.join(', '),
        item.before.map((action) => approvals[action].what).join('; ') || 'Release 1B only',
        item.evidence.map(link).join(', '),
      ]),
    ),
    '## Ask the portal itself',
    '`npm run check:cutover` reads a database and its settings and says what speaks against a step. It changes nothing. See the [runbook](runbooks/cutover.md).',
  ].join('\n\n')}\n`;
}
