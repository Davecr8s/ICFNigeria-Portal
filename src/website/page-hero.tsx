import type { ReactNode } from 'react';
import { Icon } from '@/ui/icons';

const slide = (file: string) => ({
  srcSet: [720, 1080, 1800].map((width) => `/hero/${file}-${width}.avif ${width}w`).join(', '),
  src: `/hero/website/${file}-1800.webp`,
});
const event = (file: string) => ({
  srcSet: `/images/heroes/${file}-small.avif 640w, /images/heroes/${file}-large.avif 1800w`,
  src: `/images/heroes/${file}-large.webp`,
});

/** The first four are generated, for mood only. The others show real events, for pages about people and events. */
const photos = {
  networking: slide('networking'),
  coaching: slide('coaching'),
  development: slide('development'),
  community: slide('community'),
  conference: event('conference'),
  stage: event('stage'),
  anniversary: event('anniversary'),
};
export type HeroPhoto = keyof typeof photos;
export type Crumb = { label: string; href: string };

/**
 * The top of every inner page: 200 pixels high, and higher only for a long title or enlarged letters. Without a
 * photograph it shows the blue of the brand.
 */
export function PublicPageHero({
  title,
  photo,
  crumbs = [],
  heading = true,
}: {
  title: string;
  photo?: HeroPhoto;
  /** Between "Home" and this page. */
  crumbs?: Crumb[];
  /** False where the page has a longer title of its own below, such as an article. */
  heading?: boolean;
}) {
  const Title = heading ? 'h1' : 'p';
  return (
    <div className="website-page-hero on-ink bg-indigo-dark text-white print:bg-white print:text-black">
      {photo && (
        <picture className="website-page-hero-picture print:hidden">
          <source type="image/avif" srcSet={photos[photo].srcSet} sizes="100vw" />
          {/* next/image writes inline styles, which the security policy blocks. */}
          <img
            src={photos[photo].src}
            alt=""
            width={1800}
            height={1200}
            className={`website-page-hero-photo website-page-hero-${photo}`}
          />
        </picture>
      )}
      <div className="px-gutter relative mx-auto w-full max-w-7xl py-5">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-x-1.5 text-sm">
            {[{ label: 'Home', href: '/' }, ...crumbs].map(({ label, href }) => (
              <li key={href} className="flex items-center gap-1.5">
                <a
                  href={href}
                  className="hover:text-cyan inline-block py-1 underline underline-offset-4"
                >
                  {label}
                </a>
                <Icon name="right" className="size-3" />
              </li>
            ))}
            {/* On a phone the title right below says the same. */}
            <li aria-current="page" className="py-1 max-sm:sr-only">
              {heading ? title : 'This page'}
            </li>
          </ol>
        </nav>
        <Title className="font-display mt-1 max-w-4xl text-3xl leading-tight font-black tracking-tight text-balance wrap-anywhere md:text-5xl md:leading-none">
          {title}
        </Title>
      </div>
    </div>
  );
}

/** What follows the hero, with the usual space around it. */
export function PageBody({ children }: { children: ReactNode }) {
  return <div className="px-gutter py-section mx-auto w-full max-w-7xl print:p-0">{children}</div>;
}
