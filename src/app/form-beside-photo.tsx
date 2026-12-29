import type { ReactNode } from 'react';

const copies = (photo: string, widths: number[]) =>
  widths.map((width) => `/hero/${photo}-${width}.avif ${width}w`).join(', ');

/**
 * A form on a dark half, and a photograph at half strength on the other. The words stand on a panel of their own,
 * because a photograph at half strength is too light in places to read them on. On a phone the photograph follows.
 */
export function FormBesidePhoto({
  photo,
  words,
  children,
}: {
  photo: 'community' | 'coaching';
  words: string;
  children: ReactNode;
}) {
  return (
    <div className="on-ink bg-ink grid flex-1 text-white lg:grid-cols-2">
      <div className="px-gutter py-section lg:pl-half grid items-center justify-items-center lg:justify-items-start">
        <div className="grid w-full max-w-md gap-6">{children}</div>
      </div>
      <div className="relative isolate flex min-h-80 items-end overflow-hidden sm:min-h-112">
        {/* Only decoration, so it is not described. */}
        <picture>
          <source
            type="image/avif"
            media="(max-width: 639px)"
            srcSet={copies(photo, [390, 720, 768])}
            sizes="100vw"
          />
          <source
            type="image/avif"
            srcSet={copies(photo, [720, 768, 1080, 1800])}
            sizes="(min-width: 1024px) max(50vw, 120vh), 100vw"
          />
          {/* next/image writes inline styles, which the security policy blocks. */}
          <img
            src={`/hero/${photo}-720.webp`}
            width={720}
            height={600}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover opacity-50"
          />
        </picture>
        <p className="font-display bg-indigo-dark px-gutter py-6 text-4xl font-black tracking-tight md:py-8 md:text-5xl">
          {words}
        </p>
      </div>
    </div>
  );
}
