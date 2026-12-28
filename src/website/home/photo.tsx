/** A photograph further down a page. It is fetched when somebody comes near, and its place is kept until then. */
export function Photo({
  file,
  widths: [small, large],
  height,
  alt,
  sizes,
  className,
}: {
  /** The start of the file names in `public/hero/website`. */
  file: string;
  widths: [number, number];
  /** Of the larger copy. */
  height: number;
  /** Describes the scene. The people are generated: never name them, or call them members or leaders. */
  alt: string;
  sizes: string;
  className: string;
}) {
  const path = `/hero/website/${file}`;
  return (
    <picture>
      {/* A phone with a very sharp screen would fetch a heavier file, for no visible gain. */}
      <source type="image/avif" media="(max-width: 639px)" srcSet={`${path}-${small}.avif`} />
      <source
        type="image/avif"
        srcSet={`${path}-${small}.avif ${small}w, ${path}-${large}.avif ${large}w`}
        sizes={sizes}
      />
      {/* next/image writes inline styles, which the security policy blocks. */}
      <img
        loading="lazy"
        src={`${path}-${large}.webp`}
        width={large}
        height={height}
        alt={alt}
        className={`h-auto w-full object-cover ${className}`}
      />
    </picture>
  );
}
