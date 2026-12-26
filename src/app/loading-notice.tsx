'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { buttonClass } from '@/ui/button';

const quietMs = 400;
const slowMs = 12_000;

/**
 * Says that the next page is on its way. The pages keep their real status codes, which a loading file would hide:
 * its answer is sent before access was checked.
 */
export function LoadingNotice() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [going, setGoing] = useState<{ from: string; href: string; slow: boolean }>();

  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => {
      timers.forEach(clearTimeout);
      timers = [];
      setGoing(undefined);
    };
    const go = (href: string) => {
      stop();
      const next = new URL(href);
      const { origin, pathname, search } = window.location;
      if (next.origin !== origin || next.pathname + next.search === pathname + search) return;
      const say = (slow: boolean) => () => setGoing({ from: here, href, slow });
      timers = [setTimeout(say(false), quietMs), setTimeout(say(true), slowMs)];
    };
    const clicked = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest('a');
      if (link && link.href && !link.target && !link.hasAttribute('download')) go(link.href);
    };
    const searched = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (form.method !== 'get' || event.defaultPrevented) return;
      const query = new URLSearchParams(new FormData(form) as unknown as Record<string, string>);
      go(`${form.action.split('?')[0]}?${query}`);
    };
    document.addEventListener('click', clicked, true);
    document.addEventListener('submit', searched);
    // Coming back with the browser's button can show the page as it was left.
    window.addEventListener('pageshow', stop);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener('click', clicked, true);
      document.removeEventListener('submit', searched);
      window.removeEventListener('pageshow', stop);
    };
  }, [here]);

  const shown = going?.from === here ? going : undefined;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-20 empty:sr-only print:hidden">
      {shown && (
        <div className="bg-ink on-ink flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-2 font-semibold text-white">
          {shown.slow ? 'This is taking long. Your connection may be slow.' : 'Loading…'}
          {shown.slow && (
            <a href={shown.href} className={buttonClass('onInk')}>
              Try again
            </a>
          )}
        </div>
      )}
    </div>
  );
}
