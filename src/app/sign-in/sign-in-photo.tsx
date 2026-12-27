const copies = (widths: number[]) =>
  widths.map((width) => `/hero/networking-${width}.avif ${width}w`).join(', ');

/**
 * Fills the panel behind the form, with the shade over it. Only decoration, so it is not described and takes no clicks.
 * The panel is often taller than the photograph is wide, so the photograph is drawn wider than the panel: `sizes` says so.
 */
export function SignInPhoto() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <picture>
        {/* A phone never needs the largest copy. */}
        <source
          type="image/avif"
          media="(max-width: 639px)"
          srcSet={copies([390, 720, 768, 1080])}
          sizes="120vh"
        />
        <source
          type="image/avif"
          srcSet={copies([720, 768, 1080, 1800])}
          sizes="(min-width: 1024px) max(50vw, 120vh), max(100vw, 120vh)"
        />
        {/* next/image writes inline styles, which the security policy blocks. */}
        {/* On narrow panels two of the three faces stay whole, instead of one and two halves. */}
        <img
          src="/hero/networking-720.webp"
          width={720}
          height={600}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 size-full object-cover object-[28%_center] sm:object-center"
        />
      </picture>
      <div data-shade="" className="bg-shade absolute inset-0" />
    </div>
  );
}
