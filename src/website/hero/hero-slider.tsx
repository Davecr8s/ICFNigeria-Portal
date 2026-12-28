'use client';
import { memo, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { buttonClass } from '@/ui/button';
import { Icon } from '@/ui/icons';
import type { ShownSlide } from '../lists/views';

const slideMs = 7000;
/** The next photograph is fetched this long before its turn, not with the page. */
const aheadMs = 3000;
const tickMs = 250;
const swipePx = 45;

const stillness = '(prefers-reduced-motion: reduce)';
const watchStillness = (changed: () => void) => {
  const query = matchMedia(stillness);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** Somebody uses the slider by keyboard, has something else open above it, or cannot see it. The pointer never stops it. */
function isHeld(root: HTMLElement) {
  return (
    document.hidden ||
    root.getBoundingClientRect().bottom < 150 ||
    root.querySelector(':focus-visible') !== null ||
    document.querySelector(
      '.website-header details[open], .website-header [aria-expanded="true"]',
    ) !== null
  );
}

const Photo = memo(function Photo({ slide, first }: { slide: ShownSlide; first: boolean }) {
  const { picture } = slide;
  if (!picture) return null;
  if (!picture.id.startsWith('hero/'))
    return (
      <picture>
        {picture.avif && <source type="image/avif" srcSet={picture.avif} sizes="100vw" />}
        {/* next/image writes inline styles, which the security policy blocks. */}
        <img
          src={picture.src}
          srcSet={picture.webp}
          sizes="100vw"
          width={picture.width}
          height={picture.height}
          alt={slide.alt}
          fetchPriority={first ? 'high' : 'low'}
          draggable={false}
          className="website-hero-photo"
        />
      </picture>
    );
  const photo = picture.id.slice(5);
  const copies = (widths: number[]) =>
    widths.map((width) => `/hero/${photo}-${width}.avif ${width}w`).join(', ');
  return (
    <picture>
      {/* The whole photograph, as wide as the screen: a higher slider shows more of it and enlarges nothing. */}
      <source
        type="image/avif"
        media="(max-width: 639px)"
        srcSet={copies([390, 720, 768])}
        sizes="100vw"
      />
      <source type="image/avif" srcSet={copies([768, 1080, 1800])} sizes="100vw" />
      <source
        type="image/webp"
        media="(min-width: 640px)"
        srcSet={`/hero/website/${photo}-1800.webp`}
      />
      {/* next/image writes inline styles, which the security policy blocks. */}
      <img
        src={`/hero/${photo}-720.webp`}
        width={720}
        height={600}
        alt={slide.alt}
        fetchPriority={first ? 'high' : 'low'}
        draggable={false}
        className={`website-hero-photo website-hero-${photo}`}
      />
    </picture>
  );
});

const SlideView = memo(function SlideView({
  slide,
  number,
  of,
  on,
  drawn,
}: {
  slide: ShownSlide;
  number: number;
  of: number;
  on: boolean;
  /** False until its photograph is worth fetching. */
  drawn: boolean;
}) {
  return (
    <div
      role="group"
      aria-roledescription="slide"
      aria-label={`${number} of ${of}`}
      data-on={on || undefined}
      // At once, also while the old photograph is still fading.
      inert={!on}
      aria-hidden={!on}
      className="website-hero-slide"
    >
      <div className="website-hero-picture">
        {drawn && <Photo slide={slide} first={number === 1} />}
      </div>
      <div className="website-hero-words mx-auto flex w-full max-w-7xl flex-col items-start pt-4 pb-10 sm:justify-end sm:pt-36 sm:pb-16 lg:justify-center lg:py-20">
        <h2 className="website-hero-heading font-display font-black">
          <span className="block">{slide.heading[0]}</span>{' '}
          <span className="block">{slide.heading[1]}</span>
        </h2>
        <p className="max-w-md text-pretty max-sm:sr-only sm:mt-3 lg:mt-5 lg:text-lg">
          {slide.copy}
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 sm:mt-4 lg:mt-7">
          <a href={slide.link.href} className={`${buttonClass('onInk')} max-w-full wrap-anywhere`}>
            {slide.link.label}
          </a>
        </div>
      </div>
    </div>
  );
});

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={side === 'left' ? 'Previous slide' : 'Next slide'}
      onClick={onClick}
      className={`website-hero-control bg-indigo-dark/80 hover:bg-indigo-dark hover:text-cyan top-1/2 grid size-[44px] -translate-y-1/2 place-items-center transition-colors focus-visible:-outline-offset-4 lg:size-[48px] forced-colors:border ${side === 'left' ? 'left-0' : 'right-0'}`}
    >
      <Icon name={side} />
    </button>
  );
}

