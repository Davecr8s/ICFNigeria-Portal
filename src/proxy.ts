import { NextResponse, type NextRequest } from 'next/server';
import { knowsSitePassword } from './platform/config/site-password';

/**
 * Asks for the password of the site where there is one, and adds a Content-Security-Policy to each page. Who may see
 * what is not decided here: every page and address checks that for itself.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const password = process.env.SITE_PASSWORD;
  // Staging does not start without one. Should it ever be missing, everything stays shut.
  const closed = Boolean(password) || process.env.APP_ENV === 'staging';
  // Only says that the portal runs, to a watcher outside.
  if (closed && pathname !== '/api/health') {
    if (!password || !knowsSitePassword(request.headers.get('authorization'), password))
      return new NextResponse('This is a private practice copy. It needs a password.', {
        status: 401,
        headers: {
          'WWW-Authenticate': 'Basic realm="Practice copy", charset="UTF-8"',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      });
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) return NextResponse.next();

  // No real address holds a zero character, and the database refuses text with one.
  if (/%00/.test(request.nextUrl.href))
    return new NextResponse('This address is not valid.', { status: 400 });

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const isDev = process.env.NODE_ENV === 'development';
  const isHttps = process.env.APP_URL?.startsWith('https://');
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "object-src 'none'",
    // The only page with something from another website: the map of the office.
    ...(pathname === '/contact' ? ['frame-src https://www.google.com/maps/embed'] : []),
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isHttps ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

export const config = {
  // Pages that the browser fetches ahead are included: anyone can claim to fetch ahead.
  // Left out: scripts and styles, which hold nothing private.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
