import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { invitationsOpen } from '@/modules/identity';
import { PageState } from '@/ui/page-state';
import { ChapterNote } from '../chapter-note';
import { WebsiteFrame } from '@/website/frame';
import { PrivacyNote } from '../privacy-note';
import { ActivateForm } from './activate-form';

export const metadata: Metadata = { title: 'Activate your account' };

const link = 'text-indigo inline-block py-1 font-semibold underline';

export default async function ActivatePage() {
  await connection();
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Activate your account</h1>
        {invitationsOpen() ? (
          <>
            <p>
              For people who are already members of ICF Nigeria and have never used this portal.
              Membership checks each request by hand, then emails you an invitation.
            </p>
            <p>
              This does not change your membership or what you owe. For your privacy, this page
              cannot tell you whether we hold a record for you.
            </p>
            <PrivacyNote />
            <ActivateForm />
          </>
        ) : (
          <PageState kind="notOpen" title="Accounts for existing members are not open yet">
            ICF Nigeria is still moving its member records to this portal.
          </PageState>
        )}
        <ul className="border-line border-t pt-4">
          <li>
            Already have a password?{' '}
            <Link href="/sign-in" className={link}>
              Sign in
            </Link>
          </li>
          <li>
            Not a member yet?{' '}
            <Link href="/join" className={link}>
              Apply for Membership
            </Link>
          </li>
        </ul>
        <ChapterNote />
      </div>
    </WebsiteFrame>
  );
}
