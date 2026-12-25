import { drawSample, EventError } from '@/modules/education';
import { auditRefusal, getActor } from '@/platform/auth/access';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { downloadHeader } from '@/platform/files/names';

export const dynamic = 'force-dynamic';

const goTo = (path: string) =>
  new Response(null, { status: 303, headers: { Location: `${getEnv().APP_URL}${path}` } });

/** What a design or a list would print, marked as a sample. It names nobody real. */
export async function GET(request: Request) {
  const actor = await getActor();
  if (!actor) return goTo('/sign-in');
  try {
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const body = await drawSample(getDatabase(), actor, query);
    if (!body) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return new Response(new Uint8Array(body), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(body.byteLength),
        'Content-Disposition': downloadHeader('Sample certificate.pdf'),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    await auditRefusal(actor, 'permission', 'certificate:prepare');
    return goTo('/no-access');
  }
}
