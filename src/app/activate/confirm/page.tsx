import type { Metadata } from 'next';
import Link from 'next/link';
import { WebsiteFrame } from '@/website/frame';
import { buttonClass } from '@/ui/button';
import { PageState } from '@/ui/page-state';
import { ConfirmForm } from './confirm-form';

export const metadata: Metadata = { title: 'Confirm your request' };

export default async function ConfirmRequestPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Confirm your request</h1>
        {typeof token === 'string' && token ? (
          <ConfirmForm token={token} />
        ) : (
          <PageState
            kind="error"
            title="This link does not work"
            action={
              <Link href="/activate" className={buttonClass()}>
                Send a new request
              </Link>
            }
          >
            It may have expired.
          </PageState>
        )}
      </div>
    </WebsiteFrame>
  );
}
