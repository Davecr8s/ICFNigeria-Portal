/**
 * The acceptance cases of both releases, and the tests that prove each of them. Those of Release 1B are in cases-1b.ts.
 * Every requirement has at least one. A case that nobody can perform yet says why, and who must act.
 *
 * IDs are permanent. A test is named by its file and its exact title, or by the start of its title and a star for a
 * test that runs with several values. `npm run uat` runs them and writes docs/uat-register.md. See docs/uat.md.
 */
import { roles } from '../../src/platform/permissions/roles';
import { cases1B } from './cases-1b';
import { data, e2e, unit } from './files';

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
  /** What only a person can judge, although everything is ready for it. */
  person?: string;
  /** Who must act before a blocked case, or one that needs a person, can be performed. */
  acts?: string;
  /** Pictures that the run took, in docs/evidence/p36. */
  pictures?: string[];
};
export type Defect = {
  id: string;
  case: string;
  severity: Severity;
  /** Who corrects it. */
  owner: string;
  found: string;
  problem: string;
  /** Null while it is open. */
  fix: string | null;
  /** It is the reason why its case fails now. Without this, a failure of the case counts as blocking. */
  failsTheCase?: true;
};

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
    pictures: ['renewal-2-renewed'],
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
    pictures: ['wrong-amount-held'],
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
    pictures: ['part-payment-balance'],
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
    pictures: ['transfer-receipt-of-member-1', 'transfer-receipt-of-member-2'],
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
    pictures: ['receipt', 'difference-explained'],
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
    acts: 'Board and Finance Director',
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
    acts: 'Board, on the advice of the IT reviewer',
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
    acts: 'Board, on the advice of the IT reviewer',
    tests: [],
    blocked:
      'There is no staging server and no agreed recovery time (D17, D20). A restore on the development computer is in docs/evidence/p36/recovery.md',
  },
  {
    id: 'UAT-1A-24',
    area: 'January register',
    title: 'The real January register agrees with the bank',
    owner: 'Finance Director',
    requirements: ['MIG-05', 'MIG-06'],
    steps: ['Both directors compare the totals with their signed Summary sheet and the bank'],
    expected: 'The totals agree, or each difference is explained in writing',
    acts: 'Board, then both directors',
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
      [e2e('accessibility'), 'places for messages exist before there is a message'],
      [
        e2e('accessibility'),
        'a refused form goes to the field, says why, and keeps the button within reach',
      ],
      [e2e('accessibility'), 'a button that is busy keeps the keyboard and sends once'],
      [
        e2e('accessibility'),
        'a lost connection never claims that nothing was saved, and loses no words',
      ],
      [
        e2e('accessibility'),
        'after a decision the page says what happened, and the keyboard goes there',
      ],
      [e2e('accessibility'), 'a slow page says that it is loading, and later offers to try again'],
      [e2e('accessibility'), 'text at double size, and long names with accents, still fit on *'],
      [e2e('accessibility'), 'one long line never makes the boxes around it wider than the screen'],
      [e2e('design'), 'nothing is clipped at *'],
      [e2e('portal'), 'protected pages fit every screen size'],
    ],
  },
  {
    id: 'UAT-1A-28',
    area: 'Joining',
    title: 'A new person without a Global ID goes from the application to an active membership',
    owner: 'Membership Director',
    requirements: ['MEM-01', 'MEM-04', 'MEM-05', 'MEM-06', 'FIN-02', 'FIN-05', 'FIN-10'],
    steps: [
      'Apply on a phone without an ICF credential or a Global ID',
      'Approve as the Membership Director and issue the dues as the Finance Director',
      'Try the member pages before paying, then pay online',
    ],
    expected:
      'No member page opens before the provider confirmed the payment. Then the person is active, with a receipt and the same Chapter ID',
    observed:
      'The person stayed pending until the payment was confirmed, then became active with a receipt. The Chapter ID was put in by hand for the test, because its format is not decided (D06)',
    pictures: [
      'joining-1-application-sent',
      'joining-2-approved',
      'joining-3-paid',
      'joining-4-member',
    ],
    tests: [
      [
        e2e('review'),
        'a new person without a Global ID applies, is approved, pays the dues and becomes a member',
      ],
    ],
  },
  {
    id: 'UAT-1A-29',
    area: 'Renewal',
    title: 'An existing member with a verified Global ID claims the record, renews and pays',
    owner: 'Membership Director',
    requirements: ['MEM-05', 'MEM-08', 'MEM-10', 'MEM-11', 'FIN-05', 'FIN-10'],
    steps: [
      'Invite a member who is already in the list, and let them choose a password',
      'Claim the record, confirm the dues and pay online',
      'Look at the receipt and at the Chapter ID',
    ],
    expected:
      'One renewed membership with its receipt, and the Chapter ID that the member had before',
    observed:
      'The membership was renewed once after the payment, with a receipt and the same Chapter ID',
    pictures: ['renewal-1-claimed', 'renewal-2-renewed', 'renewal-3-receipt'],
    tests: [
      [
        e2e('renewals'),
        'an existing member claims their record, renews, pays and keeps the Chapter ID',
      ],
      [data('identity'), 'lets an existing member claim their own record, once'],
      [data('identity'), 'never uses an existing account without a review by two people'],
    ],
  },
  {
    id: 'UAT-1A-30',
    area: 'Joining',
    title: 'A new member gets a Chapter ID in the approved format',
    owner: 'Membership Director',
    requirements: ['MEM-05'],
    steps: ['Approve a new person and let the portal give the number'],
    expected: 'One number in the approved format, never used before',
    tests: [],
    blocked:
      'The format, and who gets a number, are not decided (D06). The portal gives none by itself, so no new person can become active yet',
    acts: 'Membership Director and IT',
  },
  {
    id: 'UAT-1A-31',
    area: 'Imports',
    title: 'A report of ICF Global is held for review and changes nothing by itself',
    owner: 'Membership Director',
    requirements: ['MEM-07'],
    steps: ['Add the same report twice', 'Add a later report with another date, then an older one'],
    expected:
      'The second time changes nothing. A changed date waits for a person. An older report is ignored',
    observed: 'Nothing changed the second time, and the changed date waited for a person',
    tests: [
      [
        data('imports'),
        'changes nothing when the same people are imported again, and refuses the same file',
      ],
      [
        data('imports'),
        'shows a changed date for review, ignores an older report and repeats nothing',
      ],
      [
        data('imports'),
        'records valid, expired and unclear, and never touches membership or billing',
      ],
    ],
  },
  {
    id: 'UAT-1A-32',
    area: 'Membership',
    title: 'ICF Global status, Chapter status and dues are three separate things',
    owner: 'Membership Director',
    requirements: ['MEM-09'],
    steps: [
      'Take a lapsed member whose ICF Global membership is valid, and send the dues',
      'Look at the record, then pay',
    ],
    expected:
      'Valid with ICF Global, lapsed with the Chapter and dues outstanding, side by side. Paying changes the last two only',
    observed: 'The three were shown apart, before and after paying',
    tests: [
      [
        data('renewals'),
        'are kept apart: valid with ICF Global, lapsed with the Chapter, and dues outstanding',
      ],
      [data('dashboards'), 'finds the ICF Global mismatches, and only those'],
    ],
  },
  {
    id: 'UAT-1A-33',
    area: 'Profile',
    title: 'A member keeps their own profile up to date',
    owner: 'Membership Director',
    requirements: ['MEM-13', 'MEM-14'],
    steps: [
      'Change the ordinary details and the photo',
      'Add protected details to the form by hand',
      'Ask for another name',
    ],
    expected:
      'Ordinary details change at once. Protected ones do not, and a new name waits for the Director',
    observed: 'Ordinary details changed at once, protected ones never did, and the name waited',
    tests: [
      [
        e2e('directory'),
        'a member completes their profile, adds a photo and is found by another member',
      ],
      [e2e('directory'), 'a name correction waits for review'],
      [data('directory'), 'saves ordinary fields at once and records which, never what they say'],
      [data('directory'), 'ignores protected details that someone adds to the form'],
      [
        data('directory'),
        'waits for the Director, then changes the record and the account, not the Chapter ID',
      ],
    ],
  },
  {
    id: 'UAT-1A-34',
    area: 'Directory',
    title: 'Members find each other, and hidden details never leave the server',
    owner: 'Membership Director',
    requirements: ['MEM-15'],
    steps: [
      'Search as a current member, a lapsed member and a visitor',
      'Read the answer of the server for a hidden phone number',
    ],
    expected: 'Only current members can search. What is hidden is not in the answer',
    observed: 'Lapsed members and visitors were refused. No hidden detail was in any answer',
    tests: [
      [
        e2e('directory'),
        'hidden details and people never leave the server, however they are asked for',
      ],
      [e2e('directory'), 'visitors, staff and members out of date cannot search or see a photo'],
      [data('directory'), 'returns only the approved fields, and never a hidden one'],
      [data('directory'), 'drops a member on the next request once they are suspended'],
    ],
  },
  {
    id: 'UAT-1A-35',
    area: 'Dashboards',
    title: 'Every figure for Membership and Finance equals the records behind it',
    owner: 'Finance Director',
    requirements: ['MEM-16', 'FIN-14'],
    steps: [
      'Open each figure and count its records',
      'Compare an invented ledger with sums worked out by hand',
    ],
    expected: 'Each figure, its list and its file agree',
    observed: 'All agreed, to the kobo',
    tests: [
      [data('dashboards'), 'equals the records on every page of the list that it opens'],
      [
        data('dashboards'),
        'gives these exact sums, and the list, the file and the Board page agree',
      ],
      [data('dashboards'), 'counts a failed payment until its invoice is paid'],
      [
        e2e('dashboards'),
        'on a phone, Finance goes from a figure to the invoices behind it and downloads them',
      ],
    ],
  },
  {
    id: 'UAT-1A-36',
    area: 'Dashboards',
    title: 'The Board sees totals and nothing about a person',
    owner: 'President',
    requirements: ['GOV-01'],
    steps: ['Open the Board page as a Board member', 'Try to open, change and download a record'],
    expected: 'Totals only. Every way to a record is refused',
    observed: 'Totals only, and every try was refused',
    tests: [
      [e2e('portal'), 'the Board page holds totals and no names'],
      [data('dashboards'), 'gives the Board the same numbers as the lists'],
      [data('dashboards'), 'says nothing about a person to the Board'],
    ],
  },
  {
    id: 'UAT-1A-37',
    area: 'Membership',
    title: 'An imported member is asked for what is missing, and nothing is made up',
    owner: 'Membership Director',
    requirements: ['MEM-18', 'MIG-02'],
    steps: ['Import a member with empty details', 'Sign in as that member'],
    expected: 'The member sees what to complete. Empty details stay empty',
    observed: 'The missing details were listed, and none was filled in',
    tests: [
      [
        data('history'),
        'asks an imported member for what is still missing, and fills in nothing (MEM-18)',
      ],
      [
        data('directory'),
        'lists what an imported member still has to add, without filling anything in',
      ],
      [unit('history'), 'never supplies a date or a currency that is not there'],
    ],
  },
  {
    id: 'UAT-1A-38',
    area: 'Invoices',
    title: 'An issued invoice never changes when the fees change',
    owner: 'Finance Director',
    requirements: ['FIN-02'],
    steps: ['Issue an invoice, then change the fee and the name', 'Correct a mistake'],
    expected:
      'The invoice stays as it was. A mistake is voided and replaced, and both stay on record',
    observed: 'The invoice did not change. The voided one and its replacement were both there',
    tests: [
      [data('invoicing'), 'keep their own copy of everything, whatever changes later'],
      [data('invoicing'), 'are voided with a reason and replaced, and nothing is lost'],
      [
        e2e('invoicing'),
        'Finance prepares fees, the President approves, and a member sees an invoice',
      ],
    ],
  },
  {
    id: 'UAT-1A-39',
    area: 'Invoices',
    title: 'Paying for something other than dues never starts a membership',
    owner: 'Finance Director',
    requirements: ['FIN-03'],
    steps: ['Issue and pay an invoice for a workshop'],
    expected: 'Paid, itemised, and the membership is as before',
    observed: 'The membership did not change',
    tests: [
      [data('invoicing'), 'are itemised from approved fees and never touch a membership'],
      [data('invoicing'), 'cannot carry dues, a made-up price, or fees from two schedules'],
    ],
  },
  {
    id: 'UAT-1A-40',
    area: 'Payments',
    title: 'A refund or a chargeback is an entry of its own',
    owner: 'Finance Director',
    requirements: ['FIN-09'],
    steps: ['Refund a part, with evidence and a second person', 'Record a chargeback'],
    expected: 'The balance is right again. The first payment is still there, unchanged',
    observed: 'Every balance was exact, and the first payment never changed',
    tests: [
      [
        data('corrections'),
        'change nothing until the money has left, and never touch the original',
      ],
      [data('corrections'), 'need another person, a recent sign-in check, and a role'],
      [data('corrections'), 'count once a second person approves: the bank has the money already'],
      [data('renewals'), 'keeps the membership and asks Membership to look, once'],
    ],
  },
  {
    id: 'UAT-1A-41',
    area: 'Audit',
    title: 'Important actions leave a trace that nobody can change',
    owner: 'IT reviewer',
    requirements: ['SEC-03'],
    steps: [
      'Give access, download a list, decide, correct a payment and issue a certificate',
      'Try to change the trace, also as the owner of the database',
    ],
    expected: 'Each says who, when, what and why. Every try to change it fails',
    observed: 'Each was recorded. Every change was refused by the database',
    tests: [
      [data('database'), 'can be added to but not changed by the app'],
      [data('database'), 'cannot be changed by the owner role either'],
      [
        data('access'),
        'shows everything to the President, technical events to IT, and nothing to others',
      ],
      [
        data('security'),
        'need the permission, a recent confirmation and a reason, and are recorded',
      ],
      [data('security'), 'never writes personal data or secrets into the audit history'],
    ],
  },
  {
    id: 'UAT-1A-42',
    area: 'Security',
    title: 'The portal refuses to start on a server with unsafe settings',
    owner: 'IT reviewer',
    requirements: ['SEC-04', 'OPS-01'],
    steps: [
      'Start it as staging and as production with a missing, weak or shared setting',
      'Use a database that holds test accounts',
    ],
    expected: 'It does not start, and names the setting without its value',
    observed: 'It never started, and no value was printed',
    tests: [
      [unit('env'), 'rejects *'],
      [unit('env'), 'never prints a rejected value'],
      [unit('hardening'), 'must encrypt the connection to the database and check who answers'],
      [e2e('access'), 'the server refuses to start with unsafe settings'],
      [e2e('account'), 'staging and production refuse a database that holds test accounts'],
      [data('hardening'), 'travel over encrypted connections only, and scripts cannot read them'],
    ],
  },
  {
    id: 'UAT-1A-43',
    area: 'Security',
    title: 'Connections, records, files and backups are encrypted on the real server',
    owner: 'IT reviewer',
    requirements: ['SEC-04', 'SEC-07', 'OPS-01'],
    steps: [
      'Look at the certificate, the stored data and a backup on staging',
      'Use a staging secret in production',
    ],
    expected: 'Everything is encrypted. The staging secret fails',
    tests: [],
    blocked: 'No host, storage or scanner is chosen (D17, D19)',
    acts: 'Board, on the advice of the IT reviewer',
  },
  {
    id: 'UAT-1A-44',
    area: 'Privacy',
    title: 'A privacy request is logged, assigned and answered',
    owner: 'Privacy lead',
    requirements: ['SEC-08'],
    steps: ['Ask for a correction as a member', 'Assign and answer it as Membership'],
    expected: 'The person sees the answer, not the notes. Nobody handles their own request',
    observed: 'The answer was shown, the notes were not, and own requests were refused',
    tests: [
      [
        e2e('directory'),
        'a privacy request is assigned, answered and read by the person who sent it',
      ],
      [
        data('directory'),
        'are logged, assigned and answered, and the person sees the answer but not the notes',
      ],
      [data('directory'), 'are handled by Membership only, and never by the person who asked'],
      [data('files'), 'never happens on a schedule while no period is approved'],
    ],
  },
  {
    id: 'UAT-1A-45',
    area: 'Privacy',
    title: 'The privacy notice and the time that records are kept follow approved rules',
    owner: 'Privacy lead',
    requirements: ['SEC-08'],
    steps: ['Read the notice', 'Let a record pass its limit'],
    expected: 'The approved words are shown, and the approved rule is followed',
    tests: [],
    blocked:
      'There is no privacy lead, no approved notice and no approved period (D21). The portal shows a labelled placeholder and deletes nothing by a schedule',
    acts: 'Board, then the privacy lead',
  },
  {
    id: 'UAT-1A-46',
    area: 'Privacy',
    title: 'Each supplier that holds personal data has a recorded decision',
    owner: 'Privacy lead',
    requirements: ['SEC-09'],
    steps: ['Read the decision for each supplier'],
    expected: 'Every supplier has one, before real data is used',
    tests: [],
    blocked:
      'No supplier is chosen, and nobody may decide yet (D17, D21). A checklist is in docs/privacy.md',
    acts: 'Board and the privacy lead',
  },
  {
    id: 'UAT-1A-47',
    area: 'Migration',
    title: 'A dry run is repeatable, and every difference is explained',
    owner: 'Finance Director',
    requirements: ['MIG-01', 'MIG-02', 'MIG-03'],
    steps: ['Check the invented files twice', 'Compare the rows and the money with the files'],
    expected:
      'The same result both times. Every row and amount is accounted for, and nothing is made up',
    observed: 'Both runs were identical, and every row and amount was accounted for',
    tests: [
      [
        data('history'),
        'gives identical results for the same rows, and a later file adds only what is new',
      ],
      [
        data('history'),
        'accounts for every row and amount of the payments, and changes nothing before approval',
      ],
      [data('history'), 'gives the Finance Director a log that can be added up and names nobody'],
      [
        data('history'),
        'needs the person named by Membership, then an explanation that still fits, then approval',
      ],
    ],
  },
  {
    id: 'UAT-1A-48',
    area: 'Migration',
    title: 'A dry run with approved, anonymous samples of the real files',
    owner: 'Membership Director',
    requirements: ['MIG-01', 'MIG-03'],
    steps: ['Check each sample on staging, and compare it with the totals of its owner'],
    expected: 'Every source has an owner and a list of fields, and the totals agree',
    tests: [],
    blocked: 'No sample was approved, and there is no staging server (D04, D17, D21)',
    acts: 'Membership Director, Finance Director and the privacy lead',
  },
  {
    id: 'UAT-1A-49',
    area: 'Migration',
    title: 'A migration is rehearsed, undone and repeated without counting money twice',
    owner: 'IT reviewer',
    requirements: ['MIG-04'],
    steps: ['Back up, import, import again and add a later file', 'Restore the backup'],
    expected: 'After the restore everything is as before. No payment is there twice',
    observed: 'The restored records were identical, and nothing was counted twice',
    tests: [['scripts/rehearse-migration.ts', '*']],
  },
  {
    id: 'UAT-1A-50',
    area: 'Usability',
    title: 'The Board approves how the screens look',
    owner: 'President',
    requirements: ['UX-03'],
    steps: ['Look at each kind of page on a phone, a tablet and a computer'],
    expected: 'The person whom the Board names approves them in writing',
    tests: [],
    person:
      'Pictures of 22 pages at three and more sizes are in docs/evidence/p35. Only the Board can say that they match its brand',
    acts: 'Board',
  },
  {
    id: 'UAT-1A-51',
    area: 'Usability',
    title: 'Members and officers try it on their own phones, one of them with a screen reader',
    owner: 'IT reviewer',
    requirements: ['UX-01', 'UX-02'],
    steps: ['Follow docs/accessibility-script.md'],
    expected: 'Each task is finished without help',
    tests: [],
    person:
      'Automatic checks passed. No person who uses a screen reader, and no real phone, was part of them',
    acts: 'IT reviewer and the pilot group',
  },
  {
    id: 'UAT-1A-52',
    area: 'Website',
    title: 'The links from the website lead to the right place, and carry no member data',
    owner: 'IT reviewer',
    requirements: ['UX-04'],
    steps: ['Open Join, Renew, sign-in and Events with and without a confirmed address'],
    expected:
      'A confirmed link opens its address. One that is not confirmed says so and leads nowhere',
    observed: 'Confirmed links opened their address, and the others could not be followed',
    tests: [
      [
        e2e('entry'),
        'Join leads to the open application, and stays closed where it is switched off',
      ],
      [e2e('entry'), 'unconfirmed links are labelled and cannot be followed'],
      [e2e('entry'), 'confirmed links open the configured addresses'],
      [e2e('entry'), 'every internal link reaches a page and an existing section'],
    ],
  },
  {
    id: 'UAT-1A-53',
    area: 'Usability',
    title: 'Each role lands in its own area with its next actions',
    owner: 'IT reviewer',
    requirements: ['UX-05'],
    steps: ['Sign in as each of the 13 roles'],
    expected: 'Each opens its own area, and the menu offers only what it may open',
    observed: 'Every role reached its own area only',
    tests: [
      [unit('routes'), 'sends each role to its own area after sign-in'],
      [unit('routes'), 'never offer a page the person cannot open, or one that is not ready'],
      [e2e('portal'), 'the queue searches, filters, pages and opens a record by keyboard'],
      [e2e('portal'), '* opens only its own pages, and its menu matches'],
    ],
  },
  {
    id: 'UAT-1A-54',
    area: 'Operations',
    title: 'The assessment of the website and hosting is accepted',
    owner: 'IT reviewer',
    requirements: ['OPS-02'],
    steps: ['Read docs/decisions/0005-hosting.md with whoever manages the website'],
    expected: 'It covers hosting, names, email and access, and the decision is recorded',
    tests: [],
    person:
      'The assessment is written from what the public can see. Whoever manages the website must complete it, and the Board must decide (D17)',
    acts: 'Board, on the advice of the IT reviewer',
  },
  {
    id: 'UAT-1A-55',
    area: 'Operations',
    title: 'A fault reaches a named person',
    owner: 'IT reviewer',
    requirements: ['OPS-04'],
    steps: ['Cause each fault on staging'],
    expected: 'A named person hears of it in time',
    tests: [],
    blocked: 'There is no server, no monitoring service and no named person (D17, D20)',
    acts: 'Board, on the advice of the IT reviewer',
  },
  {
    id: 'UAT-1A-56',
    area: 'Recovery',
    title: 'The payment provider and the database stop answering, and come back',
    owner: 'IT reviewer',
    requirements: ['OPS-05', 'OPS-06', 'FIN-06'],
    steps: [
      'Let the provider give no answer while ten people pay, and lose half of its notices',
      'Switch the database off and on',
      'Stop the worker in the middle of 290 renewals',
    ],
    expected:
      'Nothing counts as paid without an answer. Afterwards every payment is there once, without work by hand',
    observed: 'Every payment, receipt and renewal was there exactly once',
    tests: [
      [
        'scripts/rehearse-recovery.ts',
        'every payment notice was accepted, also when it came twice',
      ],
      [
        'scripts/rehearse-recovery.ts',
        '* renewals gave exactly that many payments, receipts and renewed memberships, although the worker was killed half-way',
      ],
      ['scripts/rehearse-recovery.ts', 'the money recorded equals the dues, to the kobo'],
      ['scripts/rehearse-recovery.ts', 'notices are still accepted'],
      [
        'scripts/rehearse-recovery.ts',
        'nothing is recorded as paid without the answer of the provider',
      ],
      [
        'scripts/rehearse-recovery.ts',
        'afterwards each payment is recorded once, also those whose notice was lost',
      ],
      ['scripts/rehearse-recovery.ts', 'the health address says so'],
      ['scripts/rehearse-recovery.ts', 'the answers tell a visitor nothing about the server'],
      [
        'scripts/rehearse-recovery.ts',
        'the server wrote that it failed, without an address, a name or the values of a query',
      ],
      ['scripts/rehearse-recovery.ts', 'it recovers without a restart'],
    ],
  },
  {
    id: 'UAT-1A-57',
    area: 'Recovery',
    title: 'A backup is restored, and the previous build works again',
    owner: 'IT reviewer',
    requirements: ['OPS-03', 'OPS-06', 'MIG-04'],
    steps: [
      'Back up, lose the records and the files, and restore both',
      'Start the build of the step before on the restored records',
    ],
    expected: 'Records, rules and files are identical, and members can sign in with both builds',
    observed: 'They were identical, and both builds worked. This was one computer, not a server',
    tests: [
      ['scripts/rehearse-recovery.ts', 'the restored records and rules are identical'],
      ['scripts/rehearse-recovery.ts', 'all private files are back and unchanged'],
      [
        'scripts/rehearse-recovery.ts',
        'a member signs in to the restored portal and sees their receipt',
      ],
      [
        'scripts/rehearse-recovery.ts',
        'the previous build works on the same database, and shows the receipts',
      ],
    ],
  },
  {
    id: 'UAT-1A-58',
    area: 'Operations',
    title: 'Named people answer an incident, and know when to go back',
    owner: 'IT reviewer',
    requirements: ['OPS-06', 'OPS-11'],
    steps: ['Practise an incident with the people of the runbook'],
    expected: 'Each knows what to do, and members know whom to ask',
    tests: [],
    blocked: 'Every contact in the runbook says "Not confirmed" (D20)',
    acts: 'Board',
  },
  {
    id: 'UAT-1A-59',
    area: 'Operations',
    title: 'The planned busiest day works on one computer',
    owner: 'IT reviewer',
    requirements: ['OPS-07'],
    steps: ['Send in 290 renewals while 50 people of 1,000 members are signed in'],
    expected: 'No page fails, and every renewal is recorded',
    observed:
      'No page failed and every renewal was recorded. The times are in docs/evidence/p36/recovery.md and say nothing about a server',
    tests: [['scripts/rehearse-recovery.ts', 'no page failed for the * people who were signed in']],
  },
  {
    id: 'UAT-1A-60',
    area: 'Operations',
    title: 'The real server stands the busiest day that ICF Nigeria expects',
    owner: 'IT reviewer',
    requirements: ['OPS-07'],
    steps: ['Repeat it on staging with the agreed numbers'],
    expected: 'The agreed times are kept',
    tests: [],
    blocked: 'The numbers and times are not agreed, and there is no server (D17, D20)',
    acts: 'Board and the IT reviewer',
  },
  {
    id: 'UAT-1A-61',
    area: 'Acceptance',
    title:
      'A case passes only when it was proven, and the answer stays no-go until everybody signed',
    owner: 'Board delegate',
    requirements: ['OPS-08', 'OPS-09'],
    steps: ['Leave out a test, skip one, and let one fail', 'Claim more than the records say'],
    expected: 'The case does not pass, and the answer is no-go',
    observed: 'No such case passed, and every such answer was no-go',
    tests: [
      [unit('uat'), 'when *'],
      [
        unit('uat'),
        'counts a failure as blocking until somebody rates it, and a fixed defect as closed',
      ],
      [unit('uat'), 'cover every requirement, or say why not and who must act'],
      [unit('readiness'), 'is no-go when *'],
      [unit('readiness'), 'claims nothing that the other records do not support'],
    ],
  },
  {
    id: 'UAT-1A-62',
    area: 'Acceptance',
    title: 'The owners perform the cases and sign',
    owner: 'Board delegate',
    requirements: ['OPS-08', 'OPS-09'],
    steps: ['Perform the cases of your department on staging', 'Sign the result'],
    expected: 'Every owner, an independent IT reviewer and the Board, or its delegate, have signed',
    tests: [],
    person:
      'Nobody but the developer has performed a case. The owners are not confirmed (D16), and there is no staging server (D17)',
    acts: 'All named owners, the IT reviewer and the Board',
  },
  {
    id: 'UAT-1A-63',
    area: 'Measures',
    title: 'Measures come from records, or say that there are none',
    owner: 'Board delegate',
    requirements: ['OPS-10'],
    steps: ['Open the page with the measures'],
    expected: 'No figure without a record behind it',
    observed: 'Every figure came from records, and the others said that there are none',
    tests: [
      [data('dashboards'), 'come from records, or say that there are none'],
      [data('dashboards'), 'has a meaning, a source, an owner and its own key'],
    ],
  },
  {
    id: 'UAT-1A-64',
    area: 'Measures',
    title: 'Each measure has a starting point, an owner and a day to look again',
    owner: 'Board delegate',
    requirements: ['OPS-10'],
    steps: ['Read the measures with their owners'],
    expected: 'All three are recorded for each measure',
    tests: [],
    blocked: 'ICF Nigeria has agreed none of them (D16, D29)',
    acts: 'Board and the directors',
  },
  {
    id: 'UAT-1A-65',
    area: 'Handover',
    title: 'People do their tasks with the guides, and another engineer rebuilds staging',
    owner: 'IT reviewer',
    requirements: ['OPS-11'],
    steps: ['Give each guide to its reader', 'Rebuild staging from the documents'],
    expected: 'Both succeed without help',
    tests: [],
    blocked:
      'The guides are drafted, but nobody has been trained, and there is no staging server (D17)',
    acts: 'Developer for the guides, the Board for the server',
  },
  {
    id: 'UAT-1A-66',
    area: 'Security',
    title: 'Wrong passwords and codes open nothing',
    owner: 'IT reviewer',
    requirements: ['SEC-01', 'SEC-06'],
    steps: [
      'Try three wrong passwords, a wrong code, a used code and a used backup code',
      'Use an old reset link and a link of somebody whose access ended',
    ],
    expected:
      'Each is refused. The account waits 15 minutes, and the answer never tells whether an account exists',
    observed: 'Every try was refused, and the account waited',
    tests: [
      [data('auth'), 'refuses a wrong password, an unverified email and public registration'],
      [data('auth'), 'limits repeated sign-in attempts'],
      [
        data('security'),
        'blocks an account for 15 minutes after three wrong passwords, from any address',
      ],
      [data('security'), 'limits code guesses for the account, even from different addresses'],
      [data('security'), 'accepts each backup code once'],
      [data('security'), 'refuses an expired reset link'],
      [
        data('security'),
        'resets a password once, ends every session, and gives strangers the same answer',
      ],
      [data('hardening'), 'are cancelled together with somebody’s access'],
      [e2e('access'), 'a wrong password shows an error'],
    ],
  },
  {
    id: 'UAT-1A-67',
    area: 'Security',
    title: 'Every download is refused to the wrong role',
    owner: 'IT reviewer',
    requirements: ['SEC-02', 'SEC-05'],
    steps: ['Ask each of the eight downloads as a visitor and as each of the 13 roles'],
    expected: 'Only the roles of the matrix get an answer',
    observed: 'Everybody else was sent away each time',
    tests: [
      [e2e('portal'), 'every download answers only the right roles, and sends everyone else away'],
    ],
  },
  {
    id: 'UAT-1A-68',
    area: 'Jobs',
    title: 'Work that was interrupted is finished once',
    owner: 'IT reviewer',
    requirements: ['OPS-05'],
    steps: [
      'Stop the worker between two steps of a certificate, an import and a notice',
      'Queue the same job many times',
    ],
    expected: 'Each is finished after the restart, and nothing is there twice',
    observed: 'Each was finished once',
    tests: [
      [
        data('certificates'),
        'starts again cleanly after it stopped between the file and the record',
      ],
      [data('certificates'), 'leaves one PDF and one message, however often and however many run'],
      [
        data('imports'),
        'runs a check once, however often the job repeats, and starts a lost one again',
      ],
      [data('messages'), 'makes no second copy when the worker stops just after sending'],
      [data('notices'), 'is sent once by two workers, and a stop halfway leaves nothing behind'],
      [
        data('posting'),
        'between the answer and the payment leave nothing half done, and are made good',
      ],
      [data('posting'), 'that lose every notice do not lose the payment'],
      [e2e('files'), 'Background jobs shows the super admin counts, never people'],
    ],
  },
  {
    id: 'UAT-1A-69',
    area: 'Reminders',
    title: 'A reminder goes once, and only to people who still owe',
    owner: 'Membership Director',
    requirements: ['MEM-12'],
    steps: ['Look for reminders many times', 'Pay while one is waiting'],
    expected: 'One reminder for each person. None after the payment',
    observed: 'Each person had one, and none came after the payment',
    tests: [
      [data('renewals'), 'go once to each person who still owes, however often the worker looks'],
      [
        data('renewals'),
        'are cancelled by a full payment while queued, and the waiting job sends nothing',
      ],
    ],
  },
  {
    id: 'UAT-1A-70',
    area: 'Recovery',
    title:
      'An encrypted backup is made, and restored only when it is whole and into an empty place',
    owner: 'IT reviewer',
    requirements: ['OPS-03', 'SEC-04'],
    steps: [
      'Make a backup with the command of a server while the portal runs',
      'Restore it into an empty database and folder, and compare every record, rule and file',
      'Try it with another key, a changed part, a missing file, and over existing records',
      'Make one while no storage service is connected, and restore it',
    ],
    expected: 'The restored copy is identical. The other four are refused and write nothing',
    observed:
      'It was identical, also without a storage service, and all four were refused. This was one computer, not a server',
    tests: [
      ['scripts/rehearse-operations.ts', 'without a storage service the records are backed up'],
      [
        'scripts/rehearse-operations.ts',
        'and that backup restores into the same records and rules',
      ],
      [
        'scripts/rehearse-operations.ts',
        'files that no storage service holds are said, and the records are kept',
      ],
      [
        data('operations'),
        'keeps every record without a storage service, and counts the files as missing',
      ],
      ['scripts/rehearse-operations.ts', 'the backup is made and opened again to check it'],
      ['scripts/rehearse-operations.ts', 'the folder shows no name, address or file name'],
      [
        'scripts/rehearse-operations.ts',
        'the command says that every record, rule and file is identical',
      ],
      ['scripts/rehearse-operations.ts', 'our own count of the restored database agrees'],
      ['scripts/rehearse-operations.ts', 'our own check of every file agrees'],
      ['scripts/rehearse-operations.ts', 'another key is refused'],
      ['scripts/rehearse-operations.ts', 'a backup with one changed bit is refused'],
      ['scripts/rehearse-operations.ts', 'a backup without one of its files is refused'],
      ['scripts/rehearse-operations.ts', 'a database that holds records is never overwritten'],
      ['scripts/rehearse-operations.ts', 'after these four nothing was written anywhere'],
      [
        'scripts/rehearse-operations.ts',
        'a member signs in to the restored portal and opens their file',
      ],
      [data('operations'), 'notices a part that was changed, cut short, longer, exchanged or lost'],
      [
        data('operations'),
        'is removed only after the agreed period, and three whole ones always stay',
      ],
    ],
  },
  {
    id: 'UAT-1A-71',
    area: 'Operations',
    title: 'Each kind of fault leads to an alert that says what to do first',
    owner: 'IT reviewer',
    requirements: ['OPS-04', 'OPS-05'],
    steps: [
      'Stop the portal, the worker and the database, and let a backup fail',
      'Let a payment differ, and let work, emails, notices and files wait or fail',
      'Correct each fault',
    ],
    expected:
      'One alert for each, without personal details, not repeated at every look, and one when it is over',
    observed:
      'Each alert was written to a file on this computer. No person received one, which is UAT-1A-55',
    tests: [
      ['scripts/rehearse-operations.ts', 'all is well: nothing is sent'],
      ['scripts/rehearse-operations.ts', 'a payment of another amount: *'],
      ['scripts/rehearse-operations.ts', 'the next look does not tell it again'],
      ['scripts/rehearse-operations.ts', 'the portal is stopped'],
      ['scripts/rehearse-operations.ts', 'the worker is stopped, and 20 minutes pass: *'],
      ['scripts/rehearse-operations.ts', 'the worker is back: all three are over without help'],
      ['scripts/rehearse-operations.ts', 'invented rows of failed work, *'],
      ['scripts/rehearse-operations.ts', 'the database does not answer: *'],
      ['scripts/rehearse-operations.ts', 'the database is back: *'],
      ['scripts/rehearse-operations.ts', '27 hours pass without a backup'],
      ['scripts/rehearse-operations.ts', 'no alert, and nothing that the commands wrote, *'],
      [unit('operations'), 'says for each what to do first, who does it and where it is written'],
      [data('operations'), '*'],
    ],
  },
  {
    id: 'UAT-1A-72',
    area: 'Security',
    title: 'The secret of the portal is changed, and nobody is locked out',
    owner: 'IT reviewer',
    requirements: ['SEC-04', 'OPS-01'],
    steps: [
      'Try to change it while the portal runs',
      'Stop the portal, change it, start again, and sign in as an officer',
    ],
    expected:
      'It is refused while the portal runs. Afterwards old sessions are over, and the same password and codes work',
    observed: 'The officer signed in with the same app for codes. Everyone had to sign in again',
    tests: [
      [
        'scripts/rehearse-operations.ts',
        'while the portal runs it is refused, and nothing changes',
      ],
      ['scripts/rehearse-operations.ts', 'a weak new secret is refused'],
      ['scripts/rehearse-operations.ts', 'the old session is over'],
      [
        'scripts/rehearse-operations.ts',
        'an officer signs in with the same password and the same app for codes',
      ],
      [data('operations'), 'keeps the codes of everyone, ends every session and is recorded'],
      [data('operations'), 'is refused while the portal or the worker runs'],
    ],
  },
  {
    id: 'UAT-1A-73',
    area: 'Security',
    title: 'Environments stay apart, and nothing for practice works in production',
    owner: 'IT reviewer',
    requirements: ['OPS-01', 'SEC-04'],
    steps: [
      'Start, move and back up a database with the settings of another environment',
      'Try every practice switch of development in production',
    ],
    expected: 'Each is refused before anything changes',
    observed: 'Each was refused. No real server exists yet, which is UAT-1A-43',
    tests: [
      [
        'scripts/rehearse-operations.ts',
        'a program of another environment refuses the restored database',
      ],
      [
        'scripts/rehearse-operations.ts',
        'a database of staging is refused by the portal, the worker and the migration once it holds an invented account',
      ],
      [data('operations'), 'is written once, and nobody changes it'],
      [data('operations'), 'stops the portal and the migration of any other environment'],
      [
        data('operations'),
        'is refused for a database of another environment, and leaves nothing behind',
      ],
      [unit('operations'), 'refuses *'],
      [unit('operations'), 'holds no secret for *'],
    ],
  },
  {
    id: 'UAT-1A-74',
    area: 'Operations',
    title: 'A release needs a named approval, a fresh backup and a reviewed database change',
    owner: 'IT reviewer',
    requirements: ['OPS-06', 'MIG-04'],
    steps: [
      'Ask for a release without an approval, for another commit, without a backup, and while the go/no-go says no',
      'Add a database change that deletes something',
    ],
    expected: 'Every one is stopped, and no program can release by itself',
    observed: 'Every one was stopped',
    tests: [
      [unit('operations'), 'has nothing against it only when everything is there'],
      [unit('operations'), 'is stopped by *'],
      [unit('operations'), 'needs no go/no-go for staging, but the same approval and backup'],
      [unit('operations'), 'is never started by a program: CI holds no deployment and no secret'],
      [
        unit('operations'),
        'stops one that is new, risky, changed or gone, until a person has written why',
      ],
      [unit('operations'), 'finds every migration of the project recorded'],
    ],
  },
  {
    id: 'UAT-1A-75',
    area: 'Migration',
    title: 'The day of the move: backup, final files, totals and one register',
    owner: 'Finance Director',
    requirements: ['MIG-04', 'MIG-06', 'OPS-03'],
    steps: [
      'Import, back up, and restore the backup somewhere else',
      'Send the final files, and compare every total with the one worked out by hand',
      'Add the January register with two approvals',
    ],
    expected: 'Every total agrees, rows that do not fit wait by name, and nothing counts twice',
    observed: 'Every total agreed. The files were invented, so no real balance was checked',
    tests: [
      ['scripts/rehearse-cutover.ts', 'the encrypted backup is made, and opens'],
      [
        'scripts/rehearse-cutover.ts',
        'restored somewhere else, every record, rule and file is identical',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'the three new Chapter IDs came in, and the one that the new list lost is still here',
      ],
      ['scripts/rehearse-cutover.ts', 'a name that differs did not change the record'],
      ['scripts/rehearse-cutover.ts', 'the January register goes in once, after both directors'],
      ['scripts/rehearse-cutover.ts', 'earlier payments, for each year and currency'],
      [
        'scripts/rehearse-cutover.ts',
        'the command gives the same sums, and those of the balances and the register',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'it names one record that the newest list no longer has, and how many people can be invited',
      ],
      ['scripts/rehearse-cutover.ts', 'no live payment, receipt, invoice or membership was made'],
      ['scripts/rehearse-cutover.ts', 'every source file is kept and unchanged'],
      [data('cutover'), 'writes counts and record numbers, never a name or an address'],
    ],
  },
  {
    id: 'UAT-1A-76',
    area: 'Migration',
    title: 'The move is stopped and undone, and works the second time',
    owner: 'IT reviewer',
    requirements: ['MIG-04', 'OPS-06'],
    steps: [
      'State one naira too many for a file',
      'Go back to the backup, start the portal and begin again',
      'Find a fault after people were invited',
    ],
    expected:
      'The file is not added, the restored portal works, and the second attempt gives the same result. After an invitation the whole restore is refused',
    observed: 'All of this was seen on one computer',
    tests: [
      [
        'scripts/rehearse-cutover.ts',
        'a source that states one naira more than its file is not added',
      ],
      ['scripts/rehearse-cutover.ts', 'a file that waits is named, so that nobody forgets it'],
      ['scripts/rehearse-cutover.ts', 'the check finds nothing that a restore would lose'],
      [
        'scripts/rehearse-cutover.ts',
        'the backup gives back exactly what was there when the window opened',
      ],
      ['scripts/rehearse-cutover.ts', 'the portal runs on the restored records'],
      [
        'scripts/rehearse-cutover.ts',
        'the same file gives the same result and fingerprint as before the way back',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'going back as a whole is refused, and it says what people would lose',
      ],
      [unit('cutover'), 'refuses the way back as soon as anybody did something'],
    ],
  },
  {
    id: 'UAT-1A-77',
    area: 'Migration',
    title: 'Nobody is invited before the totals are signed',
    owner: 'Membership Director',
    requirements: ['MIG-04', 'MEM-11'],
    steps: [
      'Try to invite somebody while invitations are closed',
      'Open them for the first group, and let one person sign in',
    ],
    expected:
      'The first is refused. Then only the first group gets an email, and each opens only their own record',
    observed: 'As expected. The emails stayed on this computer',
    tests: [
      ['scripts/rehearse-cutover.ts', 'nobody can be invited while the totals are not signed'],
      [
        'scripts/rehearse-cutover.ts',
        'only the first group got one, kept as a file on this computer',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'the invited person chooses a password, signs in and sees their own record offered',
      ],
      ['scripts/rehearse-cutover.ts', 'they open that record and nobody else’s'],
      [
        'scripts/rehearse-cutover.ts',
        'an invitation that is not used yet can be taken back by itself',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'two minutes after the start the monitor has nothing to report',
      ],
      [
        data('identity'),
        'invites nobody while invitations are closed, and still ends the ones that were sent',
      ],
      [
        'tests/e2e/identity.spec.ts',
        'nobody can be invited while invitations are closed, and the page says why',
      ],
      [data('cutover'), 'counts who can be invited, and who must be contacted another way'],
    ],
  },
  {
    id: 'UAT-1A-78',
    area: 'Migration',
    title: 'When Release 1A is in use, none of it is moved again',
    owner: 'Finance Director',
    requirements: ['MIG-04', 'MIG-06'],
    steps: [
      'Ask for the first move again, and for its payments and register',
      'Add a part that was never moved',
    ],
    expected: 'Each repeat is refused by name, and the new part changes no money',
    observed: 'As expected',
    tests: [
      ['scripts/rehearse-cutover.ts', 'the first move is refused'],
      ['scripts/rehearse-cutover.ts', 'so are its payments and its register, each by name'],
      ['scripts/rehearse-cutover.ts', 'a part that was never moved is not refused for that reason'],
      [
        'scripts/rehearse-cutover.ts',
        'the portal itself refuses the same payments and the same register',
      ],
      [
        'scripts/rehearse-cutover.ts',
        'old forms and a new Global report come in, and no money changes',
      ],
      [
        unit('cutover'),
        'never repeats a part of Release 1A once it is in use, except a new Global report',
      ],
    ],
  },
  {
    id: 'UAT-1A-79',
    area: 'Migration',
    title: 'Address, import, invitations and live payment each need their own permission',
    owner: 'IT reviewer',
    requirements: ['MIG-04', 'OPS-06'],
    steps: ['Ask for each step while items are open', 'Sign one, and ask for the others'],
    expected:
      'Each is a No-go until its own items are met and its own paper is signed. No program does any of them',
    observed: 'All four are a No-go today',
    tests: [
      [
        'scripts/rehearse-cutover.ts',
        'the check says no: a rehearsal is not the move, and the checklist is open',
      ],
      [unit('cutover'), 'has nothing against it only when everything is there'],
      [unit('cutover'), 'is stopped by *'],
      [
        unit('cutover'),
        'lets a step go on only when its items are met and its own permission is signed',
      ],
      [
        unit('cutover'),
        'claims nothing that the other records do not support, and permits nothing today',
      ],
      [unit('cutover'), 'names everything that has to be confirmed'],
      [unit('cutover'), 'is never carried out by a program'],
    ],
  },
  {
    id: 'UAT-1A-80',
    area: 'Migration',
    title: 'The real move, with signed totals and the old lists locked',
    owner: 'Finance Director',
    requirements: ['MIG-04', 'MIG-06'],
    steps: ['Follow the cutover runbook on the real server'],
    expected:
      'Both directors sign the totals, the old lists refuse a change, and the first group signs in',
    tests: [],
    blocked:
      'Nothing is approved, and there is no server, no real file and no service account (D01, D04, D06, D16 to D21)',
    acts: 'Board, both directors and the IT reviewer',
  },
  {
    id: 'UAT-1A-81',
    area: 'Handover',
    title: 'The guides and the technical papers agree with the portal',
    owner: 'IT reviewer',
    requirements: ['OPS-11'],
    steps: [
      'Compare the words, pages and pictures of each guide with the portal',
      'Follow every link, and compare the list of endpoints and settings with the program',
    ],
    expected: 'Each guide names real buttons and exactly the pages of its reader. No link is dead',
    observed: 'They agreed. Whether people manage with them alone is case UAT-1A-65',
    tests: [
      [unit('guides'), '* prints in bold only words that the portal shows'],
      [unit('guides'), '* lists exactly the pages that its reader can open'],
      [unit('guides'), 'uses every picture once, and has a file and words for each'],
      [unit('guides'), '* has no dead link'],
      [unit('guides'), 'describe every endpoint, and none that is gone'],
      [unit('guides'), 'give the state of every feature that can be switched'],
      [unit('guides'), 'name an owner for every measure, and invent no starting figure'],
    ],
  },
  {
    id: 'UAT-1A-82',
    area: 'Release',
    title: 'The final comparison with the proposal claims nothing that the records do not show',
    owner: 'IT reviewer',
    requirements: ['OPS-08', 'OPS-09'],
    steps: [
      'Give each section and each requirement one result, worked out from the other records',
      'Try to call something delivered without acceptance, a service connected without a test, or something deferred without a decision',
    ],
    expected: 'Each false claim is refused, and ideas for Release 2 count for nothing',
    observed:
      'Each one was refused. The answer of both releases is No-go. The signatures are case UAT-1A-62',
    tests: [
      [
        unit('release-comparison'),
        'gives each requirement one result, and each section of the proposal a place',
      ],
      [
        unit('release-comparison'),
        'calls nothing delivered without acceptance, its decisions and its services',
      ],
      [
        unit('release-comparison'),
        'calls nothing built that the run of the developer did not show',
      ],
      [
        unit('release-comparison'),
        'calls a service connected only with a day, a proof and its decision',
      ],
      [unit('release-comparison'), 'defers nothing without a written decision'],
      [
        unit('release-comparison'),
        'keeps Release 2 out of the requirements, the cases and the comparison',
      ],
      [unit('release-comparison'), 'put every item and every signature under a condition'],
      [
        unit('release-comparison'),
        'name a person, a permission and a reason to stop for each step of the launch',
      ],
      [unit('release-comparison'), '* has no dead link and does not claim that all is finished'],
    ],
  },
  {
    id: 'UAT-1A-83',
    area: 'Joining',
    title: 'The way in: apply from the first page, and follow the application',
    owner: 'Membership Director',
    requirements: ['MEM-01', 'MEM-03', 'SEC-01', 'UX-01', 'UX-04'],
    steps: [
      'Start from the sign-in page, give a name and an email address, and choose a password with the emailed link',
      'Fill in the five steps, leave, return and send',
      'Read the page of the application before and after somebody in Membership takes it',
    ],
    expected:
      'The application, the billing and the membership are shown apart. "Under review" appears only once somebody has begun, without a name',
    observed: 'As expected. The page leads to Support, whose address is not confirmed',
    pictures: [
      'p30a-sign-in-phone',
      'p30a-sign-in-desktop',
      'p30a-wizard-phone',
      'p30a-wizard-desktop',
      'p30a-applicant-dashboard-phone',
      'p30a-applicant-dashboard-desktop',
      'p30a-director-approval-phone',
      'p30a-director-approval-desktop',
    ],
    tests: [
      [
        e2e('entry'),
        'Apply for Membership stands in the menu, on the home page and beside the sign-in form',
      ],
      [
        e2e('application'),
        'a person applies on a phone: starts, leaves, resumes, sends once and follows it',
      ],
      [e2e('review'), 'Membership asks, the applicant replies, and only the Director approves'],
      [
        data('applications'),
        'needs a name, and lets nobody rename an account that is in use or was invited',
      ],
      [data('applications'), 'keeps a draft from before the step was split in two'],
      [
        unit('application-fields'),
        'are asked in order, and a step without required answers still has to be seen',
      ],
    ],
  },
  {
    id: 'UAT-1A-84',
    area: 'Joining',
    title: 'An existing member asks for an account',
    owner: 'Membership Director',
    requirements: ['MIG-04', 'MEM-05', 'MEM-08', 'SEC-01', 'SEC-02'],
    steps: [
      'Ask for an account with and without a record, confirm with the emailed link, and compare what the page says',
      'As the Director, look at the records that share a detail and invite the member',
      'Try the same as another role, for your own request, and while invitations are closed',
    ],
    expected:
      'The page says the same to everybody. No record is joined by itself. The account changes neither the membership nor what is owed',
    observed: 'As expected. The Chapter ID, the period and the invoices stayed as they were',
    pictures: ['p30a-account-request'],
    tests: [
      [
        e2e('activation'),
        'an existing member asks for an account, Membership invites them, and they claim their record',
      ],
      [
        e2e('activation'),
        'requests for an account are closed with the invitations, and hidden from other roles',
      ],
      [
        data('account-requests'),
        'says the same whatever is true, and tells only the owner of the address',
      ],
      [
        data('account-requests'),
        'is open to nobody outside Membership, and closing it only to the Director',
      ],
      [
        data('account-requests'),
        'shows the records that share a detail, and joins nothing by itself',
      ],
      [
        data('account-requests'),
        'ends in an invitation that changes neither the membership nor what is owed',
      ],
      [
        data('account-requests'),
        'never lets an unconfirmed request, or an account in use, skip the second person',
      ],
    ],
  },
  {
    id: 'UAT-1A-85',
    area: 'Operations',
    title: 'A practice copy on a server is closed to the public and writes to its testers only',
    owner: 'IT reviewer',
    requirements: ['OPS-01', 'OPS-05', 'SEC-01', 'SEC-04'],
    steps: [
      'Open pages and addresses of the copy without its password, and with a wrong one',
      'Set up the first two officers, follow the emailed link and sign in',
      'Ask for an account with an address that is not on the list of testers',
      'Use the same settings for production',
    ],
    expected:
      'Nobody gets in without the password. Every page says that it is a practice copy. Only testers get an email, each message once. Production refuses the settings',
    observed:
      'As expected, on one computer with a pretend email service. No server, address or email account exists',
    tests: [
      ['scripts/rehearse-staging.ts', 'without the password of the site staging does not start'],
      ['scripts/rehearse-staging.ts', 'without the password nobody sees a page or an address'],
      [
        'scripts/rehearse-staging.ts',
        'the health address answers a watcher outside, and says nothing else',
      ],
      [
        'scripts/rehearse-staging.ts',
        'with it each page says that it is a practice copy with draft rules',
      ],
      ['scripts/rehearse-staging.ts', 'the first two officers get their email, each once'],
      [
        'scripts/rehearse-staging.ts',
        'it comes from the practice copy, with an address of this staging',
      ],
      [
        'scripts/rehearse-staging.ts',
        'somebody who is not a tester gets the same answer and no email',
      ],
      [
        'scripts/rehearse-staging.ts',
        'a message whose answer was lost is tried again, and does not go twice',
      ],
      [
        'scripts/rehearse-staging.ts',
        'the President follows the link, chooses a password, adds a code and opens Staff access',
      ],
      ['scripts/rehearse-staging.ts', 'events and applications are open for a test'],
      ['scripts/rehearse-staging.ts', 'the same settings in production are refused, each by name'],
      [
        'scripts/rehearse-staging.ts',
        'no address, name, password or key is in what the programs wrote',
      ],
      [unit('staging'), '*'],
      [unit('operations'), 'let visitors reach the portal only through the server in front'],
      [unit('operations'), 'keep addresses, sign-ins and links out of the log'],
      [unit('operations'), 'give the key and the login of the owner to the backup only'],
      [
        unit('operations'),
        'start only what a build makes, never as the administrator, and again after a fault',
      ],
      [unit('operations'), 'back up every night and look every five minutes'],
      [data('messages'), 'leaves out everybody who is not a tester, on staging'],
    ],
  },
  {
    id: 'UAT-1A-86',
    area: 'Experience',
    title: 'The sign-in page, on a computer, a tablet and a phone',
    owner: 'Board delegate',
    requirements: ['UX-01', 'SEC-01'],
    steps: [
      'Open the sign-in page at nine sizes, from 1920 to 320 pixels wide',
      'Use the keyboard only, and look at the password before sending it',
      'Sign in, and choose a new password',
    ],
    expected:
      'The photograph fills its half under a shade of 70 percent. The words stay clear. On a phone the parts stand below each other, and the ways to join and to activate stay visible',
    observed: 'As expected. Nobody of ICF Nigeria has judged the look yet',
    pictures: ['p30b-sign-in-phone', 'p30b-sign-in-tablet', 'p30b-sign-in-desktop'],
    tests: [
      [
        e2e('support'),
        'the photograph fills its half of the sign-in page under a shade of 70 percent',
      ],
      [
        e2e('support'),
        'the password can be looked at, and the keyboard is easy to see on the photograph',
      ],
      [e2e('account'), 'a forgotten password is replaced by email link, once'],
      [unit('design'), '*'],
    ],
  },
  {
    id: 'UAT-1A-87',
    area: 'Experience',
    title: 'Help without signing in, and a question to support',
    owner: 'Membership Director',
    requirements: ['OPS-11', 'UX-01'],
    steps: [
      'Open Support from the footer of several pages, and read an answer',
      'Send a question with a wrong address, then with a right one',
      'Send too many, one from another site, and one while no address is set',
    ],
    expected:
      'Support gets one email with the question and its reference. Nobody else gets anything. A question that was not taken is never called sent. The portal then erases the words',
    observed:
      'As expected, with an invented mailbox. The real address and hours are not confirmed (D20)',
    pictures: ['p30b-support-phone', 'p30b-support-desktop', 'p30b-support-sent'],
    tests: [
      [
        e2e('support'),
        'the footer leads to three pages that need no sign-in, from every part of the portal',
      ],
      [e2e('support'), 'Support answers questions by keyboard, and sends a question once'],
      [e2e('support'), 'without a mailbox Support has answers and no form'],
      [data('support'), '*'],
      [unit('public-pages'), 'name buttons and pages by the words that the portal really shows'],
    ],
  },
  {
    id: 'UAT-1A-88',
    area: 'Privacy',
    title: 'The terms and the privacy policy are drafts until ICF Nigeria approves them',
    owner: 'Privacy lead',
    requirements: ['SEC-08'],
    steps: [
      'Open both pages without signing in, and use their list of sections',
      'Look for a promise that nobody decided',
      'Open both with the settings of production',
    ],
    expected:
      'Both say that they are drafts and mark what is open. Production shows no draft words',
    observed: 'As expected. No legal adviser and no privacy lead has read them',
    pictures: [
      'p30b-terms-and-conditions-phone',
      'p30b-terms-and-conditions-desktop',
      'p30b-privacy-phone',
      'p30b-privacy-desktop',
    ],
    tests: [
      [
        e2e('support'),
        'the terms and the privacy policy say that they are drafts, and are easy to move through',
      ],
      [unit('public-pages'), 'are not approved by anybody yet'],
      [unit('public-pages'), '* never shows draft words in production'],
      [unit('public-pages'), 'promise nothing that nobody decided'],
    ],
  },
  ...cases1B,
];

