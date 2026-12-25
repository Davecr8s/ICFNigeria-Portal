import { readGuestCertificate } from '@/modules/education';
import { withinLimit } from '@/platform/auth/limits';
import { getEnv } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import { downloadHeader } from '@/platform/files/names';

export const dynamic = 'force-dynamic';

const unavailable = () =>
  new Response('This certificate is not available. Go back and load the page again.', {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

/** The certificate of someone without an account. Their private link comes in the body, to stay out of access logs. */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== getEnv().APP_URL)
    return new Response(null, { status: 403 });
  const length = Number(request.headers.get('content-length'));
  if (!length || length > 2048) return unavailable();
  const network = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const db = getDatabase();
  if (!(await withinLimit(db, 'guestLink', network))) return unavailable();
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const file = await readGuestCertificate(db, body?.token);
  if (!file) return unavailable();
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Length': String(file.body.byteLength),
      'Content-Disposition': downloadHeader(file.name),
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