/**
 * The slides of the homepage. They change by themselves, also under the pointer and after somebody chose a slide.
 * Only for people who ask for less movement they stand still.
 * All of it but the photographs is in the page from the start, so nothing moves when a slide changes.
 */
export function HeroSlider({ slides }: { slides: ShownSlide[] }) {
  const count = slides.length;
  const root = useRef<HTMLElement>(null);
  const start = useRef<{ x: number; y: number }>(null);
  const [index, setIndex] = useState(0);
  const [drawn, setDrawn] = useState<ReadonlySet<number>>(() => new Set([0]));
  // A slide that somebody chose is read out to people who listen to the page. One that came by itself is not.
  const [chosen, setChosen] = useState(false);
  const still = useSyncExternalStore(
    watchStillness,
    () => matchMedia(stillness).matches,
    () => true,
  );

  const draw = (which: number) =>
    setDrawn((before) => (before.has(which) ? before : new Set(before).add(which)));
  const show = (which: number) => {
    const next = (which + count) % count;
    draw(next);
    setIndex(next);
  };
  const choose = (which: number) => {
    setChosen(true);
    show(which);
  };

  useEffect(() => {
    if (still) return;
    const next = (index + 1) % count;
    let waited = 0;
    // A clock that skips while the slider is held. A slide that somebody chose gets its full time.
    const timer = setInterval(() => {
      if (!root.current || isHeld(root.current)) return;
      waited += tickMs;
      if (waited >= slideMs) {
        draw(next);
        setIndex(next);
        setChosen(false);
      } else if (waited >= slideMs - aheadMs) draw(next);
    }, tickMs);
    return () => clearInterval(timer);
  }, [still, index, count]);

  const onPointerDown = (event: PointerEvent) => {
    start.current =
      event.pointerType === 'touch' && event.isPrimary
        ? { x: event.clientX, y: event.clientY }
        : null;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (!start.current || !event.isPrimary) return;
    const x = event.clientX - start.current.x;
    const y = event.clientY - start.current.y;
    start.current = null;
    if (Math.abs(x) >= swipePx && Math.abs(x) > Math.abs(y) * 1.5) choose(index + (x < 0 ? 1 : -1));
  };

  return (
    <section
      ref={root}
      aria-roledescription="carousel"
      aria-label="Introduction to ICF Nigeria"
      className="website-hero on-ink bg-indigo-dark text-white print:hidden"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (start.current = null)}
    >
      <div aria-live={chosen ? 'polite' : 'off'} className="website-hero-slides">
        {slides.map((slide, at) => (
          <SlideView
            key={slide.id}
            slide={slide}
            number={at + 1}
            of={count}
            on={at === index}
            drawn={drawn.has(at)}
          />
        ))}
      </div>
      <Arrow side="left" onClick={() => choose(index - 1)} />
      <div
        role="group"
        aria-label="Choose a slide"
        className="website-hero-control website-hero-markers inset-x-0 bottom-0 mx-auto flex max-w-7xl sm:pb-2 lg:pb-5"
      >
        {slides.map((slide, at) => (
          <button
            key={slide.id}
            type="button"
            aria-label={`Slide ${at + 1}: ${slide.heading.join(' ')}`}
            aria-current={at === index || undefined}
            onClick={() => choose(at)}
            className="group grid h-8 w-7 place-items-center focus-visible:-outline-offset-4 sm:h-11 sm:w-10 forced-colors:border"
          >
            <span className="group-hover:bg-cyan group-aria-[current=true]:bg-cyan h-1 w-5 bg-white transition-colors group-aria-[current=true]:h-1.5 sm:w-8 forced-colors:bg-[ButtonText] forced-colors:group-aria-[current=true]:bg-[Highlight]" />
          </button>
        ))}
      </div>
      <Arrow side="right" onClick={() => choose(index + 1)} />
    </section>
  );
}
