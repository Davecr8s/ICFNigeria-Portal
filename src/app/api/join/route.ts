import { startApplicant, type StartResult } from '@/platform/auth/applicants';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'no-store' };
const answer = (result: string, status: number) => Response.json({ result }, { status, headers });
const statuses: Record<StartResult, number> = {
  sent: 200,
  invalid_email: 400,
  closed: 403,
  too_many: 429,
};

/** Anyone may ask for a link to start an application. The answer never says whether the address is known. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL) return answer('refused', 403);
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 1024) return answer('invalid_email', 400);
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const network = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const result = await startApplicant(getDatabase(), { email: body?.email, network });
  return answer(result, statuses[result]);
}
