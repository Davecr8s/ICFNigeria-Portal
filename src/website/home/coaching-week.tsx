import { buttonClass } from '@/ui/button';
import { Picture } from '../picture';

/**
 * The feature on International Coaching Week. For a new campaign change the words, the picture or the link here: it may
 * lead to a public event instead. Dates, places and speakers enter only once ICF Nigeria has confirmed them.
 * The day and the place of 2027 were confirmed on 28 December 2026.
 */
export const coachingWeek = {
  heading: 'International Coaching Week',
  text: 'Celebrating the power of professional coaching and the possibilities it creates for individuals, organisations and communities.',
  when: {
    name: 'Conference',
    day: '2027-05-11',
    dayText: '11 May 2027',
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

/** The confirmed day and place. */
export function CoachingWeekDay({ className }: { className: string }) {
  const { name, day, dayText, place } = coachingWeek.when;
  return (
    <p className={className}>
      {name}: <time dateTime={day}>{dayText}</time>
      <span className="sr-only">, </span>
      <span className="block">{place}</span>
    </p>
  );
}

export function CoachingWeek() {
  const { heading, text, link, picture } = coachingWeek;
  return (
    <section
      id="international-coaching-week"
      aria-labelledby="coaching-week-heading"
      className="on-ink bg-indigo flex flex-col text-white [&>picture]:contents print:bg-white print:text-black"
    >
      <Picture
        {...picture}
        sizes="(min-width: 1280px) 460px, (min-width: 1024px) 38vw, 100vw"
        className="aspect-[3/2] object-cover object-[50%_20%] lg:aspect-auto lg:min-h-80 lg:flex-1"
      />
      <div className="p-6 sm:p-10 lg:p-8 xl:p-10">
        <h2
          id="coaching-week-heading"
          className="font-display text-4xl leading-none font-black tracking-tight text-balance md:text-5xl lg:text-4xl xl:text-5xl"
        >
          {heading}
        </h2>
        <p className="mt-5 max-w-prose text-lg text-pretty">{text}</p>
        <CoachingWeekDay className="mt-5 text-lg font-semibold" />
        <a href={link.href} className={`${buttonClass('onInk')} mt-7 max-w-full wrap-anywhere`}>
          {link.label}
        </a>
      </div>
    </section>
  );
}
