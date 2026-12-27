/**
 * What must be true before Release 1A may be offered to members (P25). `npm run readiness` turns this into
 * docs/release-1a-readiness.md. A unit test refuses a "Met" that the other records do not support.
 */
export type State = 'Met' | 'Partly met' | 'Not met' | 'Not started';
export type Item = {
  id: string;
  area: string;
  /** What has to be true. */
  must: string;
  state: State;
  /** What was really seen. */
  shown: string;
  /** What is still needed. Empty only when the state is Met. */
  missing: string;
  /** Who can supply it. */
  who: string;
  /** Decisions of ICF Nigeria that it waits for. */
  decisions: string[];
  /** Requirements that must have passed acceptance. "all" means each one of Release 1A. */
  requirements: 'all' | string[];
  evidence: string[];
};

export const items: Item[] = [
  {
    id: 'GO-1A-01',
    area: 'Requirements',
    must: 'Each requirement of Release 1A has passed its acceptance test',
    state: 'Partly met',
    shown:
      'Most have a base that the developer tested with invented data. No owner has performed a test',
    missing: 'The owners perform the acceptance tests on a staging copy and sign the results',
    who: 'All named owners',
    decisions: ['D16', 'D26'],
    requirements: 'all',
    evidence: ['docs/traceability.csv', 'docs/uat-register.md'],
  },
  {
    id: 'GO-1A-02',
    area: 'Defects',
    must: 'No defect that blocks the release is open',
    state: 'Partly met',
    shown:
      'No blocking defect is open in the developer’s rehearsal. One major one and two minor ones are: a member can stay locked out, a few buttons in phone lists, and one button that breaks a word',
    missing:
      'Some cases wait for ICF Nigeria or for a person, and nobody outside the development has looked for defects. Without a Chapter ID format (D06) no new person can become active',
    who: 'IT reviewer and all owners',
    decisions: ['D06', 'D16'],
    requirements: ['OPS-08'],
    evidence: ['docs/uat-register.md', 'docs/security-review-1a.md'],
  },
  {
    id: 'GO-1A-03',
    area: 'Policies',
    must: 'Fees, membership dates, part payments, refunds, reminders and Chapter IDs are approved in writing',
    state: 'Not met',
    shown:
      'The portal has a place for each rule and keeps every one of these features closed until it is approved',
    missing: 'Written answers. No fee, date or approver may be assumed',
    who: 'Board, Membership Director and Finance Director',
    decisions: ['D02', 'D03', 'D05', 'D06', 'D07', 'D08', 'D24', 'D25', 'D27', 'D28', 'D30', 'D31'],
    requirements: [],
    evidence: ['docs/gate-0.md'],
  },
  {
    id: 'GO-1A-04',
    area: 'Role matrix',
    must: 'Who may see and approve what is ratified, and each role has a named person',
    state: 'Not met',
    shown: 'The draft matrix is built, and each role was tested against every page and action',
    missing: 'Ratification of the matrix, and the names',
    who: 'Board, President and Secretary',
    decisions: ['D15', 'D16'],
    requirements: ['GOV-05', 'SEC-01', 'SEC-02'],
    evidence: ['docs/role-matrix.md', 'tests/unit/policy.test.ts', 'tests/e2e/portal.spec.ts'],
  },
  {
    id: 'GO-1A-05',
    area: 'Payment testing',
    must: 'Payments, failures and repeated notices work in the test mode of the real provider',
    state: 'Not started',
    shown:
      'Only a practice provider was used. The connection to Paystack is not built, because it waits for an account',
    missing: 'The account owner, test access, and samples of the payout report and bank statement',
    who: 'Board and Finance Director',
    decisions: ['D09'],
    requirements: ['FIN-05', 'FIN-06'],
    evidence: [
      'docs/decisions/0019-online-payment-attempts.md',
      'docs/runbooks/payment-notices.md',
    ],
  },
  {
    id: 'GO-1A-06',
    area: 'Data import',
    must: 'A protected dry run with approved, anonymised samples gave the totals that the sources state',
    state: 'Partly met',
    shown:
      'The whole day of the move was rehearsed with invented files: the import, a stop, the way back, the second attempt and the totals',
    missing: 'Approved samples, private storage with a real scanner, and a dry run on staging',
    who: 'Membership Director, Finance Director and privacy lead',
    decisions: ['D04', 'D19', 'D21'],
    requirements: ['MIG-01', 'MIG-02', 'MIG-03', 'MIG-04'],
    evidence: [
      'docs/evidence/p36/migration.md',
      'docs/evidence/p36/cutover.md',
      'docs/cutover-readiness.md',
      'docs/runbooks/cutover.md',
    ],
  },
  {
    id: 'GO-1A-07',
    area: 'Verified balances',
    must: 'The Finance Director has compared each opening balance and total with the source, and signed',
    state: 'Not started',
    shown:
      'No real balance was received. The portal compares totals and refuses an unexplained difference',
    missing:
      'How far back payments go, the day of the opening balances, who confirms them, and the signed totals',
    who: 'Finance Director',
    decisions: ['D16'],
    requirements: ['MIG-03'],
    evidence: ['docs/migration.md'],
  },
  {
    id: 'GO-1A-08',
    area: 'Pilot',
    must: 'A small group chosen by both directors used the portal, and the directors accepted the result',
    state: 'Not started',
    shown: 'The developer rehearsed the journeys. No member or officer took part',
    missing: 'A staging copy, the group, and the approval of both directors',
    who: 'Membership Director and Finance Director',
    decisions: ['D16', 'D17'],
    requirements: [],
    evidence: ['docs/uat.md', 'docs/uat-register.md'],
  },
  {
    id: 'GO-1A-09',
    area: 'Backup and restore',
    must: 'Encrypted backups run by themselves, and one was restored within the agreed time',
    state: 'Partly met',
    shown:
      'On the development computer an encrypted backup was made by command and restored into an empty place, and every record, rule and file was identical. A wrong key and a damaged backup were refused',
    missing:
      'A backup of files from a storage service (D19), a server with its nightly schedule, another place for the backups, two people who hold the key, and the agreed limits for loss and downtime',
    who: 'Board, on the advice of the IT reviewer',
    decisions: ['D17', 'D20'],
    requirements: ['OPS-03'],
    evidence: [
      'docs/evidence/p36/operations.md',
      'docs/evidence/p36/recovery.md',
      'docs/runbooks/backups.md',
    ],
  },
  {
    id: 'GO-1A-10',
    area: 'Monitoring',
    must: 'A fault reaches a named person, and this was tried',
    state: 'Partly met',
    shown:
      'A monitor was tried on the development computer: each fault led to an alert that says what to do first',
    missing:
      'A server that runs it every five minutes, a real email service, and a named person who receives the alerts',
    who: 'Board, on the advice of the IT reviewer',
    decisions: ['D17', 'D20'],
    requirements: ['OPS-04'],
    evidence: ['docs/operations.md'],
  },
  {
    id: 'GO-1A-11',
    area: 'Security',
    must: 'A qualified person who did not build the portal has reviewed it, and no serious finding is open',
    state: 'Partly met',
    shown:
      'The developer reviewed the portal twice, at P25 and P34, and found thirteen faults. All are corrected and covered by tests',
    missing:
      'An independent review, encrypted connections and storage on the real server, and a real virus scanner',
    who: 'IT reviewer',
    decisions: ['D16', 'D17', 'D19'],
    requirements: ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-04', 'SEC-05', 'SEC-06', 'SEC-07'],
    evidence: [
      'docs/security-review-1a.md',
      'docs/security-review-p34.md',
      'tests/e2e/safety.spec.ts',
    ],
  },
  {
    id: 'GO-1A-12',
    area: 'Rollback',
    must: 'Going back to the previous build and to the last backup was practised on staging',
    state: 'Partly met',
    shown: 'Both were practised on the development computer, and an import was undone',
    missing: 'The same on staging, and the people who decide when to go back',
    who: 'IT reviewer, Membership Director and Finance Director',
    decisions: ['D16', 'D17'],
    requirements: ['MIG-04', 'OPS-06'],
    evidence: [
      'docs/evidence/p36/recovery.md',
      'docs/evidence/p36/migration.md',
      'docs/runbooks/cutover.md',
    ],
  },
  {
    id: 'GO-1A-13',
    area: 'Staging and hosting',
    must: 'A staging copy runs the build that is proposed for release, and all checks ran there',
    state: 'Not started',
    shown:
      'No server, address or hosting account exists. The settings, the steps and a comparison of hosts are written. The automatic checks have run on one computer only',
    missing: 'A decision on hosting and the portal address, in accounts that belong to ICF Nigeria',
    who: 'Board, on the advice of the IT reviewer',
    decisions: ['D17'],
    requirements: ['OPS-01', 'OPS-02', 'OPS-07'],
    evidence: ['docs/environments.md', 'docs/hosting-options.md', 'docs/decisions/0005-hosting.md'],
  },
  {
    id: 'GO-1A-14',
    area: 'Email, storage and scanning',
    must: 'Each service is chosen, belongs to ICF Nigeria and was tested on staging',
    state: 'Not started',
    shown: 'The portal refuses to use its local stand-ins on a server',
    missing: 'A choice for each service, and the sending address',
    who: 'Board, on the advice of the IT reviewer and privacy lead',
    decisions: ['D18', 'D19'],
    requirements: ['OPS-05', 'SEC-07'],
    evidence: ['docs/environments.md', 'docs/decisions/0006-provider-adapters.md'],
  },
  {
    id: 'GO-1A-15',
    area: 'Privacy',
    must: 'A privacy lead approved the notice, the purposes, how long records are kept, and each supplier',
    state: 'Not met',
    shown:
      'A draft with the personal data, the steps for requests and deletion, a checklist for suppliers and 15 questions is ready. The notice in the portal is a placeholder',
    missing: 'The privacy lead, and their written decisions',
    who: 'Board, then the privacy lead',
    decisions: ['D21'],
    requirements: ['SEC-08', 'SEC-09'],
    evidence: ['docs/privacy.md'],
  },
  {
    id: 'GO-1A-16',
    area: 'Support and incidents',
    must: 'Members know whom to ask, and a named person deals with an incident at any agreed hour',
    state: 'Not met',
    shown:
      'An incident runbook, a support runbook and a guide for each role are drafted. Every contact in them says "Not confirmed", so they are not published',
    missing: 'Names, hours, and a support address',
    who: 'Board',
    decisions: ['D20'],
    requirements: ['OPS-06', 'OPS-11'],
    evidence: ['docs/runbooks/operations.md', 'docs/runbooks/support.md', 'docs/guides/README.md'],
  },
  {
    id: 'GO-1A-17',
    area: 'Usability',
    must: 'Members and officers can use it on their own phones, by keyboard and with a screen reader',
    state: 'Partly met',
    shown:
      'Automatic checks passed at five sizes, by keyboard, on a simulated slow connection and in two browser engines. A script for a person with a screen reader is ready',
    missing: 'A test by people, with real phones and a screen reader',
    who: 'IT reviewer and the pilot group',
    decisions: ['D16', 'D20'],
    requirements: ['UX-01', 'UX-02', 'UX-03'],
    evidence: ['docs/accessibility-review-p35.md', 'docs/evidence/p25/usability.md'],
  },
  {
    id: 'GO-1A-18',
    area: 'January 2027 renewals',
    must: 'The Board approved how members renew until the portal opens, and the register agrees with the bank',
    state: 'Not met',
    shown:
      'The register, its references and its single import into the portal are ready and were rehearsed',
    missing:
      'The approval of the payment route and the keepers of the register, before 1 January 2027',
    who: 'Board',
    decisions: ['D01', 'D32'],
    requirements: ['MIG-05', 'MIG-06'],
    evidence: ['docs/runbooks/interim-renewals.md', 'docs/decisions/0026-january-register.md'],
  },
];

/**
 * The people whose agreement is needed. Names and signatures are kept outside the project: note only the day, and
 * where the signed paper is.
 */
export type SignOff = {
  role: string;
  confirms: string;
  signed: { on: string; kept: string } | null;
};
export const signOffs: SignOff[] = [
  {
    role: 'Membership Director',
    confirms: 'Joining, records, renewals, the import of members, and the pilot',
    signed: null,
  },
  {
    role: 'Finance Director',
    confirms: 'Fees, payments, receipts, balances, reconciliation, and the January register',
    signed: null,
  },
  {
    role: 'President',
    confirms: 'Who may see and approve what, and access of staff and Board',
    signed: null,
  },
  {
    role: 'Secretary',
    confirms: 'Access of staff and Board, and how it is taken away',
    signed: null,
  },
  {
    role: 'Technical reviewer, independent of the developer',
    confirms: 'Security, backups, monitoring, rollback and hosting',
    signed: null,
  },
  {
    role: 'Board, or the person it names in writing',
    confirms: 'The policies, the remaining risks, and the decision to release',
    signed: null,
  },
];
