import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/billing') };

export default async function BillingPage() {
  await requirePermission(...accessTo('/member/billing'));
  return (
    <>
      <h1 className="text-title">{labelOf('/member/billing')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        This page does not show whether you owe anything.
      </PageState>
    </>
  );
}
