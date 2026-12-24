import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Shell } from '@/ui/shell';
import { HeroPhotos } from './hero-photos';

export default function HomePage() {
  return (
    <Shell>
      <div className="grid lg:grid-cols-[464fr_720fr] lg:grid-rows-[1fr_auto]">
        <h1 className="font-display text-display pb-8 font-black md:pb-12 lg:pr-6">
          Connect with your coaching community.
        </h1>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <HeroPhotos />
        </div>
        <section className="on-ink bg-indigo-dark flex flex-col items-start gap-4 p-6 text-white md:p-8">
          <h2 className="text-title">Your membership, in one place</h2>
          <p>Joining, renewals and events will open here once they are ready.</p>
          <Link href="/sign-in" className={buttonClass('onInk')}>
            Sign in
          </Link>
        </section>
      </div>
    </Shell>
  );
}
