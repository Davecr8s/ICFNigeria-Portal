import { countPageView, viewsOpen } from '@/modules/website';
import { networkOf } from '@/platform/auth/network';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { createSearchLimit } from '@/website/search/limit';
import { publicPages } from '@/website/search/search';

export const dynamic = 'force-dynamic';

/** In memory only, for a minute. No address is written anywhere. */
const limit = createSearchLimit();
const programs = /bot|crawl|spider|slurp|headless|lighthouse|preview|externalhit/i;

/**
 * Counts one view of a public page. Our own pages always get the same answer, whether it was counted or not. It
 * never reads a cookie, because some browsers send that of a signed-in person along (decision 56).
 */
export async function POST(request: Request) {
  const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  if (request.headers.get('origin') !== getEnv().APP_URL)
    return new Response(null, { status: 403 });
  if (!viewsOpen()) return done();
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 512) return done();
  if (programs.test(request.headers.get('user-agent') ?? 'bot')) return done();
  if (!limit.allows(networkOf(request))) return done();
  await countPageView(getDatabase(), await request.json().catch(() => null), publicPages);
  return done();
}
