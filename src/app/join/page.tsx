import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { applicationsOpen } from '@/modules/membership';
import { PageState } from '@/ui/page-state';
import { JoiningSteps } from '../joining-steps';
import { PageShell } from '../page-shell';
import { PrivacyNote } from '../privacy-note';
import { JoinForm } from './join-form';

export const metadata: Metadata = { title: 'Join' };

export default async function JoinPage() {
  await connection();
  return (
    <PageShell>
      <h1 className="text-title mb-6">Join ICF Nigeria</h1>
      {applicationsOpen() ? (
        <div className="grid max-w-md gap-6">
          <p>
            Start with your email. You then choose a password and fill in four short steps. You can
            stop and come back at any time.
          </p>
          <PrivacyNote />
          <JoinForm />
          <p>
            Already started?{' '}
            <Link href="/sign-in" className="text-indigo inline-block py-1 font-semibold underline">
              Sign in to continue
            </Link>
          </p>
        </div>
      ) : (
        <PageState kind="notOpen" title="Applications are not open here yet">
          No application can be sent through the portal for now.
        </PageState>
      )}
      <h2 className="text-heading mt-12">How it {applicationsOpen() ? 'works' : 'will work'}</h2>
      <JoiningSteps />
    </PageShell>
  );
}
