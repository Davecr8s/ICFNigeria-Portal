import type { Metadata } from 'next';
import { idleMinutes, longestSessionHours } from '@/platform/auth/session-rules';
import { Alert } from '@/ui/status';
import { PageShell } from '../page-shell';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ ended?: string }>;
}) {
  const { ended } = await searchParams;
  return (
    <PageShell>
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Sign in</h1>
        {ended && (
          <Alert tone="info" title="You have been signed out">
            This happens after {idleMinutes} minutes without activity, after {longestSessionHours}{' '}
            hours, or when your access changes.
          </Alert>
        )}
        <SignInForm />
      </div>
    </PageShell>
  );
}
