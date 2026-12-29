/** What a view says about itself. Nothing here can tell one visitor from another. */
export const viewDevices = ['phone', 'computer'] as const;
/** `site`: from another page of this website, so nobody arrived. */
export const viewSources = ['search', 'social', 'other', 'direct', 'site'] as const;
export type ViewDevice = (typeof viewDevices)[number];
export type ViewSource = (typeof viewSources)[number];

const piece = '(?:/[a-z0-9-]{1,120})?';
const countedPages = new RegExp(
  `^/(?:about|leadership|membership-directory|news-and-articles${piece}|international-coaching-week|gallery${piece}|shop(?!/cart$)${piece}|faqs|contact|join|events(?:/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})?|support|terms-and-conditions|privacy)?$`,
);

/**
 * Whether views of this address are counted. Pages where somebody signs in, orders or opens a link from an email are
 * not, and neither is anything of the portal. The server also checks that the page exists.
 */
export const isCounted = (path: string) => countedPages.test(path);

const searchEngines =
  /^(?:(?:www\.|m\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?|(?:[a-z-]+\.)*(?:bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.(?:com|ru)|ecosia\.org|baidu\.com|search\.brave\.com|startpage\.com|qwant\.com)|com\.google\.android\.googlequicksearchbox)$/;
const socialNetworks =
  /^(?:(?:[a-z0-9-]+\.)*(?:facebook\.com|instagram\.com|linkedin\.com|lnkd\.in|t\.co|x\.com|twitter\.com|youtube\.com|youtu\.be|whatsapp\.com|wa\.me|tiktok\.com|threads\.(?:net|com)|t\.me|telegram\.org|pinterest\.com|reddit\.com)|com\.(?:facebook|instagram|linkedin|twitter|whatsapp)\.[a-z.]+)$/;

/** Turns the address that a visitor came from into one of five words. It happens in the browser, and only the word is sent. */
export function sourceOf(referrer: string, ownHost: string): ViewSource {
  let from: URL;
  try {
    from = new URL(referrer);
  } catch {
    return 'direct';
  }
  if (from.host === ownHost) return 'site';
  const name = from.hostname.toLowerCase();
  if (searchEngines.test(name)) return 'search';
  return socialNetworks.test(name) ? 'social' : 'other';
}
