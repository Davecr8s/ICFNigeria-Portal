import { networkOf } from '@/platform/auth/network';
import { searchLimit } from '@/website/search/limit';
import { searchWebsite } from '@/website/search/search';

export const dynamic = 'force-dynamic';

/** Results while somebody types. Public content only, and the same for everybody: cookies are never read. */
export async function GET(request: Request) {
  const answer = (body: object, status: number) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!searchLimit.allows(networkOf(request))) return answer({ error: 'too_many' }, 429);
  const found = await searchWebsite(new URL(request.url).searchParams.get('q') ?? '');
  return found ? answer(found, 200) : answer({ error: 'invalid' }, 400);
}
