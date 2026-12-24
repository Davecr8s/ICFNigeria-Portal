import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Shell } from '@/ui/shell';

export default function HomePage() {
  return (
    <Shell>
      <div className="grid justify-items-start gap-6">
        <h1 className="font-display max-w-3xl text-4xl leading-none font-black tracking-tight md:text-6xl">
          Connect with your coaching community.
        </h1>
        <p className="max-w-xl text-lg">
          The member portal is being built. Joining, renewals and events will open here once they
          are ready.
        </p>
        <Link href="/sign-in" className={buttonClass()}>
          Sign in
        </Link>
      </div>
    </Shell>
  );
}
