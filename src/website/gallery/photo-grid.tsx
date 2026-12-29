'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon } from '@/ui/icons';
import { largestAvif, type Picture } from '../pictures/pictures';
import { ShownPicture } from '../pictures/shown-picture';

const control =
  'bg-graphite hover:bg-indigo rounded-control grid size-12 place-items-center text-white transition-colors focus-visible:outline-white';

/** The photographs of an album. A press opens one at its full size; without scripts it opens as a file. */
export function PhotoGrid({ pictures }: { pictures: Picture[] }) {
  const [at, setAt] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | undefined>(undefined);
  const opener = useRef<HTMLAnchorElement>(null);
  const open = at !== undefined;
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  function show(event: MouseEvent<HTMLAnchorElement>, index: number) {
    // With a key held down people mean a new tab or a download.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    setAt(index);
  }
  function onClose() {
    setAt(undefined);
    // Safari does not remember a link that was pressed with the mouse.
    opener.current?.focus();
  }
  const move = (by: number) =>
    setAt((now) => (now === undefined ? now : (now + by + pictures.length) % pictures.length));
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') move(1);
    else if (event.key === 'ArrowLeft') move(-1);
    else if (event.key === 'Home') setAt(0);
    else if (event.key === 'End') setAt(pictures.length - 1);
    else return;
    event.preventDefault();
  }
  const shown = open ? pictures[at]! : undefined;
  return (
    <>
      <ul className="mt-8 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
        {pictures.map((picture, index) => (
          <li key={`${index} ${picture.id}`}>
            <a
              href={picture.src}
              // The notice for slow pages must not wait for a page that never comes.
              target="_blank"
              onClick={(event) => show(event, index)}
              className="group block overflow-hidden"
            >
              <ShownPicture
                picture={picture}
                sizes="(min-width: 1280px) 300px, (min-width: 1024px) 24vw, (min-width: 768px) 32vw, 48vw"
                className="aspect-[3/2] object-cover object-[50%_25%] transition-opacity group-hover:opacity-85"
              />
            </a>
          </li>
        ))}
      </ul>
      {shown && (
        <dialog
          ref={dialog}
          aria-label="Photograph"
          onClose={onClose}
          onKeyDown={onKeyDown}
          onTouchStart={({ touches }) => {
            touch.current =
              touches.length === 1 ? { x: touches[0]!.clientX, y: touches[0]!.clientY } : undefined;
          }}
          onTouchEnd={({ changedTouches }) => {
            const end = changedTouches[0];
            const start = touch.current;
            touch.current = undefined;
            // While somebody has enlarged the picture, a finger moves it around.
            if (!start || !end || (window.visualViewport?.scale ?? 1) > 1.05) return;
            const across = end.clientX - start.x;
            if (Math.abs(across) > 50 && Math.abs(across) > 2 * Math.abs(end.clientY - start.y))
              move(across < 0 ? 1 : -1);
          }}
          className="website-lightbox on-ink bg-ink text-white"
        >
          <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-3 md:p-5">
            <div className="flex items-center justify-between gap-4">
              <p role="status">
                <span className="sr-only">Photograph </span>
                {at! + 1} of {pictures.length}
              </p>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                className={control}
                autoFocus
              >
                <span className="sr-only">Close</span>
                <Icon name="close" className="size-6" />
              </button>
            </div>
            <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center">
              <picture className="contents">
                {shown.avif && <source type="image/avif" srcSet={largestAvif(shown.avif)} />}
                {/* next/image writes inline styles, which the security policy blocks. */}
                <img
                  key={shown.id}
                  src={shown.src}
                  width={shown.width}
                  height={shown.height}
                  alt={shown.description}
                  className="website-lightbox-photo"
                />
              </picture>
            </div>
            <div className="flex items-center justify-between gap-4">
              <button type="button" onClick={() => move(-1)} className={control}>
                <span className="sr-only">Previous photograph</span>
                <Icon name="left" className="size-6" />
              </button>
              <p aria-hidden="true" className="text-center text-pretty max-sm:text-sm">
                {shown.description}
              </p>
              <button type="button" onClick={() => move(1)} className={control}>
                <span className="sr-only">Next photograph</span>
                <Icon name="right" className="size-6" />
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
