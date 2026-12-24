import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/membership') };

export default async function MembershipWorkspacePage() {
  await requirePermission(...accessTo('/staff/membership'));
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/membership')}</h1>
      <PageState kind="notOpen" title="The application queue is not open yet">
        No applications are being received through the portal.
      </PageState>
    </>
  );
}
