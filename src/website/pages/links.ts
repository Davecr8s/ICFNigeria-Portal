import { z } from 'zod';

export const longestLink = 500;

/**
 * Where a link in the text may lead: a page of our own, a secure website or an email address. Everything else is
 * refused, above all an address that would run a program in the browser of a visitor.
 */
export function readLink(typed: string): string | undefined {
  const text = typed.trim();
  if (!text || text.length > longestLink || /[\s\\\p{Cc}\p{Cf}]/u.test(text)) return;
  if (text.startsWith('/')) return text.startsWith('//') ? undefined : text;
  if (/^mailto:/i.test(text)) {
    const email = z.email().safeParse(text.slice(7));
    return email.success ? `mailto:${email.data}` : undefined;
  }
  if (!/^https:\/\//i.test(text) || !URL.canParse(text)) return;
  const url = new URL(text);
  // A name and password in an address only serve to make it look like another website.
  if (url.username || url.password || !url.hostname.includes('.')) return;
  return url.href;
}

/** Completes what people usually type: `www.example.org` and an email address. */
export function completeLink(typed: string) {
  const text = typed.trim();
  if (z.email().safeParse(text).success) return `mailto:${text}`;
  return /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(text) ? `https://${text}` : text;
}
