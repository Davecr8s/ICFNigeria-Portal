import { getActor } from '@/platform/auth/access';
import { sessionTime } from '@/platform/auth/session-time';
import { getEnv } from '@/platform/config/env';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };

async function respond(active: boolean) {
  const actor = await getActor();
  const time = actor && (await sessionTime(actor.sessionId, active));
  return time
    ? Response.json(time, { headers })
    : Response.json({ error: 'signed_out' }, { status: 401, headers });
}

/** How long this person's own session has left. */
export const GET = () => respond(false);

/** The person is active, so their own session gets its full idle time again. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL)
    return Response.json({ error: 'refused' }, { status: 403, headers });
  return respond(true);
}
