import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { accessTo } from '@/app/routes';
import { getActor } from '@/platform/auth/access';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { WebsiteFrame } from '@/website/frame';
import { SignInForm } from '../sign-in/sign-in-form';
import { SignOutButton } from '../sign-out-button';

export const metadata: Metadata = { title: 'Administrator sign in' };

/** The same secure sign-in as everywhere, for administrators. It grants nothing: the dashboard checks for itself. */
export default async function AdminPage() {
  const actor = await getActor();
  // The dashboard also explains what is missing, such as two-step verification.
  if (actor && accessTo('/admin/dashboard').some((one) => decide(actor, one) !== 'denied'))
    redirect('/admin/dashboard');
  return (
    <WebsiteFrame admin={{}} footer="small">
      <div className="border-line mx-auto grid w-full max-w-lg gap-6 border bg-white p-6 md:p-10">
        <div className="grid gap-2">
          <h1 className="text-title">Administrator sign in</h1>
          <p>
            {actor
              ? 'You are signed in with an account that is not an administrator. Sign out first, then use the administrator account.'
              : 'Only for administrators of ICF Nigeria.'}
          </p>
        </div>
        {actor ? (
          <div className="flex flex-wrap gap-3">
            <SignOutButton to="/admin" />
            <a href="/go" className={buttonClass('quiet')}>
              Go to your own area
            </a>
          </div>
        ) : (
          <SignInForm admin />
        )}
      </div>
    </WebsiteFrame>
  );
}
