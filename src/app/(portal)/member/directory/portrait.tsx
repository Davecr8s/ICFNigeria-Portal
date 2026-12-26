/** A small photo, or initials. The picture is served only to people who may see it. */
export function Portrait({
  id,
  name,
  has = true,
  version,
  size = 'small',
}: {
  id: string;
  name: string;
  has?: boolean;
  version?: string;
  size?: 'small' | 'large';
}) {
  const box = size === 'large' ? 'size-32 text-3xl' : 'size-16 text-xl';
  if (!has)
    return (
      <span
        aria-hidden="true"
        className={`${box} bg-paper text-muted rounded-panel inline-flex shrink-0 items-center justify-center font-bold`}
      >
        {name
          .split(/\s+/)
          .slice(0, 2)
          .map((word) => [...word][0]?.toUpperCase())
          .join('')}
      </span>
    );
  return (
    // next/image writes inline styles, which the security policy blocks.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/photo/${id}${version ? `?v=${version}` : ''}`}
      width={400}
      height={400}
      // In a list the name stands beside it.
      loading="lazy"
      alt={size === 'large' ? `Photo of ${name}` : ''}
      className={`${box} rounded-panel shrink-0 object-cover`}
    />
  );
}
