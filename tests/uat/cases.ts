/**
 * The acceptance cases of Release 1A that a developer can rehearse, and the tests that prove each of them.
 *
 * IDs are permanent. A test is named by its file and its exact title, or by the start of its title and a star for a
 * test that runs with several values. `npm run uat` runs them and writes docs/uat-register.md. See docs/uat.md.
 */
import { roles } from '../../src/platform/permissions/roles';

export type Severity = 'Blocking' | 'Major' | 'Minor';
export type Case = {
  id: string;
  area: string;
  title: string;
  /** Who accepts it. Proposed in docs/traceability.csv and not confirmed yet (D16). */
  owner: string;
  requirements: string[];
  steps: string[];
  expected: string;
  /** What the tests looked at. It is shown as observed only when every one of them ran and passed. */
  observed?: string;
  tests: [file: string, title: string][];
  /** Why nobody can perform it yet. It is then shown as Blocked, whatever else ran. */
  blocked?: string;
};
export type Defect = {
  id: string;
  case: string;
  severity: Severity;
  found: string;
  problem: string;
  /** Null while it is open. */
  fix: string | null;
};

const e2e = (name: string) => `tests/e2e/${name}.spec.ts`;
const data = (name: string) => `tests/integration/${name}.test.ts`;

export const cases: Case[] = [
  {
    id: 'UAT-1A-01',
    area: 'Joining',
    title: 'A new application alerts Membership',
    owner: 'Membership Director',
    requirements: ['MEM-01', 'MEM-02'],
    steps: [
      'Confirm an email address, fill in the application on a phone, leave, return and send it',
      'Press Send five times at once',
    ],
    expected: 'One application, one confirmation and one alert. It appears in the Membership queue',
    observed:
      'One application was kept, with one confirmation and one alert, and it was in the queue',
    tests: [
      [
        e2e('application'),
        'a person applies on a phone: starts, leaves, resumes, sends once and follows it',
      ],
      [
        data('applications'),
        'happens once when asked five times at once, with one confirmation and one alert',
      ],
    ],
  },
  {
    id: 'UAT-1A-02',
    area: 'Joining',
    title: 'Membership asks for more information, then decides',
    owner: 'Membership Director',
    requirements: ['MEM-03', 'MEM-04'],
    steps: [
      'Ask the applicant a question, answer it as the applicant, and approve as the Director',
      'Try to approve as Membership support',
    ],
    expected:
      'The question and the answer are kept with person, time and reason. Only the Director can approve',
    observed: 'Every step was kept with its person, time and reason. Support was refused',
    tests: [
      [e2e('review'), 'Membership asks, the applicant replies, and only the Director approves'],
      [data('review'), 'asks, hears back and approves, with person, time and reason at each step'],
      [
        data('review'),
        'allows support to prepare but never to decide, and refuses every other role',
      ],
    ],
  },
  {
    id: 'UAT-1A-03',
    area: 'Joining',
    title: 'An approved member without a Global ID is activated and keeps the Chapter ID',
    owner: 'Membership Director',
    requirements: ['MEM-04', 'MEM-05', 'MEM-06'],
    steps: [
      'Approve a person without an ICF Global ID and issue the dues',
      'Pay part, then the rest',
      'Renew the person in the next year',
    ],
    expected:
      'Active only after the whole of the dues is settled. One Chapter ID, the same in both years',
    observed:
      'The person became active once, after the last payment, and had the same Chapter ID after renewal',
    tests: [
      [data('invoicing'), 'follows reviewed evidence for new and renewing members'],
      [data('invoicing'), 'waits for the whole of the dues, then happens once, with its proof'],
      [
        data('renewals'),
        'keeps the Chapter ID of a member without a Global ID who links one later and changes tier',
      ],
    ],
  },
  {
    id: 'UAT-1A-04',
    area: 'Identity',
    title: 'A verified Global ID changes the tier, not the Chapter ID',
    owner: 'Membership Director',
    requirements: ['MEM-05', 'MEM-06', 'MEM-10', 'MEM-14'],
    steps: [
      'Link a Global ID to a member who had none, with evidence and a second person',
      'Renew for the next year',
      'Correct a Global ID as the member, with a document',
    ],
    expected:
      'The next dues follow the new tier. The Chapter ID, the history and the first invoice stay as they were',
    observed:
      'The invented dues went from 200.00 to 100.00. The Chapter ID, history and first invoice did not change',
    tests: [
      [
        data('renewals'),
        'keeps the Chapter ID of a member without a Global ID who links one later and changes tier',
      ],
      [
        data('identity'),
        'changes a Global ID and keeps the Chapter ID, the history and the invoices',
      ],
      [
        e2e('identity'),
        'a member corrects their Global ID, the Director approves, and the Chapter ID stays',
      ],
    ],
  },
  {
    id: 'UAT-1A-05',
    area: 'Identity',
    title: 'A possible duplicate is held for a person to decide',
    owner: 'Membership Director',
    requirements: ['MEM-08'],
    steps: [
      'Send an application with the details of an existing member',
      'Ask to join two records whose details do not agree',
    ],
    expected: 'Both are held. Neither record changes and nothing is joined automatically',
    observed: 'Both were held with the reason shown. No record changed',
    tests: [
      [data('review'), 'needs the duplicates checked, and refuses a second record for one person'],
      [data('identity'), 'holds and audits every suspicious one, and changes nothing'],
      [
        e2e('identity'),
        'a doubtful duplicate is held, and only the reason to refuse it is offered',
      ],
    ],
  },
  {
    id: 'UAT-1A-06',
    area: 'Renewal',
    title: 'A member renews, from the start of the year to the receipt',
    owner: 'Membership Director',
    requirements: ['MEM-05', 'MEM-11', 'MEM-17', 'FIN-10'],
    steps: [
      'Approve the dates of a renewal year',
      'Confirm the dues as a member, five times at once, and pay',
      'Download the list of unpaid members',
    ],
    expected:
      'One invoice and one new period with the same Chapter ID. The person leaves the unpaid list',
    observed: 'One invoice, one new period, the same Chapter ID, and no longer on the unpaid list',
    tests: [
      [
        e2e('renewals'),
        'a renewal year runs from its dates to a renewed member, and the unpaid list',
      ],
      [data('renewals'), 'runs from the changed tier through a part payment to one new period'],
      [
        data('renewals'),
        'gives one invoice however often dues are confirmed, and none without a person',
      ],
    ],
  },
  {
    id: 'UAT-1A-07',
    area: 'Renewal',
    title: 'A wrong fee or a wrong amount is refused',
    owner: 'Finance Director',
    requirements: ['MEM-10', 'FIN-01', 'FIN-05'],
    steps: [
      'Try to bill with an outdated, future, stopped or unapproved fee',
      'Let the provider report another amount, then another currency',
    ],
    expected:
      'No invoice comes of a wrong fee. Money that does not match is held for Finance and settles nothing',
    observed:
      'Each wrong fee was refused. Each wrong amount was held and the invoice stayed unpaid',
    tests: [
      [data('invoicing'), 'refuse an outdated, future, stopped or unapproved fee'],
      [data('invoicing'), 'is held, never guessed, when the evidence is not plain'],
      [data('payments'), 'holds a payment with *'],
      [data('posting'), 'is a hold when the provider answers *'],
    ],
  },
  {
    id: 'UAT-1A-08',
    area: 'Payments',
    title: 'A failed or pending payment settles nothing',
    owner: 'Finance Director',
    requirements: ['FIN-05', 'FIN-06'],
    steps: [
      'Return from the payment page before the provider has confirmed',
      'Let a payment fail, then try again',
      'Let one run out of time and be paid late',
    ],
    expected:
      'The return page settles nothing. Only the answer of the provider does, and a late payment is still noticed',
    observed: 'Nothing was settled before the provider answered. The late payment was noticed',
    tests: [
      [e2e('payments'), 'a member pays online, and only the provider can confirm it'],
      [
        data('payments'),
        'lets a person try again after a failure, and records a failure that turns out paid',
      ],
      [data('payments'), 'expires only after a last check, and still notices a late payment'],
    ],
  },
  {
    id: 'UAT-1A-09',
    area: 'Payments',
    title: 'A part payment needs an agreed plan and leaves the exact balance',
    owner: 'Finance Director',
    requirements: ['FIN-07'],
    steps: [
      'Try to pay a part without a plan',
      'Agree a plan with a second person and pay its parts in order',
    ],
    expected: 'Refused without a plan. With one, the balance is right to the kobo after each part',
    observed: 'Refused without a plan. Every balance was exact',
    tests: [
      [
        data('corrections'),
        'is refused without an approved arrangement, by the portal and by the database',
      ],
      [
        data('corrections'),
        'takes the approved parts in order and shows the exact balance after each',
      ],
      [e2e('corrections'), 'parts, a refund and money that does not agree go through two people'],
    ],
  },
  {
    id: 'UAT-1A-10',
    area: 'Payments',
    title: 'The same signed notice counts once, and a forged one never',
    owner: 'Finance Director',
    requirements: ['FIN-05', 'FIN-06'],
    steps: [
      'Send the same signed payment notice ten times at once, then again later',
      'Send a forged, a changed and an old one',
    ],
    expected: 'One payment and one receipt. Nothing of a forged notice is kept',
    observed: 'One payment and one receipt after all copies. The forged ones were refused',
    tests: [
      [
        data('posting'),
        'posts a correct payment once for ten copies at the same time, and for later ones',
      ],
      [
        data('posting'),
        'refuses what is forged, changed, old or too long, and keeps nothing of it',
      ],
      [e2e('payments'), 'Finance can only ask the provider again, and a forged notice is refused'],
    ],
  },
  {
    id: 'UAT-1A-11',
    area: 'Transfers',
    title: 'One company transfer pays for several members after two approvals',
    owner: 'Finance Director',
    requirements: ['FIN-04', 'FIN-08', 'FIN-10'],
    steps: [
      'Add a bank statement with one transfer from a company',
      'Propose the members it pays for, with evidence',
      'Approve as the Finance Director, then as the President',
    ],
    expected:
      'Nothing counts after one approval. After two, each member has their own share and receipt',
    observed:
      'Nothing counted after one approval. After two, each member had a share and a receipt',
    tests: [
      [
        e2e('transfers'),
        'one company transfer for two members goes from the statement to two receipts',
      ],
      [data('transfers'), 'record one company payment for several members, once, with *'],
      [data('transfers'), 'needs two people, whatever roles one person holds'],
    ],
  },
  {
    id: 'UAT-1A-12',
    area: 'Transfers',
    title: 'A transfer that nobody recognises counts for nobody',
    owner: 'Finance Director',
    requirements: ['FIN-08', 'FIN-13'],
    steps: ['Add a statement with an unknown transfer', 'Leave it, and look at the balances'],
    expected: 'It stays in the list of money without an owner and changes no balance',
    observed: 'It stayed in the list, and every balance was the same with and without it',
    tests: [
      [data('transfers'), 'leaves an unknown transfer unallocated for as long as nobody knows'],
      [data('transfers'), 'never offers a match by itself, even when the name and the amount fit'],
      [data('reconciliation'), 'agrees with a sample month worked out by hand'],
    ],
  },
  {
    id: 'UAT-1A-13',
    area: 'Reconciliation',
    title: 'A sample month agrees with the figures worked out by hand',
    owner: 'Finance Director',
    requirements: ['FIN-10', 'FIN-11', 'FIN-12'],
    steps: [
      'Enter one invented month: two online payments, a company transfer, a part payment, a refund, provider fees and an unknown transfer',
      'Compare the screen, both downloads, the receipts, the accounts and the bank with the sheet',
    ],
    expected:
      'Received 7,002.00, refunded 500.50, fees 45.02, unknown 700.00, in the bank 7,156.48, still owed 1,001.00',
    observed: 'Every figure was the same, to the kobo, in all five places',
    tests: [
      [data('reconciliation'), 'agrees with a sample month worked out by hand'],
      [
        data('reconciliation'),
        'gives the same sums on the screen, in the file, on the receipts and in the accounts',
      ],
      [
        e2e('reconciliation'),
        'a payment goes from the receipt to the payout, the bank line and the report',
      ],
    ],
  },
  {
    id: 'UAT-1A-14',
    area: 'Security',
    title: 'Each role reaches only its own pages, records and downloads',
    owner: 'IT reviewer',
    requirements: ['SEC-02', 'SEC-05'],
    steps: [
      'Open every protected page as a visitor and as each role',
      'Ask for the record of another person as each role',
      'Try a download without permission, a reason or a recent sign-in check',
    ],
    expected: 'Everything that is not granted is refused on the server',
    observed: 'Every page, record and download that was not granted was refused',
    tests: [
      [e2e('portal'), 'visitors are refused every protected page'],
      ...roles.map((role): [string, string] => [
        e2e('portal'),
        `${role} opens only its own pages, and its menu matches`,
      ]),
      [data('security'), 'are refused for every role and kind, and the owner is allowed by role'],
      [
        data('security'),
        'need the permission, a recent confirmation and a reason, and are recorded',
      ],
    ],
  },
  {
    id: 'UAT-1A-15',
    area: 'Security',
    title: 'Private files open only to the right people',
    owner: 'IT reviewer',
    requirements: ['SEC-07'],
    steps: [
      'Open a private file as its owner, another member, a visitor and each staff role',
      'Add a file with the test virus',
    ],
    expected: 'Only the owner and the staff who need it can open it. The unsafe file is erased',
    observed: 'Everyone else was refused, and the unsafe file was erased',
    tests: [
      [e2e('files'), 'a file is checked, downloaded by its owner only, and announced in Messages'],
      [e2e('files'), 'a file with the test virus is refused, erased and explained'],
      [data('files'), '*: only its owner and the staff who need it'],
    ],
  },
  {
    id: 'UAT-1A-16',
    area: 'Security',
    title: 'Staff need a second step to sign in',
    owner: 'IT reviewer',
    requirements: ['SEC-01'],
    steps: [
      'Sign in as staff without two-step verification',
      'Set it up, then use a code, a used code and a backup code',
    ],
    expected: 'No staff page opens without it. A code or a backup code works once',
    observed: 'Staff pages stayed closed until it was set up. Used codes were refused',
    tests: [
      [e2e('access'), 'staff without two-step verification are held back'],
      [
        e2e('account'),
        'staff set up two-step verification, then sign in with a code or a backup code',
      ],
      [data('security'), 'asks for a code at sign-in, and refuses a wrong or repeated one'],
    ],
  },
  {
    id: 'UAT-1A-17',
    area: 'Security',
    title: 'Access that is taken away stops at once, also in an open browser',
    owner: 'IT reviewer',
    requirements: ['GOV-05', 'SEC-01'],
    steps: [
      'Give an officer access with two approvals and leave their browser open',
      'Remove the access, then click in the open browser',
    ],
    expected: 'The next click is refused and every session of that person has ended',
    observed: 'The next click was refused, and no session was left',
    tests: [
      [e2e('account'), 'two officers give access, one removes it, and the open browser is refused'],
      [data('access'), 'works at once, ends every session, and is reviewed by the other officer'],
    ],
  },
  {
    id: 'UAT-1A-18',
    area: 'Messages',
    title: 'An email that fails is tried again and arrives once',
    owner: 'IT reviewer',
    requirements: ['OPS-05'],
    steps: [
      'Let the email service fail, then recover',
      'Let two workers send the same message',
      'Let a message fail for good',
    ],
    expected:
      'It is tried again and sent once. One that fails for good waits for the super admin, with a reason to retry',
    observed: 'One copy was sent in each case. The failed one waited for the super admin',
    tests: [
      [
        data('messages'),
        'tries again after a failure, with the same key and no copy of the provider’s words',
      ],
      [data('messages'), 'sends once when two workers and repeats try'],
      [data('messages'), 'wait for the super admin, who queues one again with a reason'],
    ],
  },
  {
    id: 'UAT-1A-19',
    area: 'January register',
    title: 'The January register is added once, after both directors approve',
    owner: 'Finance Director',
    requirements: ['MIG-05', 'MIG-06'],
    steps: [
      'Add and check the three sheets as Finance support, and ask for approval',
      'Approve as the Membership Director, then as the Finance Director',
      'Look as a member in the register',
      'Try to add the same register again',
    ],
    expected:
      'Nothing is added after one approval. After two, everything is added together and the member sees their old receipt number. The second time is refused',
    observed:
      'Nothing was added after one approval. After two, all of it was, and the member saw the old receipt number. The second time was refused',
    tests: [
      [
        e2e('history'),
        'the January register is added once, after two directors who added no sheet approve it',
      ],
      [
        data('register'),
        'goes in whole after two directors, and every figure can be worked out by hand',
      ],
      [data('register'), 'is refused a second time, by year and by every reference'],
      [data('register'), 'is undone as a whole when the last step fails'],
    ],
  },
  {
    id: 'UAT-1A-20',
    area: 'January register',
    title: 'Nobody in the January register is billed twice',
    owner: 'Finance Director',
    requirements: ['MEM-11', 'MEM-12', 'MIG-05', 'MIG-06'],
    steps: [
      'Open the renewal year of a register that was added',
      'Look for invoices, reminders and unpaid lines for the people in it',
      'Add the bank statement that holds the January payments',
    ],
    expected: 'No second invoice, reminder or unpaid line. The bank lines cannot be counted again',
    observed: 'None was made, and the bank lines were marked as part of the January register',
    tests: [
      [data('register'), 'sends no invoice, reminder or unpaid line to somebody in the register'],
      [
        data('register'),
        'refuses a register with somebody who already has an invoice for that year',
      ],
      [data('register'), 'does not count a bank line that the register counted'],
      [data('register'), 'never adds counted money without its renewal, nor bills anyone twice'],
    ],
  },
  {
    id: 'UAT-1A-21',
    area: 'Payments',
    title: 'A payment through the test mode of the real provider',
    owner: 'Finance Director',
    requirements: ['FIN-05', 'FIN-06'],
    steps: ['Pay with a test card, by test transfer, and let one fail'],
    expected: 'The same results as with the practice provider',
    tests: [],
    blocked:
      'Test access to the payment provider has not been given (D09). A practice provider was used in every other case',
  },
  {
    id: 'UAT-1A-22',
    area: 'Messages',
    title: 'A real email reaches a real mailbox',
    owner: 'IT reviewer',
    requirements: ['OPS-05'],
    steps: ['Send each kind of message on staging to a test mailbox'],
    expected: 'Each arrives once, is readable, and is not marked as spam',
    tests: [],
    blocked: 'No email service or sending address has been chosen (D18)',
  },
  {
    id: 'UAT-1A-23',
    area: 'Recovery',
    title: 'A backup of staging is restored in time',
    owner: 'IT reviewer',
    requirements: ['OPS-03'],
    steps: ['Restore the newest backup to an empty server and compare it', 'Record the time taken'],
    expected: 'Records and private files are complete, within the agreed time',
    tests: [],
    blocked:
      'There is no staging server and no agreed recovery time (D17, D20). A restore on the development computer is in docs/evidence/p25/recovery.md',
  },
  {
    id: 'UAT-1A-24',
    area: 'January register',
    title: 'The real January register agrees with the bank',
    owner: 'Finance Director',
    requirements: ['MIG-05', 'MIG-06'],
    steps: ['Both directors compare the totals with their signed Summary sheet and the bank'],
    expected: 'The totals agree, or each difference is explained in writing',
    tests: [],
    blocked:
      'The register does not exist yet (D01), and real records may be used only in the authorised migration (P38)',
  },
  {
    id: 'UAT-1A-25',
    area: 'Security',
    title: 'A flood of forged payment notices cannot stop the real ones',
    owner: 'IT reviewer',
    requirements: ['FIN-06', 'SEC-01'],
    steps: [
      'Send 200 signed notices from one address, then 20 forged ones from another',
      'Send a real notice from the address that must wait',
    ],
    expected:
      'Every signed notice of the provider is taken. The other address must wait. The real payment is still recorded once',
    observed:
      'All 200 were taken, the other address had to wait, and the worker recorded the payment once',
    tests: [
      [
        data('posting'),
        'makes an address wait after many forged notices, and never a busy provider',
      ],
      [
        data('posting'),
        'refuses what is forged, changed, old or too long, and keeps nothing of it',
      ],
    ],
  },
  {
    id: 'UAT-1A-26',
    area: 'Security',
    title: 'Hostile requests change nothing and reveal nothing',
    owner: 'IT reviewer',
    requirements: ['SEC-01', 'SEC-02', 'SEC-06'],
    steps: [
      'Send the forms and downloads of the portal from another website',
      'Put hostile text in the address of every page, and in a name',
      'Read everything that is sent to the browser',
    ],
    expected: 'Each is refused or shown as plain text, with no detail of the server and no secret',
    observed: 'Nothing changed, nothing ran, and no secret or server detail was found',
    tests: [
      [e2e('safety'), 'no address that changes something accepts a request from another website'],
      [e2e('safety'), 'a form of the portal, sent from another website, changes nothing'],
      [e2e('safety'), 'the code sent to browsers holds no secret and no server code'],
      [e2e('safety'), 'strange addresses never break a page of *'],
      [e2e('safety'), 'words that look like code stay words'],
      [e2e('safety'), 'damaged requests get a short answer without details of the server'],
      [e2e('safety'), 'private pages are not kept by browsers, and hold no password or session'],
    ],
  },
  {
    id: 'UAT-1A-27',
    area: 'Usability',
    title: 'The portal works on a phone, by keyboard and on a slow connection',
    owner: 'IT reviewer',
    requirements: ['UX-01', 'UX-02'],
    steps: [
      'Open every page of five roles at 320, 390, 640, 768 and 1440 pixels',
      'Go through each page with the Tab key only',
      'Sign in and open the member pages on a simulated slow connection',
    ],
    expected: 'Nothing is cut off, everything can be reached and seen, and each page opens',
    observed:
      'Nothing stuck out, every control was reached with a visible focus, and each page opened. The times are in docs/evidence/p25/usability.md',
    tests: [
      [e2e('usability'), 'every page of * fits five sizes, and has a title of its own'],
      [e2e('usability'), 'the pages of * work by keyboard, with a visible focus'],
      [e2e('usability'), 'a member can use the portal on a slow connection'],
    ],
  },
];

