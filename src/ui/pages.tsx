import Link from 'next/link';
import { buttonClass } from './button';

/** Steps through a long list. Every page has its own address. */
export function Pages({
  label,
  page,
  pages,
  href,
}: {
  label: string;
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages <= 1) return null;
  const here = Math.min(page, pages);
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-4">
      {page > 1 && (
        <Link href={href(Math.min(page - 1, pages))} className={buttonClass('secondary')}>
          Previous
        </Link>
      )}
      <span>
        Page {here} of {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} className={buttonClass('secondary')}>
          Next
        </Link>
      )}
    </nav>
  );
}
