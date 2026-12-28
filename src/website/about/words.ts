/**
 * The words of the page about ICF Nigeria. Facts on the chapter come from icfnigeria.org, read on 28 December 2026.
 * Facts on ICF come from coachingfederation.org: its history, Code of Ethics and pages on credentials. Vision and
 * mission are quoted as the chapter publishes them.
 */
/** Used until others are published: see `src/website/pages/registry.ts`. */
export const about = {
  who: {
    heading: 'Who we are',
    lead: 'ICF Nigeria is the Nigerian Charter Chapter of the International Coaching Federation. We are a community of coaches who live and work in Nigeria, or whose work and lives are connected to it.',
    text: [
      'Some of our members are taking their first steps in coaching. Others have coached leaders and organisations for decades. What brings them together is a wish to do this work well, and to keep getting better at it alongside people who understand it.',
      'The chapter marked its tenth anniversary during International Coaching Week in May 2025.',
    ],
    more: { label: 'Read about the anniversary', href: '/news-and-articles/icw-2025' },
  },
  statements: [
    ['Our vision', 'A world where coaching is integral to transforming societies.'],
    ['Our mission', 'We advance coaching excellence, impact, and value worldwide.'],
  ],
  purpose: {
    heading: 'What we are here for',
    text: 'Coaching asks a great deal of the people who practise it. We give coaches a place to learn, to be supported and to be held to account, so that the people they work with are well served.',
  },
  offers: {
    heading: 'What the chapter offers',
    items: [
      [
        'Professional development',
        'Workshops, seminars, webinars and conferences that deepen the skills and knowledge of coaches at every stage.',
      ],
      [
        'Networking',
        'Ways to meet other coaches in Nigeria, across Africa and in ICF chapters elsewhere, and to exchange ideas with them.',
      ],
      [
        'Mentorship',
        'Experienced coaches who offer guidance and encouragement to those still building their practice.',
      ],
      [
        'Accountability partnerships',
        'Pairs of coaches who help each other stay focused on what they set out to do.',
      ],
      [
        'Peer coaching circles',
        'Twos and threes who practise together, give each other feedback and grow as coaches.',
      ],
    ],
  },
  global: {
    heading: 'Part of a global profession',
    text: [
      'The International Coaching Federation, known as ICF, was founded in 1995 and has members in more than 100 countries. It publishes the core competencies and the Code of Ethics that professional coaches work by, and it awards three credentials: Associate Certified Coach (ACC), Professional Certified Coach (PCC) and Master Certified Coach (MCC).',
      'ICF Nigeria brings that global standard home. The two memberships are separate: you join and renew ICF Global membership with ICF itself, and chapter membership with us.',
    ],
    more: { label: 'Visit the ICF website', href: 'https://coachingfederation.org/about/' },
  },
  ethics: {
    heading: 'Coaching ethics',
    text: 'Trust is the foundation of every coaching relationship. ICF members commit to the ICF Code of Ethics, which rests on four core values.',
    values: ['Professionalism', 'Collaboration', 'Humanity', 'Equity'],
    more: {
      label: 'Read the ICF Code of Ethics (PDF)',
      href: 'https://coachingfederation.org/wp-content/uploads/2025/03/icf-ethics-code-of-ethics-2025.pdf',
    },
  },
  value: {
    heading: 'Why coaches join',
    text: 'Coaching can be solitary work. Membership puts you among colleagues who will challenge your thinking, share what they have learnt and celebrate your progress. It also gives you a part in shaping how coaching is understood in Nigeria.',
  },
} as const;
