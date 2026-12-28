/**
 * The words of the two sections below the slides, from the brief of W05. Search finds them too. They promise nothing in
 * figures: a number, a quote or an accreditation needs a source and somebody at ICF Nigeria who confirms it.
 */
export const introduction = {
  id: 'about-icf-nigeria',
  label: 'Welcome to ICF Nigeria Chapter',
  heading: 'A coaching community that empowers you to thrive',
  text: [
    'At ICF Nigeria Charter Chapter, we bring coaches together to learn, connect and grow. Through professional development, meaningful relationships and a shared commitment to coaching excellence, we create an environment where coaches can thrive personally and professionally.',
    'Whether you are beginning your coaching journey or building on years of experience, there is an opportunity to grow alongside a community that understands your ambition.',
  ],
  link: { label: 'Discover ICF Nigeria', href: '/about' },
} as const;

export const impact = {
  id: 'our-impact',
  label: 'Our Impact',
  heading: 'Experience Coaching for Yourself',
  text: [
    'A powerful conversation can change the way you see a challenge, make a decision or approach your future.',
    'Across businesses, relationships and individual lives, professional coaching helps people discover new possibilities, build confidence and turn their intentions into meaningful action.',
  ],
  areas: [
    [
      'Personal Growth',
      'Gain clarity, strengthen self-awareness and take purposeful steps towards your goals.',
    ],
    [
      'Leadership Development',
      'Build confidence, develop stronger relationships and lead with greater intention.',
    ],
    [
      'Organisational Performance',
      'Support more effective communication, collaboration and professional development.',
    ],
  ],
  link: { label: 'Explore Our Coaching Community', href: '/membership-directory' },
  more: { label: 'Learn More About Coaching', href: '/faqs' },
} as const;
