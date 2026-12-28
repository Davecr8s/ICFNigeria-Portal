import type { Result } from './engine';

/** Plain words only: nothing in a result is ever read as markup. */
export function ResultList({ results }: { results: Result[] }) {
  return (
    <ul className="divide-line divide-y">
      {results.map((result) => (
        <li key={`${result.href} ${result.title}`}>
          <a
            href={result.href}
            className="group hover:bg-paper grid gap-x-6 gap-y-1 px-3 py-3 focus-visible:-outline-offset-2 md:grid-cols-[minmax(0,1fr)_auto]"
          >
            <span className="text-ink group-hover:text-indigo font-semibold wrap-anywhere">
              {result.title}
            </span>
            <span className="text-muted text-sm max-md:order-first md:pt-0.5">
              {result.category}
              {result.note && <span className="text-ink font-semibold"> · {result.note}</span>}
            </span>
            <span className="text-body text-sm wrap-anywhere md:col-span-2 md:max-w-prose">
              {result.description}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const link = 'text-indigo font-semibold underline underline-offset-4';
export function NothingFound() {
  return (
    <p>
      We could not find a match. Try another keyword or explore our{' '}
      <a href="/faqs" className={link}>
        frequently asked questions
      </a>
      . Questions about the portal are answered under{' '}
      <a href="/support" className={link}>
        Support
      </a>
      .
    </p>
  );
}
export const countOf = (total: number) => (total === 1 ? '1 result' : `${total} results`);
