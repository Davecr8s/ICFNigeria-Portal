import { EventError, exportEducationReport } from '@/modules/education';
import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { downloadHeader } from '@/platform/files/names';
import { decide } from '@/platform/permissions/policy';
import { readForm } from '../form';

export const dynamic = 'force-dynamic';

const plain = (text: string, status: number) =>
  new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: `${getEnv().APP_URL}${path}` } });

/** Downloads an Education report. A form post, because it records a reason. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return plain('Refused.', 403);
  const actor = await getActor();
  if (!actor) return goTo('/sign-in');
  if (decide(actor, 'education_report:export') !== 'allowed') {
    await auditRefusal(actor, 'permission', 'education_report:export');
    return goTo('/no-access');
  }
  const form = await readForm(request);
  if (!form) return plain('Go back and try again.', 400);
  try {
    const { name, body } = await exportEducationReport(
      getDatabase(),
      actor,
      Object.fromEntries(form),
    );
    return new Response(body, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': downloadHeader(name),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    if (error.code === 'confirmation_needed')
      return goTo(`/account/confirm?next=${encodeURIComponent('/staff/education/reports')}`);
    return plain('This report is not available. Go back, check the form and try again.', 400);
  }
}
