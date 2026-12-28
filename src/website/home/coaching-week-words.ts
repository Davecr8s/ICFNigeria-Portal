/**
 * The feature on International Coaching Week. The words are the ones until others are published. For a new campaign
 * change the picture or the link here: it may lead to a public event instead. Dates, places and speakers enter only once
 * ICF Nigeria has confirmed them. The day and the place of 2027 were confirmed on 28 December 2026.
 */
export const coachingWeek = {
  heading: 'International Coaching Week',
  text: 'Celebrating the power of professional coaching and the possibilities it creates for individuals, organisations and communities.',
  when: {
    name: 'Conference',
    day: '2027-05-11',
    place: 'Eko Convention Center',
  },
  link: { label: 'Explore International Coaching Week', href: '/international-coaching-week' },
  picture: {
    path: '/images/coaching-week/community',
    width: 1280,
    height: 1067,
    // Generated: never call these people members, leaders or guests of an event.
    alt: 'Four people laughing together at a social event',
  },
  /** On its own page, until there is more to announce. */
  news: 'The programme will be published here once ICF Nigeria has confirmed it.',
};
