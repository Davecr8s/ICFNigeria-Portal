'use client';
import { useState } from 'react';
import { Icon } from '@/ui/icons';

const photos = [
  { file: 'networking', alt: 'Three people talking over coffee at a reception' },
  { file: 'coaching', alt: 'Two people in conversation across a table, one listening closely' },
  { file: 'development', alt: 'A woman leading a discussion with five people around a table' },
  { file: 'leadership', alt: 'Five people in discussion around a boardroom table' },
  { file: 'community', alt: 'Four people laughing together at a social event' },
] as const;

const copies = (file: string, widths: number[]) =>
  widths.map((width) => `/hero/${file}-${width}.avif ${width}w`).join(', ');

/** Changes only when asked: moving images distract readers and need a pause control. */
export function HeroPhotos() {
  const [index, setIndex] = useState(0);
  const photo = photos[index]!;
  const move = (step: number) => setIndex((index + step + photos.length) % photos.length);
  return (
    <div role="group" aria-label="Photographs" className="on-ink bg-line relative lg:h-full">
      <div aria-live="polite">
        <picture>
          {/* A phone with a very sharp screen would fetch a file twice as heavy, for no visible gain. */}
          <source
            type="image/avif"
            media="(max-width: 639px)"
            srcSet={copies(photo.file, [390, 720, 768])}
            sizes="calc(100vw - 2.5rem)"
          />
          <source
            type="image/avif"
            srcSet={copies(photo.file, [390, 720, 768, 1080, 1800])}
            sizes="(min-width: 1024px) min(61vw, 720px), calc(100vw - 2.5rem)"
          />
          {/* next/image writes inline styles, which the security policy blocks. */}
          <img
            src={`/hero/${photo.file}-720.webp`}
            width={720}
            height={600}
            alt={photo.alt}
            fetchPriority={index === 0 ? 'high' : 'auto'}
            className="aspect-[6/5] h-auto w-full object-cover lg:absolute lg:inset-0 lg:h-full"
          />
        </picture>
      </div>
      <div className="bg-indigo-dark absolute right-0 bottom-0 flex text-white">
        {(['left', 'right'] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => move(side === 'left' ? -1 : 1)}
            aria-label={side === 'left' ? 'Previous photograph' : 'Next photograph'}
            className="hover:text-cyan grid size-11 place-items-center focus-visible:z-10 forced-colors:border focus-visible:-outline-offset-4"
          >
            <Icon name={side} />
          </button>
        ))}
      </div>
    </div>
  );
}
