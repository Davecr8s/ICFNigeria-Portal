import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button, buttonClass } from './button';
import { Field, SelectField } from './field';
import { PageState } from './page-state';
import { queueHref, type QueueState } from './queue-state';
import { Table, type Column } from './table';

/**
 * A searchable work list. The address holds its whole state, so it works without scripts and can be
 * reloaded. The caller authorises, then loads one page of rows; this component only displays them.
 */
export function Queue<Row>({
  path,
  title,
  state,
  statuses,
  rows,
  total,
  pageSize,
  rowKey,
  rowName,
  columns,
  detail,
  nothingYet,
}: {
  path: string;
  title: string;
  state: QueueState;
  statuses: readonly string[];
  rows: Row[];
  /** Matches across all pages. */
  total: number;
  pageSize: number;
  rowKey: (row: Row) => string;
  rowName: (row: Row) => string;
  columns: Column<Row>[];
  /** The open item, usually a DetailPane. */
  detail?: ReactNode;
  nothingYet: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = Boolean(state.q || state.status);
  const link: Column<Row> = {
    header: 'Reference',
    cell: (row) => (
      <Link
        href={queueHref(path, state, { item: rowKey(row) })}
        aria-current={state.item === rowKey(row) ? 'true' : undefined}
        className="text-indigo inline-block py-1 underline underline-offset-4"
      >
        {rowName(row)}
      </Link>
    ),
  };

  return (
    <div className={`grid gap-6 ${detail ? 'xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
      <div className={`grid min-w-0 content-start gap-5 ${detail ? 'max-xl:hidden' : ''}`}>
        <form
          key={`${state.q}|${state.status}`}
          action={path}
          role="search"
          aria-label={title}
          className="grid items-end gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]"
        >
          <Field label="Search" name="q" type="search" maxLength={100} defaultValue={state.q} />
          <SelectField label="Status" name="status" defaultValue={state.status}>
            <option value="">All</option>
            {statuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </SelectField>
          <Button type="submit">Search</Button>
        </form>
        {rows.length > 0 ? (
          <Table
            caption={`${title}: ${total} ${total === 1 ? 'result' : 'results'}`}
            columns={[link, ...columns]}
            rows={rows}
            rowKey={rowKey}
            empty=""
          />
        ) : (
          <PageState
            kind="empty"
            title={filtered || state.page > 1 ? 'No matches' : nothingYet}
            action={
              (filtered || state.page > 1) && (
                <Link href={path} className={buttonClass('secondary')}>
                  Clear search
                </Link>
              )
            }
          />
        )}
        {pages > 1 && (
          <nav aria-label={`${title} pages`} className="flex flex-wrap items-center gap-4">
            {state.page > 1 && (
              <Link
                href={queueHref(path, state, { page: Math.min(state.page - 1, pages) })}
                className={buttonClass('secondary')}
              >
                Previous
              </Link>
            )}
            <span>
              Page {Math.min(state.page, pages)} of {pages}
            </span>
            {state.page < pages && (
              <Link
                href={queueHref(path, state, { page: state.page + 1 })}
                className={buttonClass('secondary')}
              >
                Next
              </Link>
            )}
          </nav>
        )}
      </div>
      {detail}
    </div>
  );
}
