import Link from 'next/link';
import { connection } from 'next/server';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import { HeroSlider } from '@/website/hero/hero-slider';
import { heroSlides } from '@/website/hero/slides';
import { Impact } from '@/website/home/impact';
import { Introduction } from '@/website/home/introduction';
import { eventsLink } from '../events/events-link';
import { HeroPhotos } from '../hero-photos';
import { joinLink } from '../join/join-link';
import { JoiningSteps } from '../joining-steps';

export default async function HomePage() {
  await connection();
  const env = getEnv();
  const apply = joinLink(env);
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
      <Introduction />
      <Impact />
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
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <HeroPhotos />
          </div>
        </div>
        <section id="how-to-join" className="pt-section">
          <h2 className="text-title">How to join</h2>
          {!apply && <p className="mt-3">These steps apply once applications open.</p>}
          <JoiningSteps />
          {apply && (
            <a href={apply} className={`${buttonClass()} mt-8`}>
              Apply for Membership
            </a>
          )}
        </section>
      </div>
    </>
  );
}
