import { joinLink } from '@/app/join/join-link';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { about } from '@/website/about/words';
import { Photo } from '@/website/home/photo';
import { publishedNews } from '@/website/lists/published';
import { howToJoin } from '@/website/menu';
import { articlePath } from '@/website/news/paths';
import { PublicPageHero } from '@/website/page-hero';
import { publishedWords } from '@/website/pages/published';
import { RichText } from '@/website/pages/rich-text';

export const generateMetadata = async () => ({
  title: 'About ICF Nigeria',
  description: (await publishedWords('about')).whoLead,
});

const wide = 'px-gutter mx-auto w-full max-w-7xl';
const title = 'font-display text-3xl leading-tight font-black tracking-tight md:text-4xl';
const link =
  'text-indigo hover:text-indigo-dark inline-block py-2 font-semibold underline underline-offset-4';

export default async function Page() {
  const { who, statements, global, ethics } = about;
  const words = await publishedWords('about');
  // The article can be taken off the website.
  const more = (await publishedNews(getEnv())).some((one) => articlePath(one) === who.more.href);
  const offers = ([1, 2, 3, 4, 5] as const)
    .map((number) => [words[`offer${number}Name`], words[`offer${number}Words`]] as const)
    .filter(([name]) => name);
  return (
    <>
      <PublicPageHero title="About ICF Nigeria" photo="community" />
      <section
        aria-labelledby="who"
        className={`${wide} py-section grid gap-10 md:grid-cols-[7fr_5fr] md:items-center md:gap-14 lg:gap-24`}
      >
        <div>
          <h2 id="who" className={title}>
            {words.whoHeading}
          </h2>
          <p className="text-ink mt-5 text-xl leading-relaxed text-pretty lg:text-2xl lg:leading-normal">
            {words.whoLead}
          </p>
          <RichText doc={words.whoText} className="mt-4 max-w-prose text-pretty" />
          {words.whoMore && more && (
            <a href={who.more.href} className={`${link} mt-2`}>
              {words.whoMore}
            </a>
          )}
          <div className="mt-6">
            <a href="/leadership" className={buttonClass()}>
              Meet Our Leadership
            </a>
          </div>
        </div>
        <Photo
          file="listening"
          widths={[780, 1570]}
          height={1047}
          alt="A person listening closely in conversation"
          sizes="(min-width: 1280px) 460px, (min-width: 768px) 40vw, calc(100vw - 2.5rem)"
          className="aspect-[4/3]"
        />
      </section>

      <section
        aria-label="Vision and mission"
        className="on-ink bg-indigo-dark text-white print:bg-white print:text-black"
      >
        <dl className={`${wide} grid gap-10 py-14 md:grid-cols-2 md:gap-16 md:py-20`}>
          {[
            [statements[0][0], words.vision],
            [statements[1][0], words.mission],
          ].map(([name, text]) => (
            <div key={name}>
              <dt className="font-semibold">{name}</dt>
              <dd className="font-display mt-3 text-3xl leading-tight font-bold text-balance lg:text-4xl">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="offers"
        className={`${wide} py-section grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-24`}
      >
        <div>
          <h2 className={title}>{words.purposeHeading}</h2>
          <RichText
            doc={words.purposeText}
            className="mt-5 max-w-prose text-lg leading-relaxed text-pretty"
          />
        </div>
        <div>
          <h2 id="offers" className="text-title">
            {words.offersHeading}
          </h2>
          <dl className="divide-line border-line mt-5 divide-y border-y">
            {offers.map(([name, text]) => (
              <div key={name} className="grid gap-x-8 gap-y-1 py-5 sm:grid-cols-[13rem_1fr]">
                <dt className="text-ink font-bold">{name}</dt>
                <dd className="text-pretty">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="website-portal">
        <div className={`${wide} py-section grid gap-12 lg:grid-cols-2 lg:gap-24`}>
          <section aria-labelledby="global">
            <h2 id="global" className={title}>
              {words.globalHeading}
            </h2>
            <RichText doc={words.globalText} className="mt-4 max-w-prose text-pretty" />
            <a href={global.more.href} className={`${link} mt-2`}>
              {global.more.label}
            </a>
          </section>
          <section aria-labelledby="ethics">
            <h2 id="ethics" className={title}>
              {words.ethicsHeading}
            </h2>
            <RichText doc={words.ethicsText} className="mt-4 max-w-prose text-pretty" />
            <ul className="font-display text-ink mt-5 grid gap-1 text-2xl font-bold sm:grid-cols-2">
              {ethics.values.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
            <a href={ethics.more.href} className={`${link} mt-3`}>
              {ethics.more.label}
            </a>
          </section>
        </div>
      </div>

      <section aria-labelledby="value" className={`${wide} py-section`}>
        <h2 id="value" className={title}>
          {words.valueHeading}
        </h2>
        <RichText
          doc={words.valueText}
          className="mt-4 max-w-prose text-lg leading-relaxed text-pretty"
        />
        <div className="mt-8 flex flex-wrap gap-4">
          <a href={joinLink(getEnv()) ?? '/join'} className={buttonClass()}>
            Apply for Membership
          </a>
          <a href={howToJoin} className={buttonClass('secondary')}>
            Explore Membership
          </a>
        </div>
      </section>
    </>
  );
}
