import type { Metadata } from 'next';
import { requirePermission } from '@/platform/auth/access';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/application') };

export default async function ApplicationPage() {
  await requirePermission(...accessTo('/application'));
  return (
    <>
      <h1 className="text-title">{labelOf('/application')}</h1>
      <PageState kind="notOpen" title="Applications are not open yet">
        Your application and its progress will appear here.
      </PageState>
    </>
  );
}
