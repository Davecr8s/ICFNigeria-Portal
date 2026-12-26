export const csvLimits = { rows: 5000, columns: 60, cell: 300 } as const;

export type CsvProblem =
  | 'empty'
  | 'broken_quotes'
  | 'too_many_rows'
  | 'too_many_columns'
  | 'empty_heading'
  | 'repeated_heading';
/** `number` is the row number a spreadsheet shows. The headings are row 1, or lower if blank rows come first. */
export type CsvRow = { number: number; cells: string[] };
export type CsvFile =
  | { ok: true; headings: string[]; headingRow: number; rows: CsvRow[] }
  | { ok: false; problem: CsvProblem };

/** Drops characters that are invisible or reverse the text, and repeated spaces. */
export const tidy = (value: string) =>
  value
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (character) =>
      character === '\u200c' || character === '\u200d' ? character : ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();

function separatorOf(text: string): string {
  const heading = text
    .trimStart()
    .split(/\r?\n|\r/, 1)[0]!
    .replace(/"[^"]*"/g, '');
  const count = (character: string) => heading.split(character).length;
  return [',', ';', '\t'].reduce((best, next) => (count(next) > count(best) ? next : best));
}

/** Every row that holds something, without deciding which one has the headings. */
export function readRows(
  source: string,
): { ok: true; rows: CsvRow[] } | { ok: false; problem: CsvProblem } {
  const text = source.replace(/^\uFEFF/, '');
  const separator = separatorOf(text);
  const refuse = (problem: CsvProblem) => ({ ok: false as const, problem });
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let number = 1;
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start';

  const endCell = () => {
    cells.push(tidy(cell));
    cell = '';
    state = 'start';
  };
  const endRow = () => {
    endCell();
    if (cells.some(Boolean)) rows.push({ number, cells });
    cells = [];
    number += 1;
  };
  for (let at = 0; at < text.length; at += 1) {
    const character = text[at]!;
    if (state === 'quoted') {
      if (character !== '"') cell += character;
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else state = 'closed';
    } else if (character === separator) {
      endCell();
      if (cells.length > csvLimits.columns) return refuse('too_many_columns');
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[at + 1] === '\n') at += 1;
      endRow();
      if (rows.length > csvLimits.rows + 1) return refuse('too_many_rows');
    } else if (character === '"') {
      if (state !== 'start' || cell.trim()) return refuse('broken_quotes');
      cell = '';
      state = 'quoted';
    } else if (state === 'closed') {
      if (character !== ' ') return refuse('broken_quotes');
    } else {
      cell += character;
      if (character !== ' ') state = 'plain';
    }
  }
  if (state === 'quoted') return refuse('broken_quotes');
  endRow();
  if (rows.length > csvLimits.rows + 1) return refuse('too_many_rows');
  return { ok: true, rows };
}

/**
 * Reads a CSV file strictly. A file that is unclear is refused as a whole: guessing where a cell ends
 * would move one person's details into another person's row.
 *
 * `start` is for a sheet that has something above its headings: the first heading, or the number of its row.
 */
export function readCsv(source: string, start?: string | number): CsvFile {
  const refuse = (problem: CsvProblem): CsvFile => ({ ok: false, problem });
  const read = readRows(source);
  if (!read.ok) return read;
  const { rows } = read;
  const from =
    start === undefined
      ? 0
      : rows.findIndex((row) =>
          typeof start === 'number' ? row.number === start : row.cells[0] === start,
        );
  if (typeof start === 'number' && from < 0) return refuse('empty');
  const [first, ...rest] = rows.slice(Math.max(from, 0));
  if (!first || !rest.length) return refuse('empty');
  const headings = [...first.cells];
  // A spreadsheet often leaves empty columns at the end.
  while (
    headings.length &&
    !headings.at(-1) &&
    rest.every((row) => !row.cells[headings.length - 1])
  )
    headings.pop();
  if (headings.length > csvLimits.columns) return refuse('too_many_columns');
  if (headings.some((heading) => !heading)) return refuse('empty_heading');
  if (new Set(headings.map((heading) => heading.toLowerCase())).size !== headings.length)
    return refuse('repeated_heading');
  return { ok: true, headings, headingRow: first.number, rows: rest };
}

/** One cell for a download. A value that a spreadsheet may run as a formula is made plain text, also when it is
 * written with the wide signs of East Asian keyboards. */
function cellOf(value: string): string {
  const safe =
    /^\s*[=+\-@|%\uff1d\uff0b\uff0d\uff20]/.test(value) || /^[\t\r\n]/.test(value)
      ? `'${value}`
      : value;
  return /["',;\r\n\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
/** An amount in minor units, such as -1500.50. Only digits, so it needs no protection and a spreadsheet can add it up. */
function amountOf(minor: bigint): string {
  const size = (minor < 0n ? -minor : minor).toString().padStart(3, '0');
  return `${minor < 0n ? '-' : ''}${size.slice(0, -2)}.${size.slice(-2)}`;
}
export type CsvCell = string | number | bigint;
/** The mark at the start tells Excel that the file is UTF-8. A bigint is money in minor units. */
export const writeCsv = (rows: readonly (readonly CsvCell[])[]) =>
  `\uFEFF${rows
    .map((row) =>
      row
        .map((value) => (typeof value === 'bigint' ? amountOf(value) : cellOf(String(value))))
        .join(','),
    )
    .join('\r\n')}\r\n`;
