import type { Metadata } from 'next';
import Link from 'next/link';
import {
  attendanceOpen,
  countFailedCertificates,
  countZoomFailures,
  listEducationTasks,
} from '@/modules/education';
import { requirePermission } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decide } from '@/platform/permissions/policy';
import { buttonClass } from '@/ui/button';
import { Card } from '@/ui/card';
import { accessTo, labelOf } from '@/app/routes';

export const metadata: Metadata = { title: labelOf('/staff/education') };

export default async function EducationWorkspacePage() {
  const actor = await requirePermission(...accessTo('/staff/education'));
  const failures = await countZoomFailures(getDatabase(), actor);
  const unmade = await countFailedCertificates(getDatabase(), actor);
  const open = (await listEducationTasks(getDatabase(), actor)).length;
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
      <Card
        title={labelOf('/staff/education/certificates')}
        action={
          <Link href="/staff/education/certificates" className={buttonClass()}>
            Open certificates
          </Link>
        }
      >
        <div className="grid justify-items-start gap-2">
          <p>
            {unmade
              ? `Could not be made: ${unmade}. Someone needs to look.`
              : 'See, correct or withdraw what was issued.'}
          </p>
          <Link
            href="/staff/education/designs"
            className="text-indigo inline-block py-1 font-semibold underline"
          >
            {labelOf('/staff/education/designs')}
          </Link>
        </div>
      </Card>
      <Card
        title={labelOf('/staff/education/reports')}
        action={
          <Link href="/staff/education/reports" className={buttonClass()}>
            Open the reports
          </Link>
        }
      >
        <div className="grid justify-items-start gap-2">
          <p>Places, attendance, results and certificates, for the days you choose.</p>
          <Link
            href="/staff/education/attention"
            className="text-indigo inline-block py-1 font-semibold underline"
          >
            Needs attention: {open}
          </Link>
        </div>
      </Card>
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
