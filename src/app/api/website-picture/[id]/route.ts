import { readPictureCopy } from '@/modules/website';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { isCopySize } from '@/website/pictures/pictures';

export const dynamic = 'force-dynamic';

/** A picture that the super admin added. Missing, erased and not yet published look the same to visitors. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const size = Number(new URL(request.url).searchParams.get('size'));
  const body =
    isCopySize(size) && (await readPictureCopy(getDatabase(), await getActor(), id, size));
  if (!body) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(body.byteLength),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      // Short, and only in the visitor's own browser, so that a picture taken down is soon gone everywhere.
      'Cache-Control': 'private, max-age=300',
    },
  });
}
