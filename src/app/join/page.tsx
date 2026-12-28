import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { applicationsOpen } from '@/modules/membership';
import { PageState } from '@/ui/page-state';
import { ChapterNote } from '../chapter-note';
import { JoiningSteps } from '../joining-steps';
import { WebsiteFrame } from '@/website/frame';
import { PrivacyNote } from '../privacy-note';
import { JoinForm } from './join-form';

export const metadata: Metadata = { title: 'Apply for Membership' };

export default async function JoinPage() {
  await connection();
  return (
    <WebsiteFrame footer="small">
      <h1 className="text-title mb-6">Apply for Membership</h1>
      {applicationsOpen() ? (
        <div className="grid max-w-md gap-6">
          <p>
            Start with your name and email. We email you a link to choose a password. You then fill
            in five short steps, and can stop and come back at any time.
          </p>
          <PrivacyNote />
          <JoinForm />
          <p>
            Already started?{' '}
            <Link href="/sign-in" className="text-indigo inline-block py-1 font-semibold underline">
              Sign in to continue
            </Link>
          </p>
          <p>
            Already a member but new to the portal?{' '}
            <Link
              href="/activate"
              className="text-indigo inline-block py-1 font-semibold underline"
            >
              Activate your account
            </Link>
          </p>
          <ChapterNote />
        </div>
      ) : (
        <PageState kind="notOpen" title="Applications are not open here yet">
          No application can be sent through the portal for now.
        </PageState>
      )}
      <h2 className="text-heading mt-12">How it {applicationsOpen() ? 'works' : 'will work'}</h2>
      <JoiningSteps />
    </WebsiteFrame>
  );
}
