import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermission } from '@/platform/auth/access';
import { decide } from '@/platform/permissions/policy';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/education') };

export default async function EducationWorkspacePage() {
  const actor = await requirePermission(...accessTo('/staff/education'));
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/education')}</h1>
      <PageState kind="notOpen" title="Events and attendance are not open yet">
        No events or attendance are being recorded in the portal.
      </PageState>
      {decide(actor, 'measure:view') === 'allowed' && (
        <p>
          <Link href="/measures" className="text-indigo inline-block py-1 font-semibold underline">
            {labelOf('/measures')}
          </Link>
        </p>
      )}
    </>
  );
}
