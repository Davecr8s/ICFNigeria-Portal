import { buttonClass } from '@/ui/button';
import type { WordsOf } from '../pages/registry';
import { RichText } from '../pages/rich-text';
import { Photo } from './photo';
import { introduction } from './words';

/** Who ICF Nigeria is: a tall photograph that carries the name of the section, beside the text with its headline. */
export function Introduction({ words }: { words: WordsOf<'home'> }) {
  const { id, link } = introduction;
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="px-gutter mx-auto w-full max-w-7xl py-8 md:py-12 lg:py-16 print:p-0"
    >
      <div className="grid gap-10 md:grid-cols-[5fr_6fr] md:items-center md:gap-12 lg:grid-cols-[5fr_7fr] lg:gap-24">
        <div className="relative">
          <p className="bg-indigo-dark absolute top-0 left-0 px-4 py-2.5 text-xs font-semibold tracking-wide text-white uppercase xl:text-sm xl:tracking-widest">
            {words.welcomeLabel}
          </p>
          <Photo
            file="conversation"
            widths={[720, 960]}
            height={1200}
            alt="Two people laughing together over coffee"
            sizes="(min-width: 1280px) 460px, (min-width: 768px) 40vw, calc(100vw - 2.5rem)"
            className="aspect-[4/5]"
          />
        </div>
        <div className="max-w-prose">
          {/* Half the size of a headline on this page, but never smaller than the text around it. */}
          <h2
            id={`${id}-heading`}
            className="font-display text-[max(1.5rem,calc(var(--text-display)*0.5))] leading-tight font-black tracking-tight"
          >
            {words.welcomeHeading}
          </h2>
          <p className="text-ink mt-5 text-xl leading-relaxed text-pretty lg:text-2xl lg:leading-normal">
            {words.welcomeLead}
          </p>
          <RichText doc={words.welcomeText} className="mt-4 text-pretty lg:text-lg" />
          <a href={link.href} className={`${buttonClass()} mt-8 lg:mt-10`}>
            {link.label}
          </a>
        </div>
      </div>
    </section>
  );
}
