import { buttonClass } from '@/ui/button';
import type { WordsOf } from '../pages/registry';
import { RichText } from '../pages/rich-text';
import { Photo } from './photo';
import { impact } from './words';

/** What coaching does: a dark band, a photograph that leaves the page on the right, and three areas in one row below. */
export function Impact({ words }: { words: WordsOf<'home'> }) {
  const { id, label, link, more } = impact;
  const areas = [
    [words.area1Name, words.area1Words],
    [words.area2Name, words.area2Words],
    [words.area3Name, words.area3Words],
  ];
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="on-ink bg-ink text-white print:bg-white print:text-black"
    >
      <div className="grid lg:grid-cols-2">
        <div className="px-gutter py-16 md:py-24 lg:self-center lg:py-28 lg:pr-20 lg:pl-half">
          <p className="text-cyan text-sm font-semibold tracking-widest uppercase">{label}</p>
          <h2
            id={`${id}-heading`}
            className="font-display mt-5 text-4xl leading-none font-black tracking-tight md:text-5xl xl:text-6xl"
          >
            {words.impactHeading}
          </h2>
          <p className="mt-8 text-xl leading-relaxed text-pretty">{words.impactLead}</p>
          <RichText doc={words.impactText} className="mt-5 max-w-prose text-pretty" onInk />
        </div>
        <Photo
          file="listening"
          widths={[780, 1570]}
          height={1100}
          alt="Two people in conversation across a table, one listening closely"
          sizes="(min-width: 1024px) max(50vw, 1000px), 100vw"
          className="aspect-[3/2] lg:aspect-auto lg:h-full lg:min-h-[36rem] lg:object-[28%_50%]"
        />
      </div>
      <div className="px-gutter mx-auto max-w-7xl pb-16 md:pb-20 lg:pb-24">
        {/* The lines start at the photograph. A phone has no room for three columns, so there they lie between the areas. */}
        <ul className="divide-cyan/50 max-md:divide-y md:grid md:grid-cols-3 md:divide-x">
          {areas.map(([name, text], index) => (
            <li key={index} className="py-7 md:px-6 md:py-8 md:first:pl-0 md:last:pr-0 lg:px-10">
              <h3 className="font-display text-lg leading-snug font-bold">{name}</h3>
              <p className="mt-2 text-pretty">{text}</p>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 md:mt-10">
          <a href={link.href} className={buttonClass('onInk')}>
            {link.label}
          </a>
          <a href={more.href} className={`${buttonClass('quietOnInk')} max-sm:px-0`}>
            {more.label}
          </a>
        </div>
      </div>
    </section>
  );
}
