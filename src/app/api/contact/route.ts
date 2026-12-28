import { askContact, type ContactResult } from '@/modules/notifications';
import { networkOf } from '@/platform/auth/network';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

const answer = (body: ContactResult, status: number) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const statuses: Record<ContactResult['result'], number> = {
  queued: 200,
  invalid: 400,
  refused: 400,
  closed: 403,
  too_many: 429,
};

/** Anyone may write to ICF Nigeria from the Contact page. It is sent to the mailbox for enquiries, and to nobody else. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return answer({ result: 'refused' }, 403);
  // Every character of the longest message can need several bytes.
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 16_384) return answer({ result: 'refused' }, 400);
  const body: unknown = await request.json().catch(() => null);
  const result = await askContact(getDatabase(), body, networkOf(request));
  return answer(result, statuses[result.result]);
}
