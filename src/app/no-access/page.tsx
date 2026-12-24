import type { Metadata } from 'next';
import { Message } from '@/ui/shell';
import { PageShell } from '../page-shell';
import { SignOutButton } from '../sign-out-button';

export const metadata: Metadata = { title: 'No access' };

export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const needsMfa = (await searchParams).reason === 'mfa';
  return (
    <PageShell actions={<SignOutButton />}>
      <Message title={needsMfa ? 'Two-step verification needed' : 'You do not have access'}>
        <p>
          {needsMfa
            ? 'Your role requires two-step verification. Setting it up is not available in the portal yet.'
            : 'Your account does not include this area. If you think it should, contact the ICF Nigeria office.'}
        </p>
      </Message>
    </PageShell>
  );
}
