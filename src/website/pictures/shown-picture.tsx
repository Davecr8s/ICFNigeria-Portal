import type { Picture } from './pictures';

/** One picture from the library, with the copy that fits the screen. It is fetched when somebody comes near. */
export function ShownPicture({
  picture: { src, avif, webp, width, height, description },
  alt = description,
  sizes = '100vw',
  className = '',
  eager = false,
}: {
  picture: Picture;
  alt?: string;
  /** How wide it is on the page. */
  sizes?: string;
  className?: string;
  /** For a picture at the top of a page, which everybody sees at once. */
  eager?: boolean;
}) {
  const several = (copies?: string) => (copies?.includes(' ') ? sizes : undefined);
  return (
    <picture>
      {avif && <source type="image/avif" srcSet={avif} sizes={several(avif)} />}
      {/* next/image writes inline styles, which the security policy blocks. */}
      <img
        loading={eager ? undefined : 'lazy'}
        src={src}
        srcSet={webp}
        sizes={several(webp)}
        width={width}
        height={height}
        alt={alt}
        className={`h-auto w-full ${className}`}
      />
    </picture>
  );
}
