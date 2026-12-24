import Link from 'next/link';
import { connection } from 'next/server';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import { HeroPhotos } from './hero-photos';
import { PageShell } from './page-shell';

const steps = [
  ['Apply', 'Send your details and supporting documents.'],
  ['Review', 'The Membership team checks your application and may ask for more.'],
  ['Pay', 'If you are approved, you receive an invoice. Membership follows confirmed payment.'],
] as const;

export default async function HomePage() {
  await connection();
  const env = getEnv();
  const actions = [
    ['Join', env.JOIN_URL],
    ['Renew', env.RENEW_URL],
    ['Events', env.EVENTS_URL],
  ] as const;
  return (
    <PageShell>
      <div className="grid lg:grid-cols-[464fr_720fr] lg:grid-rows-[1fr_auto]">
        <h1 className="font-display text-display pb-8 font-black md:pb-12 lg:pr-6">
          Connect with your coaching community.
        </h1>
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
        {!env.JOIN_URL && <p className="mt-3">These steps apply once applications open.</p>}
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title} className="border-indigo border-t-4 pt-4">
              <h3 className="text-heading">
                {index + 1}. {title}
              </h3>
              <p className="mt-2 max-w-prose">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </PageShell>
  );
}
