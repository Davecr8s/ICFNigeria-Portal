'use client';
import { useEffect, useRef, type PointerEvent } from 'react';
import type { Partner } from './partners';

/** Pixels in a second. */
const speed = 36;
/** Between two logos. The same as in the styles. */
const space = 72;
const widest = 4000;

function Logo({ partner, copy }: { partner: Partner; copy: boolean }) {
  const { name, logo, width, height, alt, website } = partner;
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      loading="lazy"
      src={`/images/partners/${logo}`}
      width={width}
      height={height}
      alt={copy ? '' : (alt ?? name)}
      draggable={false}
      className="max-w-none"
    />
  );
  if (!website) return image;
  return (
    <a
      href={website}
      target="_blank"
      rel="noreferrer"
      tabIndex={copy ? -1 : undefined}
      aria-label={copy ? undefined : `${alt ?? name} (opens in a new tab)`}
      draggable={false}
      className="grid min-h-11 place-items-center"
    >
      {image}
    </a>
  );
}

/**
 * Logos that pass from right to left without an end. They wait under the pointer, for the keyboard and under a finger,
 * which can also push them. For people who ask for less movement, and without scripts, the styles show them all in rows.
 */
export function LogoStrip({ partners }: { partners: Partner[] }) {
  const track = useRef<HTMLDivElement>(null);
  const motion = useRef<Animation>(null);
  const holds = useRef(new Set<string>());
  const finger = useRef<{ x: number; time: number; moved: boolean }>(null);

  const length = partners.reduce((sum, { width }) => sum + width + space, 0);
  const round = (length / speed) * 1000;
  // Enough copies that a very wide screen never sees the end of the last one.
  const copies = Math.ceil(widest / length) + 1;

  const hold = (reason: string, on: boolean) => {
    if (on) holds.current.add(reason);
    else holds.current.delete(reason);
    if (holds.current.size) motion.current?.pause();
    else motion.current?.play();
  };

  useEffect(() => {
    const strip = track.current;
    if (!strip) return;
    const less = matchMedia('(prefers-reduced-motion: reduce)');
    const follow = () => {
      motion.current?.cancel();
      motion.current = null;
      if (less.matches) return;
      motion.current = strip.animate(
        [{ transform: 'none' }, { transform: `translateX(-${length}px)` }],
        { duration: round, iterations: Infinity },
      );
      if (holds.current.size) motion.current.pause();
    };
    follow();
    less.addEventListener('change', follow);
    return () => {
      less.removeEventListener('change', follow);
      motion.current?.cancel();
      motion.current = null;
    };
  }, [length, round]);

  /** Shows the strip as it is after so many milliseconds, also for times before its start. */
  const go = (time: number) => {
    if (motion.current) motion.current.currentTime = ((time % round) + round) % round;
  };
  const down = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !motion.current) return;
    finger.current = {
      x: event.clientX,
      time: Number(motion.current.currentTime ?? 0),
      moved: false,
    };
    hold('finger', true);
  };
  const move = (event: PointerEvent) => {
    if (!finger.current) return;
    const by = event.clientX - finger.current.x;
    if (Math.abs(by) > 6) finger.current.moved = true;
    go(finger.current.time - (by / speed) * 1000);
  };
  const up = () => {
    // Kept until the click that may follow, so that a push does not open a website.
    setTimeout(() => (finger.current = null));
    hold('finger', false);
  };

  return (
    <div
      className="website-partners-window"
      onPointerEnter={(event) => event.pointerType === 'mouse' && hold('pointer', true)}
      onPointerLeave={(event) => event.pointerType === 'mouse' && hold('pointer', false)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClickCapture={(event) => finger.current?.moved && event.preventDefault()}
      onFocus={(event) => {
        if (!event.target.matches(':focus-visible')) return;
        hold('keyboard', true);
        const place = event.target.closest('li')!.offsetLeft;
        go((Math.max(0, place - 24) / speed) * 1000);
      }}
      onBlur={() => hold('keyboard', false)}
    >
      <div ref={track} className="website-partners-track">
        {Array.from({ length: copies }, (_, copy) => (
          <ul key={copy} aria-hidden={copy > 0 || undefined} className="website-partners-logos">
            {partners.map((partner) => (
              <li key={partner.logo}>
                <Logo partner={partner} copy={copy > 0} />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
