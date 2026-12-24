/** The sign-in library has many more endpoints. Only these can be reached from outside. */
const open = [
  '/sign-in/email',
  '/sign-out',
  '/get-session',
  '/request-password-reset',
  '/reset-password',
  '/send-verification-email',
  '/verify-email',
  '/two-factor/enable',
  '/two-factor/verify-totp',
  '/two-factor/verify-backup-code',
  '/error',
];

export function isOpenAuthEndpoint(url: string): boolean {
  const path = new URL(url).pathname.replace(/^\/api\/auth/, '');
  return open.includes(path) || /^\/reset-password\/[\w-]+$/.test(path);
}
