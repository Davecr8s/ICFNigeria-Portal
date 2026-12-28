import type { Metadata } from 'next';
import Link from 'next/link';
import { linkPurposes } from '@/platform/auth/links';
import { buttonClass } from '@/ui/button';
import { PageState } from '@/ui/page-state';
import { WebsiteFrame } from '@/website/frame';
import { NewPasswordForm } from './new-password-form';

export const metadata: Metadata = { title: 'Choose a password' };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; for?: string | string[] }>;
}) {
  const { token, for: use } = await searchParams;
  const purpose = linkPurposes.find((one) => one === use);
  const again = purpose === 'join' ? '/join' : '/forgot-password';
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Choose a password</h1>
        {purpose === 'join' && (
          <p>Your email address is confirmed. Choose a password, then start your application.</p>
        )}
        {purpose === 'activate' && (
          <p>Choose a password. You then sign in and confirm that the member record is yours.</p>
        )}
        {typeof token === 'string' && token ? (
          <NewPasswordForm token={token} purpose={purpose} again={again} />
        ) : (
          <PageState
            kind="error"
            title="This link does not work"
            action={
              <Link href={again} className={buttonClass()}>
                Get a new link
              </Link>
            }
          >
            It may have expired or been used already.
          </PageState>
        )}
      </div>
    </WebsiteFrame>
  );
}
