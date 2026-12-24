import type { Metadata } from 'next';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/events') };

export default async function EventsPage() {
  const actor = await requirePermission(...accessTo('/member/events'));
  await requireStanding(actor, 'current');
  return (
    <>
      <h1 className="text-title">{labelOf('/member/events')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        Events you can join will appear here.
      </PageState>
    </>
  );
}
