import type { ReactNode } from 'react';

export type Column<Row> = {
  header: string;
  cell: (row: Row) => ReactNode;
  numeric?: boolean;
};

// The room that the list itself has decides, not the size of the screen: a menu or an open item can stand beside it.
const narrow = {
  table: '@2xl:table',
  caption: '@2xl:table-caption',
  head: '@2xl:not-sr-only @2xl:table-header-group',
  body: '@2xl:table-row-group',
  row: '@2xl:table-row @2xl:border-t-0 @2xl:border-b @2xl:last:border-b-0',
  empty: '@2xl:table-row',
  cell: '@2xl:table-cell @2xl:px-3 @2xl:py-3 @2xl:first:pl-4',
  number: '@2xl:text-right',
  label: '@2xl:hidden',
  value: '@2xl:[text-align:inherit]',
  only: '@2xl:table-cell',
};
const wide = {
  table: '@4xl:table',
  caption: '@4xl:table-caption',
  head: '@4xl:not-sr-only @4xl:table-header-group',
  body: '@4xl:table-row-group',
  row: '@4xl:table-row @4xl:border-t-0 @4xl:border-b @4xl:last:border-b-0',
  empty: '@4xl:table-row',
  cell: '@4xl:table-cell @4xl:px-3 @4xl:py-3 @4xl:first:pl-4',
  number: '@4xl:text-right',
  label: '@4xl:hidden',
  value: '@4xl:[text-align:inherit]',
  only: '@4xl:table-cell',
};

/**
 * Rows become labelled blocks where there is little room. The explicit roles keep table meaning for screen readers,
 * which some browsers drop when the display value changes. The first column names the row.
 */
export function Table<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
  limit,
}: {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  empty: string;
  /** The list stops at this many rows. A full one then says so. */
  limit?: number;
}) {
  const at = columns.length > 5 ? wide : narrow;
  return (
    <div className="border-line rounded-panel @container overflow-x-auto border bg-white">
      <table role="table" className={`block w-full text-left ${at.table}`}>
        <caption className={`text-ink block p-4 text-left font-bold ${at.caption}`}>
          {caption}
        </caption>
        <thead role="rowgroup" className={`sr-only ${at.head}`}>
          <tr role="row" className="border-line bg-paper border-y">
            {columns.map((column) => (
              <th
                key={column.header}
                role="columnheader"
                scope="col"
                className={`text-muted p-3 text-sm first:pl-4 font-semibold ${column.numeric ? 'text-right' : ''}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className={`block ${at.body}`}>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              role="row"
              className={`border-line block border-t py-2 ${at.row}`}
            >
              {columns.map((column, index) => {
                const Cell = index === 0 ? 'th' : 'td';
                return (
                  <Cell
                    key={column.header}
                    role={index === 0 ? 'rowheader' : 'cell'}
                    scope={index === 0 ? 'row' : undefined}
                    className={`text-ink flex justify-between gap-4 px-4 py-1.5 ${at.cell} ${index === 0 ? 'font-semibold' : 'font-normal'} ${column.numeric ? `tabular-nums ${at.number}` : ''}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`text-muted text-sm font-semibold ${at.label}`}
                    >
                      {column.header}
                    </span>
                    <span className={`min-w-0 text-right wrap-anywhere ${at.value}`}>
                      {column.cell(row)}
                    </span>
                  </Cell>
                );
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr role="row" className={`block ${at.empty}`}>
              <td
                role="cell"
                colSpan={columns.length}
                className={`text-muted block p-4 ${at.only}`}
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {limit !== undefined && rows.length >= limit && (
        <p className="border-line text-muted border-t p-4">Only {limit} are shown here.</p>
      )}
    </div>
  );
}
