import type { Metadata } from 'next';
import Link from 'next/link';
import { attendanceOpen, countZoomFailures } from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { PageState } from '@/ui/page-state';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/education') };

export default async function EducationWorkspacePage() {
  const actor = await requirePermission(...accessTo('/staff/education'));
  const failures = await countZoomFailures(getDatabase(), actor);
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
      <Card
        title={labelOf('/staff/education/attendance')}
        action={
          <Link href="/staff/education/attendance" className={buttonClass()}>
            Open attendance
          </Link>
        }
      >
        <p>
          {attendanceOpen()
            ? 'Add the attendance report of an event that has begun.'
            : 'Reports cannot be added yet. You can read those that were.'}
        </p>
      </Card>
      <Card
        title={labelOf('/staff/education/rules')}
        action={
          <Link href="/staff/education/rules" className={buttonClass()}>
            Open the rules
          </Link>
        }
      >
        <p>How long someone must attend to qualify. Each rule needs approval first.</p>
      </Card>
      <Card
        title={labelOf('/staff/education/zoom')}
        action={
          <Link href="/staff/education/zoom" className={buttonClass()}>
            Open Zoom
          </Link>
        }
      >
        <p>
          {failures
            ? `Failed: ${failures}. Someone needs to look.`
            : 'Nothing has failed. See what the connection can do.'}
        </p>
      </Card>
      <PageState kind="notOpen" title="Certificates are not open yet">
        Lists of people who qualify can be approved, but no certificate is made yet.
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
