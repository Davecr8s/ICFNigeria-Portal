import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from './icons';

/** One figure with its meaning. `value` is missing when it could not be read, and then the card says so. */
export function FigureCard({
  label,
  href,
  value,
  facts = [],
  note,
  next,
  about,
}: {
  label: string;
  /** The list behind the figure. */
  href?: string;
  value?: ReactNode;
  facts?: { label: string; value: ReactNode }[];
  note?: ReactNode;
  /** What to do about it. */
  next?: string;
  about: { label: string; value: ReactNode }[];
}) {
  const failed = value === undefined && facts.length === 0;
  return (
    <article className="border-line rounded-panel flex flex-col gap-2 border bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <h3 className="text-ink min-w-0 font-semibold">
          {href ? (
            <Link href={href} className="text-indigo inline-block py-1 underline">
              {label}
            </Link>
          ) : (
            label
          )}
        </h3>
        {value !== undefined && (
          <p className="text-ink text-2xl font-bold tabular-nums" data-figure={label}>
            {value}
          </p>
        )}
      </div>
      {failed && (
        <p className="text-danger flex items-start gap-2 font-semibold">
          <Icon name="warning" className="mt-0.5 size-5" />
          This figure could not be read. It is not zero. Reload the page.
        </p>
      )}
      {facts.length > 0 && (
        <dl className="divide-line divide-y">
          {facts.map((fact) => (
            <div key={fact.label} className="flex flex-wrap justify-between gap-x-4 py-1.5">
              <dt className="min-w-0 flex-1 basis-24">{fact.label}</dt>
              <dd className="text-ink ml-auto text-right font-semibold tabular-nums">
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className="text-muted text-sm">{note}</p>}
      {next && <p className="text-sm">{next}</p>}
      <details className="mt-auto text-sm">
        <summary className="text-indigo min-h-6 cursor-pointer py-1 underline">
          What this counts<span className="sr-only">: {label}</span>
        </summary>
        <dl className="mt-1 grid gap-2">
          {about.map((row) => (
            <div key={row.label}>
              <dt className="text-ink font-semibold">{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </details>
    </article>
  );
}
