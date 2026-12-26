import Link from 'next/link';
import type { ReactNode } from 'react';
import { recordPageSize, type RecordFilter } from '@/modules/governance';
import { Button, buttonClass } from '@/ui/button';
import { Field, SelectField, TextAreaField } from '@/ui/field';
import { PageState } from '@/ui/page-state';

export const link = 'text-indigo inline-block py-1 font-semibold underline underline-offset-4';

export const NotOpen = () => (
  <PageState kind="notOpen" title="Minutes and decisions are not open yet">
    They open once ICF Nigeria has decided who reads and approves them, and how long they are kept
    (D14, D21).
  </PageState>
);

export const Reason = ({
  hint,
  label = 'Reason',
  name = 'reason',
}: {
  hint?: string;
  label?: string;
  name?: string;
}) => (
  <TextAreaField label={label} hint={hint} name={name} minLength={5} maxLength={1000} required />
);

/** Narrows a list. The address holds the choice, so it works without scripts and can be loaded again. */
export function RecordSearch({
  path,
  title,
  hint,
  filter,
  status,
}: {
  path: string;
  title: string;
  hint: string;
  filter: RecordFilter;
  /** The values to choose from with their names. */
  status?: { label: string; options: readonly (readonly [string, string])[] };
}) {
  return (
    <form
      key={JSON.stringify(filter)}
      action={path}
      role="search"
      aria-label={title}
      className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <Field
        label="Search"
        hint={hint}
        name="q"
        type="search"
        maxLength={100}
        defaultValue={filter.q}
      />
      {status && (
        <SelectField label={status.label} name="status" defaultValue={filter.status}>
          <option value="">All</option>
          {status.options.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      <Field label="From" name="from" type="date" defaultValue={filter.from ?? ''} />
      <Field label="To" name="to" type="date" defaultValue={filter.to ?? ''} />
      <div>
        <Button type="submit">Search</Button>
      </div>
    </form>
  );
}
export const isNarrowed = (filter: RecordFilter) =>
  Boolean(filter.q || filter.status || filter.from || filter.to);

/** What stands in place of an empty list. */
export const NothingFound = ({
  path,
  filter,
  children,
}: {
  path: string;
  filter: RecordFilter;
  children: string;
}) => {
  const narrowed = isNarrowed(filter) || filter.page > 1;
  return (
    <PageState
      kind="empty"
      title={narrowed ? 'No matches' : children}
      action={
        narrowed && (
          <Link href={path} className={buttonClass('secondary')}>
            Clear search
          </Link>
        )
      }
    />
  );
};

export function Pages({
  path,
  title,
  filter,
  total,
}: {
  path: string;
  title: string;
  filter: RecordFilter;
  total: number;
}) {
  const pages = Math.ceil(total / recordPageSize);
  if (pages <= 1) return null;
  const to = (page: number, words: string): ReactNode => {
    const query = new URLSearchParams({ page: String(page) });
    for (const name of ['q', 'status', 'from', 'to'] as const)
      if (filter[name]) query.set(name, filter[name]);
    return (
      <Link href={`${path}?${query}`} className={buttonClass('secondary')}>
        {words}
      </Link>
    );
  };
  return (
    <nav aria-label={`${title} pages`} className="flex flex-wrap items-center gap-4">
      {filter.page > 1 && to(Math.min(filter.page - 1, pages), 'Previous')}
      <span>
        Page {Math.min(filter.page, pages)} of {pages}
      </span>
      {filter.page < pages && to(filter.page + 1, 'Next')}
    </nav>
  );
}
