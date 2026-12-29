import type { LegalSection } from '../legal';

/**
 * Draft for the privacy lead (D21). Each statement about the portal was checked against what is built. Update it, and
 * docs/privacy.md, when the portal starts to hold something new. Nothing here claims that a law is met.
 */
export const privacy: LegalSection[] = [
  {
    title: 'Introduction',
    parts: [
      'This page is about personal data in the ICF Nigeria Membership Portal. It is written with the Nigeria Data Protection Act 2023 in mind. A qualified adviser has not confirmed it yet.',
      'It does not cover ICF Global, or the WhatsApp groups and other websites that are outside the portal.',
    ],
  },
  {
    title: 'Organisation and data controller information',
    parts: [
      'We expect ICF Nigeria to be the data controller: the one who decides why and how your data is used.',
      {
        open: 'The full legal name and address of the controller, its registration with the Nigeria Data Protection Commission if needed, and its data protection officer if one is needed (D21).',
      },
    ],
  },
  {
    title: 'Personal information collected',
    parts: [
      'The portal holds what you enter, and what it needs to keep your account safe:',
      {
        list: [
          'Account: your name, email address and a scrambled form of your password. We cannot read the password.',
          'Sign-in: when you signed in, your network address and your browser. If you set up two-step verification, also its secret, which is encrypted.',
          'Contact and profile: phone, city or town and country. A birthday, photo, biography, coaching niche and LinkedIn address only if you add them.',
          'Messages: which messages the portal sent you, and whether you read them in the portal.',
          'Support: what you write in the form on the Support page. The portal erases it once the email to the support team has been sent.',
          'Enquiries: what you write in the form on the Contact page of the website: your name, email address, message and, if you give it, telephone number. It is erased here at the latest when ICF Nigeria marks it as answered.',
          'Privacy requests: what you asked for and what was answered.',
        ],
      },
      'The portal has no question about health, religion, ethnic origin or politics. Please leave such details out of documents and messages.',
    ],
  },
  {
    title: 'Professional and membership information',
    parts: [
      {
        list: [
          'Your application: your answers, declarations and documents, the questions and replies, and the decision with its reason.',
          'Your membership: Chapter ID, tier, status and dates, and the history of changes.',
          'Your professional details: your ICF credential and the evidence for it.',
          'Records from before the portal, once ICF Nigeria moves them here.',
        ],
      },
    ],
  },
  {
    title: 'ICF Global membership verification',
    parts: [
      'You can enter your ICF Global ID. The Membership team compares it with reports from ICF Global. These hold names, email addresses, IDs, credentials and dates. The portal is not connected to the systems of ICF Global, and sends nothing there by itself.',
      {
        open: 'The agreement with ICF Global, and what the Membership team may ask it about a person (D04, D21).',
      },
    ],
  },
  {
    title: 'Payment and transaction information',
    parts: [
      'The portal keeps invoices, payments, receipts, refunds and references, and who paid. If somebody else pays for you, it keeps their name and email address too. For bank transfers, Finance also works with lines of the bank statement, which can name the payer.',
      'The portal never receives or stores card numbers. You enter them with the payment provider.',
      { open: 'The payment provider (D09), and how long the law requires accounts to be kept.' },
    ],
  },
  {
    title: 'Event registration and attendance information',
    parts: [
      'For an event, the portal keeps your registration, and when you joined and left as the meeting report shows it. Guests without an account give their name and email address.',
      { open: 'How long the details of guests and of attendance are kept (D12, D21).' },
    ],
  },
  {
    title: 'Certificate records',
    parts: [
      'A certificate holds your name, the event, its date and a number. You can open it when you are signed in. At ICF Nigeria, only people who prepare or approve certificates can. There is no public page where others can look up a certificate. A withdrawn certificate stays in the records with the reason.',
    ],
  },
  {
    title: 'Purposes and lawful bases for processing',
    parts: [
      'Each use of your data needs a purpose and a lawful basis. These are suggestions for the privacy lead, not decisions:',
      {
        list: [
          'Your application, membership and account: a contract with you, or steps you asked for before one.',
          'Dues, receipts and accounts: a contract, and legal duties about accounts.',
          'Showing you in the member directory: your consent.',
          'Security, records of who did what, and minutes: a legitimate interest or a legal duty.',
          'News that you can choose to get: your consent. The portal sends none today.',
        ],
      },
      { open: 'The purpose and lawful basis for every kind of data (D21).' },
    ],
  },
  {
    title: 'Cookies and necessary technologies',
    parts: [
      'The portal sets only the cookies that it needs to sign you in and keep you signed in. A session ends after 20 minutes without activity, and after 8 hours at most.',
      'There are no cookies for advertising. The portal loads nothing from social networks.',
      'ICF Nigeria may count how often each public page of the website is opened: by day, by phone or computer, and by whether the visit came from a search engine, a social network, another website or directly. The count uses no cookies. It keeps no name and no network address, so it cannot tell one visitor from another.',
      'The Contact page of the website shows a map from Google. When the map loads, Google receives your network address and details of your browser, and may set cookies of its own.',
    ],
  },
  {
    title: 'Third-party service providers',
    parts: [
      'ICF Nigeria has not chosen the companies that will run the portal for members, so none is named here as final. No real member data may go to a company before it is approved.',
      {
        list: [
          'Hosting and database: not chosen (D17).',
          'Email: not chosen. Resend is prepared for a practice copy only (D18).',
          'File storage and the check for harmful files: not chosen (D19).',
          'Online payment: Paystack is prepared for tests, and no account is connected (D09).',
          'Online events: Zoom is planned, and not connected (D13).',
          'Map on the Contact page of the website: Google.',
        ],
      },
      { open: 'The final list, with what each company does and where.' },
    ],
  },
  {
    title: 'Data sharing and international transfers',
    parts: [
      'Inside ICF Nigeria, each officer sees only what the role needs. Membership sees applications and records, Finance sees payments, Education sees events, and the Board sees totals. The portal does not sell data and has no feature that shares it for advertising.',
      'Some companies that could be chosen work outside Nigeria. Resend, for example, keeps the text of emails for 30 days in the United States.',
      {
        open: 'Which data leaves Nigeria, to which country, and the legal ground for it (D17, D18, D21).',
      },
    ],
  },
  {
    title: 'Data storage and retention',
    parts: [
      'ICF Nigeria has not decided how long each kind of data is kept. Until it has, the portal deletes no member, payment or certificate records on a schedule.',
      'Backups hold a copy of the records, so something that was deleted can remain in them for a time.',
      { open: 'A period for each kind of data, and for backups (D21).' },
    ],
  },
  {
    title: 'Data security',
    parts: [
      'These measures are built into the portal:',
      {
        list: [
          'Access is checked on the server for each page, record and file.',
          'Two-step verification is required for officers and Board members, and open to everybody.',
          'Access changes and important approvals need a second person.',
          'Important actions are recorded with the person, time and reason.',
          'Backups are encrypted.',
        ],
      },
      'No system is completely safe. An independent specialist has not tested the portal yet.',
      { open: 'Who tells you, and the Commission, about a data breach (D20, D21).' },
    ],
  },
  {
    title: 'Member directory and profile visibility',
    parts: [
      'You are hidden in the member directory until you choose to appear. You decide which contact details other members see. Only current members can open the directory. Your birthday, Chapter ID, payments and documents are never shown in it.',
      { open: 'Which details the directory may show, and the words of the consent (D05, D21).' },
    ],
  },
  {
    title: 'Individual privacy rights',
    parts: [
      'The Nigeria Data Protection Act 2023 gives you rights over your data. You can ask:',
      {
        list: [
          'whether ICF Nigeria holds data about you, and for a copy;',
          'for a correction or deletion;',
          'to limit how your data is used, or to object to it;',
          'to take back a consent that you gave.',
        ],
      },
      'Some rights have limits, for example when the law requires a record to be kept.',
    ],
  },
  {
    title: 'Data correction and deletion requests',
    parts: [
      'Sign in and open “Your privacy”. There you can ask for a correction, a copy, a deletion or a limit, and follow the answer. A person decides. You change your contact details, photo and directory choices yourself, at once.',
      {
        open: 'The number of days for an answer, and how guests without an account can ask (D21).',
      },
    ],
  },
  {
    title: 'Privacy complaints',
    parts: [
      'You can complain to the Nigeria Data Protection Commission. You do not have to ask ICF Nigeria first.',
      { open: 'Who at ICF Nigeria deals with a complaint about privacy.' },
    ],
  },
  {
    title: 'Policy updates',
    parts: [
      'Once this policy is approved, this page shows its version and date.',
      { open: 'How members are told about an important change.' },
    ],
  },
  {
    title: 'Privacy contact information',
    parts: [
      {
        open: 'The name or role of the privacy lead, with an address that people can write to (D21).',
      },
    ],
  },
];
