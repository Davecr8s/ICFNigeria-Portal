/** Answers come from what the portal does today. Change them together with docs/guides/member.md. */
export type Answer = {
  question: string;
  answer: string[];
  link?: { label: string; href: string };
};
export type Topic = { id: string; title: string; answers: Answer[] };

export const topics: Topic[] = [
  {
    id: 'registration',
    title: 'Registration and account creation',
    answers: [
      {
        question: 'How do I apply for membership?',
        answer: [
          'Choose “Apply for Membership” and enter your name and email address. You get an email with a link. Choose a password of at least 12 characters, then sign in and fill in the form.',
          'The form has five steps. You can stop with “Save and finish later” and come back.',
        ],
        link: { label: 'Apply for Membership', href: '/join' },
      },
      {
        question: 'The email with the link has not arrived. What can I do?',
        answer: [
          'It can take a few minutes. Look in your spam folder, and check that you typed the address correctly. Then ask again. A link works once and for a limited time.',
        ],
      },
      {
        question: 'Do I need an ICF Global membership?',
        answer: [
          'You can apply without an ICF Global ID. Chapter membership and ICF Global membership are separate. If you say that you hold a credential or an ICF Global membership, add a document that shows it.',
        ],
      },
    ],
  },
  {
    id: 'signing-in',
    title: 'Signing in',
    answers: [
      {
        question: 'Why can I not sign in?',
        answer: [
          'Check your email address and password. “Show” lets you read the password before you send it. After three wrong passwords the account is blocked for 15 minutes. Wait, or choose a new password.',
          'New accounts must confirm the email address first. If yours is not confirmed, you get a new link when you try to sign in.',
        ],
        link: { label: 'Go to Sign In', href: '/sign-in' },
      },
      {
        question: 'Why was I signed out?',
        answer: [
          'For your safety you are signed out after 20 minutes without activity, and after 8 hours at most. A message warns you two minutes before the 20 minutes are over.',
        ],
      },
      {
        question: 'I lost the phone with my codes. How do I get in?',
        answer: [
          'Enter your email and password, then choose “Use a backup code instead”. Each backup code works once.',
          'If you have lost your backup codes too, contact Membership. Officers and Board members ask the President or the Secretary for a reset.',
        ],
      },
    ],
  },
  {
    id: 'forgotten-passwords',
    title: 'Forgotten passwords',
    answers: [
      {
        question: 'How do I choose a new password?',
        answer: [
          'Choose “Forgotten your password?” on the sign-in page and enter your email address. The link in the email works once, for one hour.',
          'ICF Nigeria never asks for your password or a code, by email or by phone.',
        ],
        link: { label: 'Choose a new password', href: '/forgot-password' },
      },
    ],
  },
  {
    id: 'activation',
    title: 'Existing member account activation',
    answers: [
      {
        question: 'I am a member, but I have never used the portal. How do I start?',
        answer: [
          'Choose “Activate your account” and enter your name, your email address and, if you know it, your Chapter ID. Confirm the request with the link in the email. Membership then checks it by hand and sends you an invitation.',
          'This does not change your membership or what you owe.',
        ],
        link: { label: 'Activate your account', href: '/activate' },
      },
      {
        question: 'The portal shows me a record that is not mine.',
        answer: ['Choose “This is not me”. Nothing is lost, and Membership is told.'],
      },
    ],
  },
  {
    id: 'application-status',
    title: 'Membership application status',
    answers: [
      {
        question: 'Where can I see how far my application is?',
        answer: [
          'Sign in and open “Your application”. It shows when you sent it, where it stands, any question from Membership and any invoice. Quote the reference on that page when you ask for help.',
        ],
        link: { label: 'Go to Sign In', href: '/sign-in' },
      },
      {
        question: 'My application is approved. Am I a member now?',
        answer: [
          'Not yet. Your membership starts when your payment is confirmed and nothing else is missing. There is nothing to pay before the approval.',
        ],
      },
    ],
  },
  {
    id: 'verification',
    title: 'Membership verification',
    answers: [
      {
        question: 'How do you check my credential or ICF Global membership?',
        answer: [
          'The Membership team looks at the document you add, and at reports from ICF Global. If something is unclear, they ask you in the portal.',
        ],
      },
      {
        question: 'Does my Chapter ID change?',
        answer: [
          'No. It stays the same for good, also when your credential or your ICF Global membership changes.',
        ],
      },
    ],
  },
  {
    id: 'renewals',
    title: 'Membership renewals',
    answers: [
      {
        question: 'How do I renew?',
        answer: [
          'Sign in and open “Renew your membership”. Check your details and choose “Confirm dues”. You then get an invoice. The portal never renews or charges by itself.',
        ],
      },
      {
        question: 'Does this renew my ICF Global membership?',
        answer: ['No. You renew that with ICF Global.'],
      },
    ],
  },
  {
    id: 'payments',
    title: 'Payments and receipts',
    answers: [
      {
        question: 'I paid, but there is no receipt.',
        answer: [
          'Please do not pay again. An online payment can take up to an hour to be confirmed. Your receipt then appears under “Your receipts”. If it does not, contact support with the payment reference. Never send card details.',
          'A bank transfer takes longer. Finance must first find it at the bank, and two people agree whose it is. Write your invoice number in the description of the transfer.',
        ],
      },
      {
        question: 'Is an invoice a receipt?',
        answer: ['No. An invoice says what is due. A receipt shows a payment that was confirmed.'],
      },
      {
        question: 'Can somebody else pay for me?',
        answer: [
          'Yes. You can name the person or organisation that pays when you start the payment.',
        ],
      },
    ],
  },
  {
    id: 'events',
    title: 'Events and webinars',
    answers: [
      {
        question: 'How do I get a place, and where is the joining link?',
        answer: [
          'Open the event and choose “Register”. The joining details appear on the page of the event for people with a place. They are never in an email.',
        ],
        link: { label: 'See the events', href: '/events' },
      },
      {
        question: 'I cannot come. What should I do?',
        answer: ['Open the event and choose “Cancel my place”, so that somebody else can have it.'],
      },
      {
        question: 'My attendance is wrong.',
        answer: [
          'You find it under “Your past events”. Tell us before the certificates of that event are approved, and name the event and its date.',
        ],
      },
    ],
  },
  {
    id: 'certificates',
    title: 'Certificates',
    answers: [
      {
        question: 'Where is my certificate?',
        answer: [
          'Under “Your certificates”, once it is approved. You get a message then. Registering is not enough: it depends on your attendance and the rules of the event.',
        ],
      },
      {
        question: 'Does a certificate count for CCE credit?',
        answer: ['Only where the words on the certificate say so.'],
      },
    ],
  },
  {
    id: 'profile',
    title: 'Profile updates',
    answers: [
      {
        question: 'How do I change my details?',
        answer: [
          'Open “Your profile”, change your phone, city, photo or biography, and choose “Save your details”.',
          'For your name, credential or ICF Global ID, use “Ask to correct your record” and add a document. Membership checks it first.',
        ],
      },
      {
        question: 'Who can see me in the member directory?',
        answer: [
          'Nobody, until you tick “Show me in the member directory”. Then only current members see what you chose to show.',
        ],
      },
    ],
  },
  {
    id: 'technical',
    title: 'Technical difficulties',
    answers: [
      {
        question: 'A page does not open or looks wrong.',
        answer: [
          'Reload the page, then try a current version of your browser. If it still fails, tell us the page, what you did, the time, and the words of the message.',
        ],
      },
      {
        question: 'A page says “Not open yet”.',
        answer: ['ICF Nigeria opens the portal in steps. That part is not in use yet.'],
      },
      {
        question: 'My document is refused.',
        answer: [
          'The form shows which kinds of file it takes and how large they may be. If the file fits, save it again under another name and try once more.',
        ],
      },
    ],
  },
];
