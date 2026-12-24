import type { Metadata } from 'next';
import { requirePermission, requireStanding } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/member/directory') };

export default async function DirectoryPage() {
  const actor = await requirePermission(...accessTo('/member/directory'));
  await requireStanding(actor, 'current');
  return (
    <>
      <h1 className="text-title">{labelOf('/member/directory')}</h1>
      <PageState kind="notOpen" title="Not open yet">
        Members will be able to find each other here.
      </PageState>
    </>
  );
}
