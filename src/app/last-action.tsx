'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/ui/status';

const doneEvent = 'portal:done';
type Done = { words: string; form: HTMLFormElement; busy: () => boolean };

/** `busy` says whether the page around the form is still being redrawn. */
export const announceDone = (words: string, form: HTMLFormElement, busy: () => boolean) =>
  window.dispatchEvent(new CustomEvent<Done>(doneEvent, { detail: { words, form, busy } }));

/**
 * After a decision the item often leaves the page, and its form and message with it. This then says at the top
 * what happened, and takes the keyboard's position, which would otherwise be lost.
 */
export function LastAction() {
  const pathname = usePathname();
  const [last, setLast] = useState<{ words: string; pathname: string }>();
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listen = (event: Event) => {
      const { words, form, busy } = (event as CustomEvent<Done>).detail;
      clearTimeout(timer);
      setLast(undefined);
      let looks = 0;
      const look = () => {
        if (!form.isConnected) return setLast({ words, pathname: window.location.pathname });
        // A slow device can need many seconds to draw the new page. After that, a form that is still there shows
        // its own message.
        if (busy() || (looks += 1) < 20) timer = setTimeout(look, 100);
      };
      timer = setTimeout(look, 100);
    };
    window.addEventListener(doneEvent, listen);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(doneEvent, listen);
    };
  }, []);
  const shown = last?.pathname === pathname ? last : undefined;
  useEffect(() => {
    const focused = document.activeElement;
    if (shown && (!focused || focused === document.body)) place.current?.focus();
  }, [shown]);
  return (
    <div ref={place} role="status" tabIndex={-1} className="mb-6 empty:sr-only print:hidden">
      {shown && <Alert tone="success" title={shown.words} />}
    </div>
  );
}
