import { eventsLink } from '@/app/events/events-link';
import { joinLink } from '@/app/join/join-link';
import type { Env } from '@/platform/config/env';
import { howToJoin } from '../menu';

export type Slide = {
  /** The start of the file names in `public/hero/website`. */
  photo: string;
  /** Describes the scene. The people are generated: never name them, or call them members or leaders. */
  alt: string;
  /** Two lines on a wide screen. */
  heading: [string, string];
  copy: string;
  link: { label: string; href: string };
};

/** The words are those of the brief of W04. An address that ICF Nigeria set for joining or events goes first. */
export const heroSlides = (
  env: Pick<Env, 'JOIN_URL' | 'APPLICATIONS_MODE' | 'EVENTS_URL' | 'EVENTS_MODE'>,
): Slide[] => [
  {
    photo: 'networking',
    alt: 'Three people talking over coffee at a reception',
    heading: ['Empowering Coaches.', 'Transforming Lives.'],
    copy: 'Discover a professional community committed to advancing coaching excellence across Nigeria.',
    link: { label: 'Discover ICF Nigeria', href: '/about' },
  },
  {
    photo: 'coaching',
    alt: 'Two people in conversation across a table, one listening closely',
    heading: ['Great Coaching Starts', 'With Connection.'],
    copy: 'Connect with fellow coaches, share experiences and build meaningful professional relationships.',
    link: { label: 'Become a Member', href: howToJoin },
  },
  {
    photo: 'development',
    alt: 'A woman leading a discussion with five people around a table',
    heading: ['Learn More.', 'Grow Further.'],
    copy: 'Explore opportunities to deepen your practice and develop your professional coaching skills.',
    link: { label: 'Explore Events', href: eventsLink(env) ?? '/events' },
  },
  {
    photo: 'leadership',
    alt: 'Five people in discussion around a boardroom table',
    heading: ['Leadership That', 'Inspires Change.'],
    copy: 'Meet the people supporting the growth and development of the coaching community in Nigeria.',
    link: { label: 'Meet Our Leadership', href: '/leadership' },
  },
  {
    photo: 'community',
    alt: 'Four people laughing together at a social event',
    heading: ['Find Your Coaching', 'Community.'],
    copy: 'Take the next step in your coaching journey with ICF Nigeria Charter Chapter.',
    link: { label: 'Apply for Membership', href: joinLink(env) ?? '/join' },
  },
];
