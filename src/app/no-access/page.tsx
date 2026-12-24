import type { Metadata } from 'next';
import { Message } from '@/ui/shell';
import { PageShell } from '../page-shell';
import Link from 'next/link';
import { getActor } from '@/platform/auth/access';
import { buttonClass } from '@/ui/button';
import { SignOutButton } from '../sign-out-button';

export const metadata: Metadata = { title: 'No access' };

export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const needsMfa = (await searchParams).reason === 'mfa';
  const enabled = needsMfa && (await getActor())?.mfaEnabled;
  return (
    <PageShell actions={<SignOutButton />}>
      <Message title={needsMfa ? 'Two-step verification needed' : 'You do not have access'}>
        <p>
          {needsMfa
            ? enabled
              ? 'This browser signed in before two-step verification was on. Sign out, then sign in again with a code.'
              : 'Your role requires two-step verification. You need an authenticator app on your phone.'
            : 'Your account does not include this area. If you think it should, contact the ICF Nigeria office.'}
        </p>
        {needsMfa && !enabled && (
          <Link href="/account/security" className={buttonClass()}>
            Set it up now
          </Link>
        )}
      </Message>
    </PageShell>
  );
}
