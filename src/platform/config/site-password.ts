import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Whether a request carries the password of the site, in the way that every browser asks for it. Any name will do. */
export function knowsSitePassword(authorization: string | null, password: string): boolean {
  const [, encoded] = /^Basic ([A-Za-z0-9+/]+=*)$/i.exec(authorization ?? '') ?? [];
  if (!encoded) return false;
  const text = Buffer.from(encoded, 'base64').toString('utf8');
  const colon = text.indexOf(':');
  return colon >= 0 && timingSafeEqual(digest(text.slice(colon + 1)), digest(password));
}
