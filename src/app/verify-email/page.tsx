import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClass } from '@/ui/button';
import { Alert } from '@/ui/status';
import { EmailLinkForm } from '../forgot-password/email-link-form';
import { WebsiteFrame } from '@/website/frame';

export const metadata: Metadata = { title: 'Confirm your email' };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmed?: string; error?: string }>;
}) {
  const { confirmed, error } = await searchParams;
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md justify-items-start gap-6">
        <h1 className="text-title">Confirm your email</h1>
        {confirmed && !error ? (
          <>
            <p>Thank you. You can sign in now.</p>
            <Link href="/sign-in" className={buttonClass()}>
              Sign in
            </Link>
          </>
        ) : (
          <>
            {error && <Alert tone="danger" title="That link has expired or was used already" />}
            <p>Enter your email and we will send you a new link.</p>
            <EmailLinkForm kind="confirmation" />
          </>
        )}
      </div>
    </WebsiteFrame>
  );
}
