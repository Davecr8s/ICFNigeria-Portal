/** A picture from `public/images` in two sizes, never cropped by itself. It is fetched when somebody comes near. */
export function Picture({
  path,
  width,
  height,
  alt,
  sizes,
  className = '',
  eager = false,
}: {
  /** Without `-small.avif`, `-large.avif` and `-large.webp`. */
  path: string;
  /** Of the larger copy. The smaller one is 640 pixels wide. */
  width: number;
  height: number;
  alt: string;
  sizes: string;
  className?: string;
  eager?: boolean;
}) {
  return (
    <picture>
      <source
        type="image/avif"
        srcSet={`${path}-small.avif 640w, ${path}-large.avif ${width}w`}
        sizes={sizes}
      />
      {/* next/image writes inline styles, which the security policy blocks. */}
      <img
        loading={eager ? undefined : 'lazy'}
        src={`${path}-large.webp`}
        width={width}
        height={height}
        alt={alt}
        className={`h-auto w-full ${className}`}
      />
    </picture>
  );
}
