import type { Metadata } from 'next';
import Link from 'next/link';
import { requirePermission } from '@/platform/auth/access';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/education') };

export default async function EducationWorkspacePage() {
  const actor = await requirePermission(...accessTo('/staff/education'));
  return (
    <>
      <h1 className="text-title">{labelOf('/staff/education')}</h1>
      <Card
        title={labelOf('/staff/education/events')}
        action={
          <Link href="/staff/education/events" className={buttonClass()}>
            Open events
          </Link>
        }
      >
        <p>Prepare events, send them for approval and see who has a place.</p>
      </Card>
      <PageState kind="notOpen" title="Attendance and certificates are not open yet">
        No attendance is being recorded in the portal.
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
