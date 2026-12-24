import type { ReactNode } from 'react';

export type Column<Row> = {
  header: string;
  cell: (row: Row) => ReactNode;
  numeric?: boolean;
};

/**
 * Rows become labelled blocks on phones. The explicit roles keep table meaning for screen readers,
 * which some browsers drop when the display value changes. The first column names the row.
 */
export function Table<Row>({
  caption,
  columns,
  rows,
  rowKey,
  empty,
}: {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  empty: string;
}) {
  return (
    <div className="border-line rounded-panel overflow-hidden border bg-white">
      <table role="table" className="block w-full text-left md:table">
        <caption className="text-ink block p-4 text-left font-bold md:table-caption">
          {caption}
        </caption>
        <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
          <tr role="row" className="border-line bg-paper border-y">
            {columns.map((column) => (
              <th
                key={column.header}
                role="columnheader"
                scope="col"
                className={`text-muted px-4 py-3 text-sm font-semibold ${column.numeric ? 'text-right' : ''}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="block md:table-row-group">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              role="row"
              className="border-line block border-t py-2 md:table-row md:border-t-0 md:border-b md:last:border-b-0"
            >
              {columns.map((column, index) => {
                const Cell = index === 0 ? 'th' : 'td';
                return (
                  <Cell
                    key={column.header}
                    role={index === 0 ? 'rowheader' : 'cell'}
                    scope={index === 0 ? 'row' : undefined}
                    className={`text-ink flex justify-between gap-4 px-4 py-1.5 md:table-cell md:py-3 ${index === 0 ? 'font-semibold' : 'font-normal'} ${column.numeric ? 'tabular-nums md:text-right' : ''}`}
                  >
                    <span aria-hidden="true" className="text-muted text-sm font-semibold md:hidden">
                      {column.header}
                    </span>
                    <span className="min-w-0 text-right wrap-anywhere md:[text-align:inherit]">
                      {column.cell(row)}
                    </span>
                  </Cell>
                );
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr role="row" className="block md:table-row">
              <td
                role="cell"
                colSpan={columns.length}
                className="text-muted block p-4 md:table-cell"
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
