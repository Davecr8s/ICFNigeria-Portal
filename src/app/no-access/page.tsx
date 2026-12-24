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
  const { reason } = await searchParams;
  const needsMfa = reason === 'mfa';
  const membership = reason === 'membership';
  const enabled = needsMfa && (await getActor())?.mfaEnabled;
  return (
    <PageShell actions={<SignOutButton />}>
      <Message title={needsMfa ? 'Two-step verification needed' : 'You do not have access'}>
        <p>
          {needsMfa
            ? enabled
              ? 'This browser signed in before two-step verification was on. Sign out, then sign in again with a code.'
              : 'Your role requires two-step verification. You need an authenticator app on your phone.'
            : membership
              ? 'Your membership does not open this area at the moment. Your profile shows your status.'
              : 'Your account does not include this area. If you think it should, contact the ICF Nigeria office.'}
        </p>
        {membership && (
          <Link href="/member/profile" className={buttonClass()}>
            See your profile
          </Link>
        )}
        {needsMfa && !enabled && (
          <Link href="/account/security" className={buttonClass()}>
            Set it up now
          </Link>
        )}
      </Message>
    </PageShell>
  );
}
