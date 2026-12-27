import {
  confirmAccountRequest,
  requestAccount,
  type AccountRequestResult,
} from '@/modules/identity';
import { withinLimit } from '@/platform/auth/limits';
import { networkOf } from '@/platform/auth/network';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

const answer = (result: string, status: number) =>
  Response.json({ result }, { status, headers: { 'Cache-Control': 'no-store' } });
const statuses: Record<AccountRequestResult, number> = {
  sent: 200,
  invalid_name: 400,
  invalid_email: 400,
  invalid_id: 400,
  closed: 403,
  too_many: 429,
};

/**
 * An existing member asks for an account, or confirms that request with the link from the email. The answer never says
 * whether the address or a member record is known.
 */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return answer('refused', 403);
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 2048) return answer('invalid_email', 400);
  const sent: unknown = await request.json().catch(() => null);
  // Text or a number is JSON too.
  const body = (sent && typeof sent === 'object' ? sent : {}) as Record<string, unknown>;
  const network = networkOf(request);
  if ('token' in body) {
    if (!(await withinLimit(getDatabase(), 'openEmailLink', network)))
      return answer('too_many', 429);
    return (await confirmAccountRequest(getDatabase(), body.token))
      ? answer('confirmed', 200)
      : answer('expired', 400);
  }
  const { name, email, chapterId, globalId } = body;
  const result = await requestAccount(getDatabase(), { name, email, chapterId, globalId, network });
  return answer(result, statuses[result]);
}