/** Found while the suite was made or run. A row is never removed: the fix is added to it. */
export const defects: Defect[] = [
  {
    id: 'DEF-24-01',
    case: 'UAT-1A-19',
    severity: 'Blocking',
    found: 'While the January step was built, before the first full run',
    problem:
      'A register without any unmatched money could never be approved: an empty Unmatched sheet did not count as agreeing with a stated total of nothing',
    fix: 'A stated total of 0 rows and 0.00 now agrees with an empty sheet. Covered by tests/integration/register.test.ts',
  },
  {
    id: 'DEF-24-02',
    case: 'UAT-1A-20',
    severity: 'Minor',
    found: 'First full run',
    problem:
      'Two test files used the same membership years, so their invented fees overlapped and two tests stopped early. The portal was right to refuse the overlap',
    fix: 'Each file has years of its own now',
  },
  {
    id: 'DEF-24-03',
    case: 'UAT-1A-14',
    severity: 'Minor',
    found: 'First full run',
    problem:
      'The page test took the new January register page for a home page of its own, and expected another start page for two roles. The portal opened the right one',
    fix: 'The test now reads which pages are home pages from the list of pages',
  },
  {
    id: 'DEF-24-04',
    case: 'UAT-1A-14',
    severity: 'Minor',
    found: 'Second full run',
    problem:
      'The test that asks for every record as every role ran past its limit of 5 seconds, because the other tests leave many records. Nothing was opened to the wrong person',
    fix: 'The test may take 30 seconds. What it checks is the same',
  },
  {
    id: 'DEF-25-01',
    case: 'UAT-1A-26',
    severity: 'Blocking',
    found: 'In the recovery rehearsal of P25, while the database was switched off',
    problem:
      'When a database query failed, the server wrote the query with its values to its log. A value can be an email address or a name. Only invented people were involved',
    fix: 'Errors are written by their kind, code and place only. Covered by tests/unit/safe-console.test.ts and by the rehearsal',
  },
  {
    id: 'DEF-25-02',
    case: 'UAT-1A-25',
    severity: 'Major',
    found: 'Known since P18, corrected in P25',
    problem: 'Anyone could send refused payment notices without limit, which could fill the log',
    fix: 'An address must wait after 20 refused notices in a minute. Covered by tests/integration/posting.test.ts',
  },
  {
    id: 'DEF-25-03',
    case: 'UAT-1A-26',
    severity: 'Minor',
    found: 'First run of the new security tests',
    problem:
      'An address with a zero character caused a server error, and strange text in the address of a file could enter the audit history',
    fix: 'Such an address is refused, and the history keeps only what is shaped like an ID',
  },
  {
    id: 'DEF-25-04',
    case: 'UAT-1A-27',
    severity: 'Minor',
    found: 'First run of the slow connection test',
    problem:
      'After a correct password the Sign in button looked ready again for some seconds while the next page was loading, so people could press it twice',
    fix: 'The button says "Please wait" until the next page is there',
  },
  {
    id: 'DEF-25-05',
    case: 'UAT-1A-27',
    severity: 'Minor',
    found: 'Accessibility scan of every page in P25',
    problem:
      'A page that was not found inside the signed-in area had two main regions, one inside the other, which confuses screen readers',
    fix: 'It has a message of its own inside the frame. Covered by tests/e2e/usability.spec.ts',
  },
];
