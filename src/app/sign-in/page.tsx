import type { Metadata } from 'next';
import Link from 'next/link';
import { idleMinutes, longestSessionHours } from '@/platform/auth/session-rules';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { Alert } from '@/ui/status';
import { ChapterNote } from '../chapter-note';
import { joinLink } from '../join/join-link';
import { PageShell } from '../page-shell';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ ended?: string }>;
}) {
  const { ended } = await searchParams;
  const apply = joinLink(getEnv());
  return (
    <PageShell>
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        <div className="grid max-w-md gap-6">
          <h1 className="text-title">Sign in</h1>
          {ended && (
            <Alert tone="info" title="You have been signed out">
              This happens after {idleMinutes} minutes without activity, after {longestSessionHours}{' '}
              hours, or when your access changes.
            </Alert>
          )}
          <SignInForm />
          <ChapterNote />
        </div>
        <section
          aria-labelledby="new-here"
          className="on-ink bg-indigo-dark grid justify-items-start gap-4 p-6 text-white md:p-8"
        >
          <h2 id="new-here" className="text-title">
            New to ICF Nigeria?
          </h2>
          {apply ? (
            <>
              <p className="max-w-prose">
                Apply online. The Membership team reviews every application, and you can follow
                yours here.
              </p>
              <a href={apply} className={buttonClass('onInk')}>
                Apply for Membership
              </a>
            </>
          ) : (
            <p className="flex w-full flex-wrap justify-between gap-x-4 border-t border-white/30 pt-3">
              <span className="font-semibold">Apply for Membership</span>
              <span className="text-sm">Not open yet</span>
            </p>
          )}
          <p className="w-full border-t border-white/30 pt-4">
            Already a member but new to the portal?{' '}
            <Link href="/activate" className="inline-block py-2 font-semibold underline">
              Activate your account.
            </Link>
          </p>
        </section>
      </div>
    </PageShell>
  );
}
