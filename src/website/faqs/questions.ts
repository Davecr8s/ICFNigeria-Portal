import { howToJoin } from '../menu';

export type Question = {
  question: string;
  answer: string[];
  link?: { label: string; href: string };
};
export type QuestionGroup = { id: string; title: string; questions: Question[] };

/**
 * What visitors ask. Answers on coaching and credentials follow coachingfederation.org. Answers on joining, paying and
 * the portal say what the portal does today: change them together with `src/app/support/answers.ts`. Amounts, dates and
 * conditions that ICF Nigeria has not decided are not given.
 */
export const questionGroups: QuestionGroup[] = [
  {
    id: 'understanding-coaching',
    title: 'Understanding coaching',
    questions: [
      {
        question: 'What is professional coaching?',
        answer: [
          'ICF defines coaching as partnering with clients in a thought-provoking and creative process that inspires them to maximise their personal and professional potential.',
          'In practice it is a series of focused conversations. You bring what matters to you, and the coach helps you see it clearly, choose a direction and act on it.',
        ],
      },
      {
        question: 'What kinds of coaching are there?',
        answer: [
          'Many. Among the best known are life, career, business, executive, leadership, team, health and relationship coaching. The setting differs, but the skills and the ethics of a professional coach stay the same.',
        ],
      },
      {
        question: 'How is coaching different from therapy, consulting or mentoring?',
        answer: [
          'A coach does not diagnose or treat, and does not work through past harm as a therapist may. Coaching looks forward, to a goal that you set.',
          'A consultant usually brings the answer, and a mentor shares their own experience. A coach asks, listens and challenges, so that you find an answer that is your own.',
        ],
      },
      {
        question: 'What should I consider when I choose a coach?',
        answer: [
          'Ask about training, credentials and experience with people in your situation, and which code of ethics the coach follows. Then have a first conversation. You should feel both at ease and usefully challenged.',
        ],
        link: { label: 'Find out more at ICF', href: 'https://coachingfederation.org' },
      },
    ],
  },
  {
    id: 'about-icf-nigeria',
    title: 'About ICF Nigeria',
    questions: [
      {
        question: 'What is ICF Nigeria?',
        answer: [
          'The Nigerian Charter Chapter of the International Coaching Federation. It brings together coaches who live and work in Nigeria, or who are connected to it.',
        ],
        link: { label: 'About ICF Nigeria', href: '/about' },
      },
      {
        question: 'What does the chapter do?',
        answer: [
          'It organises workshops, webinars and conferences, brings coaches together for networking, mentorship and peer coaching, and celebrates International Coaching Week every year. It also publishes Impact Magazine.',
        ],
        link: { label: 'International Coaching Week', href: '/international-coaching-week' },
      },
    ],
  },
  {
    id: 'credentials',
    title: 'Professional coaching credentials',
    questions: [
      {
        question: 'Which credentials does ICF award?',
        answer: [
          'Three: Associate Certified Coach (ACC), Professional Certified Coach (PCC) and Master Certified Coach (MCC). Each asks for more training and more coaching experience than the one before.',
        ],
        link: {
          label: 'Compare the credentials at ICF',
          href: 'https://coachingfederation.org/credentialing/icf-credentials-overview/compare-credentials/',
        },
      },
      {
        question: 'Does ICF Nigeria award credentials?',
        answer: [
          'No. You apply to ICF for a credential, and ICF decides. Being a member of the chapter is not a credential either.',
        ],
      },
      {
        question: 'Do I have to renew a credential?',
        answer: [
          'Yes, with ICF, every three years. ICF asks for continuing education, and its rules can change, so please check them on its website.',
        ],
        link: {
          label: 'Renewing a credential at ICF',
          href: 'https://coachingfederation.org/credentialing/renew-your-credential/',
        },
      },
      {
        question: 'Which code of ethics do coaches follow?',
        answer: [
          'Members follow the ICF Code of Ethics. It covers matters such as confidentiality, conflicts of interest and honest claims about training and experience.',
        ],
        link: {
          label: 'Read the ICF Code of Ethics (PDF)',
          href: 'https://coachingfederation.org/wp-content/uploads/2025/03/icf-ethics-code-of-ethics-2025.pdf',
        },
      },
    ],
  },
  {
    id: 'eligibility',
    title: 'Membership eligibility',
    questions: [
      {
        question: 'Who can apply?',
        answer: [
          'Coaches who live in Nigeria or are connected to it can send an application. The Membership team looks at each one and may ask for more before a decision.',
        ],
        link: { label: 'How to join', href: howToJoin },
      },
      {
        question: 'Do I need a credential to apply?',
        answer: [
          'No. The form asks which ICF credential you hold, and “none” is an answer. If you do hold one, add a document that shows it.',
        ],
      },
    ],
  },
  {
    id: 'icf-global',
    title: 'ICF Global membership',
    questions: [
      {
        question: 'Do I need an ICF Global ID?',
        answer: [
          'No. You can apply without one. If you are a member of ICF Global, enter your ID in the application and add a document that shows your membership.',
        ],
      },
      {
        question: 'How do I join or renew with ICF Global?',
        answer: [
          'On the website of ICF. ICF Nigeria does not take payments for ICF Global membership.',
        ],
        link: { label: 'Visit ICF', href: 'https://coachingfederation.org' },
      },
    ],
  },
  {
    id: 'chapter-membership',
    title: 'Chapter membership',
    questions: [
      {
        question: 'What does membership of the chapter give me?',
        answer: [
          'A community of coaches in Nigeria, events for members and, in the portal, your own profile, invoices and receipts, event places and certificates. You can also appear in the member directory if you choose to.',
        ],
      },
      {
        question: 'Is it the same as ICF Global membership?',
        answer: [
          'No. They are two memberships, with separate applications, payments and renewals.',
        ],
      },
      {
        question: 'Can I see the member directory?',
        answer: [
          'Current members can, after signing in. To protect our members, this website does not show their names.',
        ],
        link: { label: 'About the directory', href: '/membership-directory' },
      },
    ],
  },
  {
    id: 'applications',
    title: 'Applications and approval',
    questions: [
      {
        question: 'How do I apply?',
        answer: [
          'Online, in the portal. Enter your name and email address and open the link you are sent. Choose a password, sign in and fill in the form. You can stop and come back later.',
        ],
        link: { label: 'Apply for Membership', href: '/join' },
      },
      {
        question: 'What happens after I send my application?',
        answer: [
          'The Membership team checks it. If something is missing, they ask you in the portal, where you can also see how far your application is. If you are approved, you receive an invoice.',
        ],
      },
      {
        question: 'When does my membership start?',
        answer: ['Once your payment is confirmed and nothing else is missing.'],
      },
    ],
  },
  {
    id: 'renewals',
    title: 'Annual renewals',
    questions: [
      {
        question: 'How do I renew my chapter membership?',
        answer: [
          'Sign in and open “Renew your membership”. Check your details and confirm your dues. You then receive an invoice. Nothing is renewed or charged by itself.',
        ],
        link: { label: 'Sign In', href: '/sign-in' },
      },
      {
        question: 'Does that renew my ICF Global membership?',
        answer: ['No. You renew that with ICF.'],
      },
    ],
  },
  {
    id: 'payments',
    title: 'Payments',
    questions: [
      {
        question: 'When do I pay?',
        answer: [
          'Only after your application is approved. There is nothing to pay when you apply.',
        ],
      },
      {
        question: 'How much is membership?',
        answer: [
          'Your invoice shows the amount before you pay. We will publish the dues here once ICF Nigeria has confirmed them.',
        ],
      },
      {
        question: 'I have paid. Why is there no receipt yet?',
        answer: [
          'Please do not pay again. A receipt appears once the payment is confirmed. An online payment can take up to an hour, and a bank transfer longer. Never send us your card details.',
        ],
        link: { label: 'Ask Support', href: '/support#payments' },
      },
    ],
  },
  {
    id: 'events',
    title: 'Events',
    questions: [
      {
        question: 'Can I come if I am not a member?',
        answer: [
          'To public events, yes, where the event says so. Open the event and ask for a place. Your place counts once you have used the link that we email you.',
        ],
        link: { label: 'See the events', href: '/events' },
      },
      {
        question: 'Where do I find the link to an online event?',
        answer: [
          'On the page of the event, for people who have a place. For everybody’s safety we never put it on this website or in an email.',
        ],
      },
    ],
  },
  {
    id: 'certificates',
    title: 'Certificates',
    questions: [
      {
        question: 'Do I get a certificate for an event?',
        answer: [
          'If the event offers one, and you attended as its rules ask. Registering is not enough. Members find their certificates in the portal once they are approved.',
        ],
      },
      {
        question: 'Does a certificate count towards my credential?',
        answer: ['Only where the certificate itself says so.'],
      },
    ],
  },
  {
    id: 'portal-access',
    title: 'Portal access',
    questions: [
      {
        question: 'I am already a member. How do I get into the portal?',
        answer: [
          'If you have never used it, choose “Activate your account”. Membership checks your request by hand and then sends you an invitation.',
        ],
        link: { label: 'Activate your account', href: '/activate' },
      },
      {
        question: 'I have forgotten my password.',
        answer: [
          'Choose “Forgotten your password?” on the sign-in page. ICF Nigeria never asks for your password or a code, by email or by phone.',
        ],
        link: { label: 'Go to Sign In', href: '/sign-in' },
      },
      {
        question: 'Who can help me with the portal?',
        answer: [
          'Support answers common questions and takes yours. For anything else, write to us from the Contact page.',
        ],
        link: { label: 'Go to Support', href: '/support' },
      },
    ],
  },
];
