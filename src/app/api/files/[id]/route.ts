import { auditRefusal, getActor } from '@/platform/auth/access';
import { getDatabase } from '@/platform/database/client';
import { decideFile, isFileLinkValid, readFileFor } from '@/platform/files/access';
import { downloadHeader } from '@/platform/files/names';

export const dynamic = 'force-dynamic';

/** Expired, copied, forbidden and missing all look the same, so the answer reveals nothing. */
const unavailable = () =>
  new Response('This file is not available. Go back and open it again.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await getActor();
  if (!actor) return unavailable();
  const db = getDatabase();
  const valid = isFileLinkValid(actor, id, new URL(request.url).searchParams);
  const answer = valid ? await decideFile(db, actor, id) : null;
  if (answer?.decision !== 'allowed') {
    await auditRefusal(actor, 'file', id);
    return unavailable();
  }
  const file = await readFileFor(db, actor, answer);
  if (!file) return unavailable();
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': file.type,
      'Content-Length': String(file.body.byteLength),
      'Content-Disposition': downloadHeader(file.name),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
