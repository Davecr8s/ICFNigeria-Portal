import type { LegalSection } from '../legal';

/** Draft for ICF Nigeria and its legal advisers. It describes how the portal works and leaves every policy open. */
export const terms: LegalSection[] = [
  {
    title: 'Introduction',
    parts: [
      'These terms are about the ICF Nigeria Membership Portal. You can use it to apply for chapter membership, keep your details up to date, see your invoices and receipts, and take part in events.',
      'ICF Nigeria chapter membership is separate from membership of the International Coaching Federation (“ICF Global”). You hold and renew that with ICF Global, under its own terms.',
      {
        open: 'The full legal name, registration number and address of the organisation that offers the portal.',
      },
    ],
  },
  {
    title: 'Acceptance of terms',
    parts: [
      'Please read these terms before you create an account or send an application. If you do not agree with them, do not use the portal.',
      {
        open: 'How people accept the terms, for example with a tick box, and whether existing members must accept them again. The portal does not record this today.',
      },
    ],
  },
  {
    title: 'Membership eligibility',
    parts: [
      'You can apply without an ICF Global ID. If you say that you hold an ICF credential or an ICF Global membership, you may be asked for a document that shows it.',
      {
        open: 'Who may become a member, the membership tiers, and what each tier needs (D02, D03).',
      },
    ],
  },
  {
    title: 'Account registration',
    parts: [
      'You confirm your email address before your account opens. Use an address that only you can read.',
      {
        list: [
          'Keep your password and codes to yourself. ICF Nigeria never asks for them.',
          'One person uses one account. Do not share it.',
          'You are signed out after 20 minutes without activity.',
          'Tell ICF Nigeria if you think that somebody else has used your account.',
        ],
      },
    ],
  },
  {
    title: 'Accuracy of submitted information',
    parts: [
      'Give information that is true and complete, and send only documents that you may share. You can change your contact details and profile yourself. For your name, credential or ICF Global ID, you ask for a correction and add a document. Your record stays as it is until Membership has checked it.',
      { open: 'What happens when somebody gives false information on purpose (D28).' },
    ],
  },
  {
    title: 'Membership verification and approval',
    parts: [
      'The Membership team reviews each application. They may ask you a question, and you answer in the portal. The Membership Director decides. Nobody decides on their own application.',
      'An approval alone does not make you a member. Membership starts when the application is approved, the payment is confirmed and nothing else is missing.',
      {
        open: 'Whether and when somebody who was declined may apply again, and how to object (D10).',
      },
    ],
  },
  {
    title: 'Membership dues and annual renewals',
    parts: [
      'You see what is due on an invoice in the portal. An invoice is a request for payment. It is not a receipt.',
      'The portal does not renew your membership or charge you by itself. You confirm each renewal.',
      {
        open: 'The amounts, the start and end of the membership year, any extra time to pay, and what happens after that (D02, D03).',
      },
    ],
  },
  {
    title: 'Payment processing',
    parts: [
      'When online payment is open, a payment provider takes the payment on its own page, under its own terms. The portal never sees or stores your card details.',
      'A payment counts once ICF Nigeria has confirmed it with the provider or found it at the bank. A page that says you have paid is not enough. You then find a receipt in the portal.',
      { open: 'The payment provider, the ways to pay, and who pays any charges (D09).' },
    ],
  },
  {
    title: 'Refund and cancellation policies',
    parts: [
      'There is no approved refund or cancellation policy yet, so these terms promise none and exclude none. Your rights under the law stay as they are.',
      {
        open: 'When dues are refunded, how to ask, how long it takes, who approves it, and what applies to payments in part, too much or twice (D07).',
      },
    ],
  },
  {
    title: 'Professional conduct',
    parts: [
      'Treat other members, guests and officers with respect, in the portal and at events.',
      {
        open: 'Whether the ICF Code of Ethics is part of these terms, and how ICF Nigeria deals with a complaint.',
      },
    ],
  },
  {
    title: 'Events and professional development',
    parts: [
      'Some events have a limited number of places. If you cannot come, please cancel your place in the portal so that somebody else can have it. Do not pass on joining details: they are for you only.',
      {
        open: 'Rules for cancelled or moved events, for guests, and for recordings (D12, D13).',
      },
    ],
  },
  {
    title: 'Certificates and accreditation',
    parts: [
      'Registering for an event is not enough for a certificate. It depends on your attendance and on the rules of that event. ICF Nigeria can correct or withdraw a certificate that was wrong, and the portal then says so.',
      'A certificate gives continuing education credit only where its own words say so.',
      {
        open: 'The attendance that is needed, who approves certificates, and the words about credit (D11).',
      },
    ],
  },
  {
    title: 'Acceptable use of the portal',
    parts: [
      'You may use the portal for your own membership. You may not:',
      {
        list: [
          'use somebody else’s account, or try to see records that are not yours;',
          'send harmful files, or try to disturb or get around the security of the portal;',
          'collect the details of other members, or use the directory for advertising;',
          'send unlawful, false or offensive content.',
        ],
      },
    ],
  },
  {
    title: 'Intellectual property',
    parts: [
      'The names, logos, texts and documents in the portal belong to ICF Nigeria, ICF Global or others who gave their permission. You may use documents for members yourself, but not publish or sell them without permission.',
      'What you send in stays yours. ICF Nigeria uses it to run your membership and, if you choose to appear there, to show your entry in the member directory.',
      { open: 'The exact licence for documents, certificates and the ICF marks.' },
    ],
  },
  {
    title: 'Account suspension and termination',
    parts: [
      'The portal can block sign-in for a short time after several wrong passwords. That is for security and says nothing about your membership.',
      {
        open: 'Who may suspend or close a membership or an account, for what reasons, with what notice, and how to appeal (D28).',
      },
    ],
  },
  {
    title: 'Limitation of liability',
    parts: [
      'This section needs a legal adviser. Nothing in this draft limits anybody’s liability.',
      {
        open: 'What ICF Nigeria is and is not responsible for, as far as Nigerian law allows.',
      },
    ],
  },
  {
    title: 'Changes to the terms',
    parts: [
      'Once these terms are approved, this page shows the version and its date.',
      { open: 'Who approves a change, and how and how early members are told.' },
    ],
  },
  {
    title: 'Governing law',
    parts: [
      {
        open: 'The law that applies and how a disagreement is settled. ICF Nigeria’s legal advisers must confirm both.',
      },
    ],
  },
  {
    title: 'Contact information',
    parts: [
      'For help with the portal, open the Support page from the bottom of any page.',
      { open: 'The postal address, email address and hours of ICF Nigeria (D20).' },
    ],
  },
];
