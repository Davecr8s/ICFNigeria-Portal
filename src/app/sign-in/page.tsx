import type { Metadata } from 'next';
import Link from 'next/link';
import { idleMinutes, longestSessionHours } from '@/platform/auth/session-rules';
import { getEnv } from '@/platform/config/env';
import { buttonClass } from '@/ui/button';
import { Alert } from '@/ui/status';
import { ChapterNote } from '../chapter-note';
import { joinLink } from '../join/join-link';
import { WebsiteFrame } from '@/website/frame';
import { returnTo } from './return-to';
import { SignInForm } from './sign-in-form';
import { SignInPhoto } from './sign-in-photo';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ ended?: string; next?: string | string[] }>;
}) {
  const { ended, next } = await searchParams;
  const apply = joinLink(getEnv());
  return (
    <WebsiteFrame edgeToEdge portal footer="sign-in">
      <div className="grid flex-1 lg:grid-cols-2">
        <div className="on-ink bg-graphite px-gutter py-section lg:pl-half relative isolate grid items-center justify-items-center text-white lg:justify-items-start">
          <SignInPhoto />
          <div className="grid w-full max-w-md gap-6">
            <div className="grid gap-3">
              <h1 className="font-display text-4xl font-black tracking-tight md:text-5xl">
                Welcome back
              </h1>
              <p>Sign in to your ICF Nigeria account.</p>
            </div>
            {ended && (
              <Alert tone="info" title="You have been signed out">
                This happens after {idleMinutes} minutes without activity, after{' '}
                {longestSessionHours} hours, or when your access changes.
              </Alert>
            )}
            <SignInForm next={returnTo(next)} />
            <ChapterNote onInk />
          </div>
        </div>
        <div className="bg-graphite px-gutter py-section lg:pr-half grid items-center justify-items-center lg:justify-items-end">
          <section
            aria-labelledby="new-here"
            className="on-ink bg-indigo-dark grid w-full max-w-lg justify-items-start gap-4 p-6 text-white md:p-8"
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
      </div>
    </WebsiteFrame>
  );
}
