'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { isCounted, sourceOf, type ViewDevice, type ViewSource } from './kinds';

/** Lives as long as the page is open in this tab, and nowhere else. */
let last: string | undefined;

function deviceNow(): ViewDevice {
  const { userAgentData, userAgent } = navigator as Navigator & {
    userAgentData?: { mobile: boolean };
  };
  return (userAgentData?.mobile ?? /Mobi/.test(userAgent)) ? 'phone' : 'computer';
}

/** Only the first page of a visit says where it came from. Loading it again, or going back to it, is not an arrival. */
function sourceNow(first: boolean): ViewSource {
  const [opened] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const again = opened?.type === 'reload' || opened?.type === 'back_forward';
  return first && !again ? sourceOf(document.referrer, location.host) : 'site';
}

/**
 * Tells the website that a public page was opened. Nothing is stored in the browser. It asks to leave out cookies. The
 * engine of Safari sends the one of a signed-in person all the same, so the server never looks at any.
 */
export function ViewCounter() {
  const path = usePathname();
  useEffect(() => {
    const count = () => {
      if (last === path) return;
      const first = last === undefined;
      last = path;
      if (!isCounted(path)) return;
      void fetch('/api/page-view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: path, device: deviceNow(), source: sourceNow(first) }),
        credentials: 'omit',
        // Also when the visitor moves on at once.
        keepalive: true,
      }).catch(() => undefined);
    };
    // The browser may open a page ahead that nobody ever looks at.
    if (!(document as Document & { prerendering?: boolean }).prerendering) return count();
    document.addEventListener('prerenderingchange', count, { once: true });
    return () => document.removeEventListener('prerenderingchange', count);
  }, [path]);
  return null;
}
