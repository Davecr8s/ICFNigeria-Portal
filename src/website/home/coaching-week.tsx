import { buttonClass } from '@/ui/button';
import type { WordsOf } from '../pages/registry';
import { Picture } from '../picture';
import { coachingWeek } from './coaching-week-words';

type Words = WordsOf<'coachingWeek'>;
const longDay = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

/** The confirmed day and place, or nothing once they are taken away. */
export function CoachingWeekDay({ words, className }: { words: Words; className: string }) {
  const { conferenceName, conferenceDay, conferencePlace } = words;
  if (!conferenceName || !conferenceDay) return null;
  return (
    <p className={className}>
      {conferenceName}:{' '}
      <time dateTime={conferenceDay}>{longDay.format(new Date(conferenceDay))}</time>
      <span className="sr-only">, </span>
      <span className="block">{conferencePlace}</span>
    </p>
  );
}

export function CoachingWeek({ words }: { words: Words }) {
  const { heading, link, picture } = coachingWeek;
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
        <p className="mt-5 max-w-prose text-lg text-pretty">{words.text}</p>
        <CoachingWeekDay words={words} className="mt-5 text-lg font-semibold" />
        <a href={link.href} className={`${buttonClass('onInk')} mt-7 max-w-full wrap-anywhere`}>
          {link.label}
        </a>
      </div>
    </section>
  );
}
