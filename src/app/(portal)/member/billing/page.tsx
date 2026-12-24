import type { Metadata } from 'next';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/billing') };

export default async function BillingPage() {
  const actor = await requirePermission(...accessTo('/member/billing'));
  await requireStanding(actor, 'current', 'waiting');
  return (
    <>
      <h1 className="text-title">{labelOf('/member/billing')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        This page does not show whether you owe anything.
      </PageState>
    </>
  );
}
