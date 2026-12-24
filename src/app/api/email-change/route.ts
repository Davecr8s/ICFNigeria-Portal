import { confirmEmailChange } from '@/platform/auth/email-change';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

const answer = (body: object, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Uses the link from the email. Only after a person presses the button: mail scanners open links too. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return answer({ result: 'refused' }, 403);
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 1024) return answer({ result: 'expired' }, 400);
  const network = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!(await withinLimit(getDatabase(), 'openEmailLink', network)))
    return answer({ result: 'too_many' }, 429);
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const result = await confirmEmailChange(getDatabase(), body?.token);
  return result.ok ? answer({ next: result.next }, 200) : answer({ result: 'expired' }, 400);
}
