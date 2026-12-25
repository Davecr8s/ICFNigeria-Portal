import { attendanceTemplate } from '@/modules/education';
import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { downloadHeader } from '@/platform/files/names';
import { decide } from '@/platform/permissions/policy';

export const dynamic = 'force-dynamic';

const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: `${getEnv().APP_URL}${path}` } });

/** An empty attendance file. It holds headings only. */
export async function GET() {
  const actor = await getActor();
  if (!actor) return goTo('/sign-in');
  if (decide(actor, 'attendance:manage') !== 'allowed') {
    await auditRefusal(actor, 'permission', 'attendance:manage');
    return goTo('/no-access');
  }
  return new Response(attendanceTemplate(), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': downloadHeader('attendance-template.csv'),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
