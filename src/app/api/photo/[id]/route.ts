import { readPhoto } from '@/modules/identity';
import { getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';

export const dynamic = 'force-dynamic';

/** A small copy of a member's photo. Missing and forbidden look the same. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  const body = actor && (await readPhoto(getDatabase(), actor, id));
  if (!body) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(body.byteLength),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, noimageindex',
      'Cache-Control': 'private, no-store',
    },
  });
}
