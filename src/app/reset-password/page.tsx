import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { PageState } from '@/ui/page-state';
import { PageShell } from '../page-shell';
import { NewPasswordForm } from './new-password-form';

export const metadata: Metadata = { title: 'Choose a password' };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <PageShell>
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Choose a password</h1>
        {typeof token === 'string' && token ? (
          <NewPasswordForm token={token} />
        ) : (
          <PageState
            kind="error"
            title="This link does not work"
            action={
              <Link href="/forgot-password" className={buttonClass()}>
                Get a new link
              </Link>
            }
          >
            It may have expired or been used already.
          </PageState>
        )}
      </div>
    </PageShell>
  );
}