/** Found while the suite was made or run. A row is never removed: the fix is added to it. */
export const defects: Defect[] = [
  {
    id: 'DEF-24-01',
    case: 'UAT-1A-19',
    severity: 'Blocking',
    owner: 'Developer',
    found: 'While the January step was built, before the first full run',
    problem:
      'A register without any unmatched money could never be approved: an empty Unmatched sheet did not count as agreeing with a stated total of nothing',
    fix: 'A stated total of 0 rows and 0.00 now agrees with an empty sheet. Covered by tests/integration/register.test.ts',
  },
  {
    id: 'DEF-24-02',
    case: 'UAT-1A-20',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First full run',
    problem:
      'Two test files used the same membership years, so their invented fees overlapped and two tests stopped early. The portal was right to refuse the overlap',
    fix: 'Each file has years of its own now',
  },
  {
    id: 'DEF-24-03',
    case: 'UAT-1A-14',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First full run',
    problem:
      'The page test took the new January register page for a home page of its own, and expected another start page for two roles. The portal opened the right one',
    fix: 'The test now reads which pages are home pages from the list of pages',
  },
  {
    id: 'DEF-24-04',
    case: 'UAT-1A-14',
    severity: 'Minor',
    owner: 'Developer',
    found: 'Second full run',
    problem:
      'The test that asks for every record as every role ran past its limit of 5 seconds, because the other tests leave many records. Nothing was opened to the wrong person',
    fix: 'The test may take 30 seconds. What it checks is the same',
  },
  {
    id: 'DEF-25-01',
    case: 'UAT-1A-26',
    severity: 'Blocking',
    owner: 'Developer',
    found: 'In the recovery rehearsal of P25, while the database was switched off',
    problem:
      'When a database query failed, the server wrote the query with its values to its log. A value can be an email address or a name. Only invented people were involved',
    fix: 'Errors are written by their kind, code and place only. Covered by tests/unit/safe-console.test.ts and by the rehearsal',
  },
  {
    id: 'DEF-25-02',
    case: 'UAT-1A-25',
    severity: 'Major',
    owner: 'Developer',
    found: 'Known since P18, corrected in P25',
    problem: 'Anyone could send refused payment notices without limit, which could fill the log',
    fix: 'An address must wait after 20 refused notices in a minute. Covered by tests/integration/posting.test.ts',
  },
  {
    id: 'DEF-25-03',
    case: 'UAT-1A-26',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First run of the new security tests',
    problem:
      'An address with a zero character caused a server error, and strange text in the address of a file could enter the audit history',
    fix: 'Such an address is refused, and the history keeps only what is shaped like an ID',
  },
  {
    id: 'DEF-25-04',
    case: 'UAT-1A-27',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First run of the slow connection test',
    problem:
      'After a correct password the Sign in button looked ready again for some seconds while the next page was loading, so people could press it twice',
    fix: 'The button says "Please wait" until the next page is there',
  },
  {
    id: 'DEF-25-05',
    case: 'UAT-1A-27',
    severity: 'Minor',
    owner: 'Developer',
    found: 'Accessibility scan of every page in P25',
    problem:
      'A page that was not found inside the signed-in area had two main regions, one inside the other, which confuses screen readers',
    fix: 'It has a message of its own inside the frame. Covered by tests/e2e/usability.spec.ts',
  },
  {
    id: 'DEF-35-15',
    case: 'UAT-1A-27',
    severity: 'Minor',
    owner: 'Developer',
    found: 'Review of every page in P35, where it is P35-15',
    problem: 'On phones a few buttons in lists sit on the left instead of under their text',
    fix: null,
  },
  {
    id: 'DEF-36-01',
    case: 'UAT-1A-61',
    severity: 'Minor',
    owner: 'Developer',
    found: 'When the browser tests first ran on a new database of their own',
    problem:
      'The browser tests could start only on a database that another run had prepared, because the portal looks at its database before it starts. The portal was right to refuse an empty one',
    fix: 'The run prepares its new databases before anything starts',
  },
  {
    id: 'DEF-36-02',
    case: 'UAT-1A-61',
    severity: 'Major',
    owner: 'Developer',
    found: 'First try of the run of P36, which was stopped and not recorded',
    problem:
      'When the set-up of the database tests failed, no test was reported at all, so the script had no failure to record. The cases would have said "Not run" without the reason',
    fix: 'A part that reports no test, or ends with an error of its own, is a failure with its message',
  },
  {
    id: 'DEF-36-03',
    case: 'UAT-1A-57',
    severity: 'Major',
    owner: 'Developer',
    found: 'First complete run of P36',
    problem:
      'The restore rehearsals reported that a restored database differed from the original. It did not: tables, records and rules were the same. The check sorted the rules before it took out the brackets that the database writes differently after a restore, so the same rules came in another order',
    fix: 'The check sorts them after that. Its strictness is the same: each rule and record is still compared',
  },
  {
    id: 'DEF-36-04',
    case: 'UAT-1A-27',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First complete run of P36',
    problem:
      'A test measured the Board overview before its totals had arrived. Here it failed, but a test that measures an unfinished page can also pass without proof',
    fix: 'Every test of screen size and keyboard order now waits until the whole page is there',
  },
  {
    id: 'DEF-36-05',
    case: 'UAT-1A-61',
    severity: 'Major',
    owner: 'Developer',
    found: 'First complete run of P36',
    problem:
      'That failed test was listed, but no case named it, so the case about usability still said "Passed"',
    fix: 'The case names it, and a failed test that no failed case shows now counts as blocking',
  },
  {
    id: 'DEF-36-06',
    case: 'UAT-1A-27',
    severity: 'Major',
    owner: 'Developer',
    found: 'Second complete run of P36, in the engine of Safari',
    problem:
      'After a decision, the message at the top of the page waited two seconds for the page to be redrawn. A slower device needed about six, so the item disappeared and nothing said what had happened',
    fix: 'The message waits until the page is redrawn, however long that takes. The test now holds the page back for more than four seconds',
  },
  {
    id: 'DEF-36-07',
    case: 'UAT-1A-61',
    severity: 'Major',
    owner: 'Developer',
    found: 'Second complete run of P36',
    problem:
      'The register did not count that failure as blocking, because an older minor defect about something else was open for the same case',
    fix: 'Only a defect that is written down as the reason of the failure can rate it',
  },
  {
    id: 'DEF-37-01',
    case: 'UAT-1A-42',
    severity: 'Minor',
    owner: 'Developer',
    found: 'Tests of the settings for a server, in P37',
    problem:
      'A database address that is empty or cannot be read stopped the start with "Invalid URL" only. It did not name the setting, and the error carried the address itself',
    fix: 'The setting is named, without its value. Covered by tests/unit/operations.test.ts',
  },
  {
    id: 'DEF-37-02',
    case: 'UAT-1A-71',
    severity: 'Major',
    owner: 'Developer',
    found: 'First rehearsal of the alerts, in P37',
    problem:
      'The new monitor did not count errors that the web framework writes in its own form, so a failing database led to no alert about errors',
    fix: 'Both forms are counted. The rehearsal causes it with a database that is switched off',
  },
  {
    id: 'DEF-37-03',
    case: 'UAT-1A-70',
    severity: 'Major',
    owner: 'Developer',
    found: 'After the first complete run of P37, when the tests of the backup followed others',
    problem:
      'One record whose file has a name that storage cannot have made the whole backup fail, so nobody would have had one',
    fix: 'That file is counted as missing, the rest is kept, and the alert says so. When storage itself does not answer, the backup still fails',
  },
  {
    id: 'DEF-38-01',
    case: 'UAT-1A-06',
    severity: 'Minor',
    owner: 'Developer',
    found: 'First complete run of P38',
    problem:
      'Two tests of renewals each chose a year by chance out of the same 14. When both chose one year, the database refused a second set of approved dues, as it should, and the test failed',
    fix: 'Each test has years of its own. The rule of the database and the checks did not change',
  },
  {
    id: 'DEF-38-02',
    case: 'UAT-1A-77',
    severity: 'Major',
    owner: 'Developer',
    found: 'Reading the code for the plan of P38',
    problem:
      'A Membership Director could invite a person to a record at any time, also before the totals of a move were signed. The runbook alone forbade it',
    fix: 'Invitations are closed unless a setting opens them, and staging and production refuse that setting for now',
  },
  {
    id: 'DEF-39-01',
    case: 'UAT-1A-16',
    severity: 'Major',
    owner: 'Product lead',
    found: 'While the member guide was written, in P39',
    problem:
      'A member who switched on two-step verification and lost both the phone and the backup codes stays locked out. The reset with two approvals is offered for staff and Board accounts only. Since 26 December 2026 the sign-in page sends members to Membership. The product lead decided that nothing else changes, so Membership can answer but cannot reset',
    fix: null,
  },
  {
    id: 'DEF-39-02',
    case: 'UAT-1A-70',
    severity: 'Major',
    owner: 'Product lead',
    found: 'When the staging guide was practised in a clean copy, in P39',
    problem:
      'While no storage service is connected, which is so on every server today, the backup command stops with "unexpected" and saves nothing, not even the records. The rehearsals used the settings of the development computer',
    fix: 'Without a storage service the records are backed up. Files that they name are counted as missing, which ends the command with an error and tells the monitor',
  },
  {
    id: 'DEF-39-03',
    case: 'UAT-1B-12',
    severity: 'Minor',
    owner: 'Developer',
    found: 'In a picture of the Board guide, in P39',
    problem:
      'On "Minutes and decisions" the button breaks the word "Download" over two lines on a screen of middle width',
    fix: null,
  },
  {
    id: 'DEF-S1-01',
    case: 'UAT-1A-85',
    severity: 'Minor',
    owner: 'Developer',
    found: 'While the email service was connected, in S1',
    problem:
      'The link to confirm a new address was made again at every attempt to send it. If the answer to the first attempt was lost but the email arrived, its link no longer worked',
    fix: 'The link is the same at every attempt. Covered by tests/integration/handovers.test.ts',
  },
];
