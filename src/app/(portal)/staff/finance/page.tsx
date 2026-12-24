import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/finance') };

export default async function FinanceWorkspacePage() {
  await requirePermission(...accessTo('/staff/finance'));
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/finance')}</h1>
      <PageState kind="notOpen" title="Payments and invoices are not open yet">
        The portal is not taking or recording payments.
      </PageState>
    </>
  );
}
