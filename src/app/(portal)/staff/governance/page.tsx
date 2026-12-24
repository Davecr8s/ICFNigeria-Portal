import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/governance') };

export default async function GovernanceWorkspacePage() {
  await requirePermission(...accessTo('/staff/governance'));
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/governance')}</h1>
      <PageState kind="notOpen" title="Minutes and decisions are not open yet">
        No minutes or decisions are being recorded in the portal.
      </PageState>
    </>
  );
}
