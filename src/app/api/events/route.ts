import {
  askGuestPlace,
  cancelGuestPlace,
  confirmGuestPlace,
  EventError,
  type EventProblem,
} from '@/modules/education';
import { eventProblems } from '@/app/event-words';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

const answer = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const statuses: Partial<Record<EventProblem, number>> = {
  closed: 403,
  not_found: 404,
  too_many: 429,
  invalid_input: 400,
};

/** A place for someone without an account: ask for one, confirm it, or give it up. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return answer({}, 403);
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 2048) return answer({ problem: eventProblems.invalid_input }, 400);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const network = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const db = getDatabase();
  try {
    if (body?.action === 'ask') await askGuestPlace(db, body, network);
    else {
      if (!(await withinLimit(db, 'guestLink', network))) throw new EventError('too_many');
      if (body?.action === 'confirm') await confirmGuestPlace(db, body.token);
      else if (body?.action === 'cancel') await cancelGuestPlace(db, body.token);
      else throw new EventError('invalid_input');
    }
    return answer({ done: true }, 200);
  } catch (error) {
    if (!(error instanceof EventError)) throw error;
    return answer({ problem: eventProblems[error.code] }, statuses[error.code] ?? 409);
  }
}
