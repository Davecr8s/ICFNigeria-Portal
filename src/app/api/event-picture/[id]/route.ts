import { readPicture } from '@/modules/education';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

/** The picture of an event, for whoever may see that event. Missing and forbidden look the same. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const change = searchParams.has('change');
  const small = searchParams.has('small');
  const body = await readPicture(getDatabase(), await getActor(), id, { change, small });
  if (!body) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(body.byteLength),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
