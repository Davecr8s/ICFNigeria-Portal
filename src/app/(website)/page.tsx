import Link from 'next/link';
import { connection } from 'next/server';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import { HeroSlider } from '@/website/hero/hero-slider';
import { heroSlides } from '@/website/hero/slides';
import { CoachingWeek } from '@/website/home/coaching-week';
import { Impact } from '@/website/home/impact';
import { Introduction } from '@/website/home/introduction';
import { Journey, journey } from '@/website/home/journey';
import { publishedArticles } from '@/website/news/articles';
import { LatestNews } from '@/website/news/latest';
import { publishedWords } from '@/website/pages/published';
import { OurPartners } from '@/website/partners/our-partners';
import { shownPartners } from '@/website/partners/partners';
import { eventsLink } from '../events/events-link';
import { HeroPhotos } from '../hero-photos';
import { joinLink } from '../join/join-link';
import { JoiningSteps } from '../joining-steps';

export default async function HomePage() {
  await connection();
  const env = getEnv();
  const apply = joinLink(env);
  const articles = publishedArticles(env);
  const [words, week] = [await publishedWords('home'), await publishedWords('coachingWeek')];
  const actions = [
    ['Apply for Membership', apply],
    ['Renew', env.RENEW_URL],
    ['Events', eventsLink(env)],
  ] as const;
  return (
    <>
      {/* The slides change, so none of their headings can be the name of the page. */}
      <h1 className="sr-only">ICF Nigeria</h1>
      <HeroSlider slides={heroSlides(env)} />
      <Introduction words={words} />
      <Impact words={words} />
      <div className="website-portal">
        <div className="px-gutter py-section mx-auto w-full max-w-7xl print:p-0">
          <div className="grid lg:grid-cols-[464fr_720fr] lg:grid-rows-[1fr_auto]">
            <h2 className="font-display text-display pb-8 font-black md:pb-12 lg:pr-6">
              Connect with your coaching community.
            </h2>
            <section
              aria-labelledby="membership"
              className="on-ink bg-indigo-dark grid gap-4 p-6 text-white md:p-8"
            >
              <h2 id="membership" className="text-title">
                Your membership
              </h2>
              <Link href="/sign-in" className={buttonClass('onInk')}>
                Sign in
              </Link>
              <ul>
                {actions.map(([label, href]) => (
                  <li key={label} className="border-t border-white/30">
                    {href ? (
                      <a
                        href={href}
                        className="flex min-h-12 items-center justify-between font-semibold hover:underline"
                      >
                        {label}
                        <Icon name="right" />
                      </a>
                    ) : (
                      <p className="flex min-h-12 items-center justify-between gap-4">
                        <span className="font-semibold">{label}</span>
                        <span className="text-sm">Not open yet</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            {/* The address /#how-to-join leads here: the name, the photograph and the steps below it. */}
            <div id="how-to-join" className="relative lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <HeroPhotos />
              <h2
                id="how-to-join-heading"
                className="bg-indigo absolute top-0 right-0 px-4 py-2.5 text-sm font-semibold tracking-wide text-white uppercase sm:px-5 sm:py-3 sm:text-base"
              >
                ICF Portal - How to join
              </h2>
            </div>
          </div>
          <section aria-labelledby="how-to-join-heading" className="website-portal-steps">
            <JoiningSteps />
            {!apply && <p className="mt-6">These steps apply once applications open.</p>}
            {apply && (
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <a href={apply} className={buttonClass()}>
                  Apply for Membership
                </a>
                <p className="text-muted">{journey.note}</p>
              </div>
            )}
          </section>
        </div>
      </div>
      {/* Without published articles the feature has the whole width. */}
      <div
        className={`px-gutter mx-auto grid w-full max-w-7xl grid-cols-1 gap-14 py-14 md:py-20 lg:gap-16 xl:gap-20 ${articles.length ? 'lg:grid-cols-[3fr_2fr]' : ''}`}
      >
        <LatestNews articles={articles} />
        <CoachingWeek words={week} />
      </div>
      <Journey />
      <OurPartners partners={shownPartners(env)} />
    </>
  );
}
