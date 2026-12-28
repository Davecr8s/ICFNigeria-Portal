import type { Metadata } from 'next';
import { PageState } from '@/ui/page-state';
import { WebsiteFrame } from '@/website/frame';
import { ConfirmForm } from './confirm-form';

export const metadata: Metadata = { title: 'Confirm your new email' };

export default async function EmailChangePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <WebsiteFrame footer="small">
      <div className="grid max-w-md gap-6">
        <h1 className="text-title">Confirm your new email</h1>
        {typeof token === 'string' && token ? (
          <ConfirmForm token={token} />
        ) : (
          <PageState kind="error" title="This link does not work">
            It may have expired or been used already.
          </PageState>
        )}
      </div>
    </WebsiteFrame>
  );
}
