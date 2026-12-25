import { describe, expect, it } from 'vitest';
import { newLines, readStatement, type StatementLine } from '@/modules/finance/statements';

// Every line is invented. The bank of ICF Nigeria has not given a sample (D09).
const heading = 'Date,Description,Reference,Money in,Money out';
const read = (...rows: string[]) => readStatement([heading, ...rows].join('\n'));
const problem = (work: () => unknown) => {
  try {
    work();
    return 'accepted';
  } catch (error) {
    const { code, detail } = error as { code: string; detail?: string };
    return detail ? `${code}: ${detail}` : code;
  }
};

describe('reading a bank statement', () => {
  it('reads both ways of writing a day, money in and money out', () => {
    expect(
      read(
        '2026-01-31,Transfer from Example Ltd,REF-1,"1,500.50",',
        '01/02/2026,Bank charge,,0.00,25',
      ),
    ).toEqual([
      {
        row: 2,
        bookedOn: '2026-01-31',
        amountMinor: 150_050n,
        narration: 'Transfer from Example Ltd',
        bankReference: 'REF-1',
      },
      {
        row: 3,
        bookedOn: '2026-02-01',
        amountMinor: -2_500n,
        narration: 'Bank charge',
        bankReference: null,
      },
    ]);
  });

  it('takes the columns in any order, but not other columns', () => {
    const text = 'Money in,Money out,Date,Reference,Description\n10,,2026-01-05,A,Words';
    expect(readStatement(text)[0]).toMatchObject({ amountMinor: 1_000n, narration: 'Words' });
    for (const other of [
      'Date,Description,Reference,Money in\n2026-01-05,Words,A,10',
      'Date,Description,Reference,Credit,Debit\n2026-01-05,Words,A,10,',
      `${heading},Balance\n2026-01-05,Words,A,10,,10`,
    ])
      expect(problem(() => readStatement(other))).toBe('statement_headings');
    for (const other of ['', heading, `${heading}\n"2026-01-05,Words,A,10,`])
      expect(problem(() => readStatement(other))).toBe('unreadable_statement');
  });

  it.each([
    ['a day that does not exist', '2026-02-30,Words,A,10,'],
    ['a month first', '01/31/2026,Words,A,10,'],
    ['a short year', '05/01/26,Words,A,10,'],
    ['no description', '2026-01-05,,A,10,'],
    ['no amount', '2026-01-05,Words,A,,'],
    ['two amounts', '2026-01-05,Words,A,10,10'],
    ['a negative amount', '2026-01-05,Words,A,-10,'],
    ['part of a kobo', '2026-01-05,Words,A,10.005,'],
    ['words for an amount', '2026-01-05,Words,A,ten,'],
    ['one cell too many', '2026-01-05,Words,A,10,,20'],
  ])('refuses the whole file for %s, and names the row', (_, row) => {
    expect(problem(() => read('2026-01-04,Good,B,5,', row))).toBe('statement_row: row 3');
  });
});

describe('reading the columns that Finance chose for a bank', () => {
  // Invented headings. No real bank is meant.
  const columns = {
    date: 'Value date',
    description: 'Details',
    reference: null,
    moneyIn: null,
    moneyOut: null,
    amount: 'Movement',
  };
  const chosen = (row: string) =>
    readStatement(`Entry,Value date,Details,Movement,Balance\n${row}`, columns);

  it('reads one signed column and leaves the columns nobody chose alone', () => {
    expect(chosen('1,31-Jan-2026,Words,"-1,500.50",=9').at(0)).toEqual({
      row: 2,
      bookedOn: '2026-01-31',
      amountMinor: -150_050n,
      narration: 'Words',
      bankReference: null,
    });
    expect(chosen('1,31/01/2026,Words,20,9')[0]).toMatchObject({ amountMinor: 2_000n });
  });

  it('names a row it cannot read, and a column that is missing', () => {
    for (const row of [
      '1,01/31/2026,Words,20,9',
      '1,31-Foo-2026,Words,20,9',
      '1,31-01/2026,Words,20,9',
      '1,31-01-2026,Words,--20,9',
      '1,31-01-2026,Words,0.00,9',
      '1,31-01-2026,Words,,9',
      '1,31-01-2026,Words,(20),9',
    ])
      expect(
        problem(() => chosen(row)),
        row,
      ).toBe('statement_row: row 2');
    expect(problem(() => readStatement(`${heading}\n2026-01-31,W,,1,`, columns))).toBe(
      'statement_columns',
    );
  });
});

describe('lines that an earlier statement may hold', () => {
  const line = (bookedOn: string, narration: string, amountMinor = 100n): StatementLine => ({
    row: 2,
    bookedOn,
    amountMinor,
    narration,
    bankReference: null,
  });
  const covered = (day: string) => day <= '2026-01-10';

  it('adds only the days that no earlier statement covers', () => {
    const known = [line('2026-01-09', 'A'), line('2026-01-10', 'B')];
    const later = line('2026-01-11', 'C');
    expect(newLines([...known, later], known, covered)).toEqual([later]);
    expect(newLines([later], [], covered)).toEqual([later]);
  });

  it('keeps two equal lines of one day, and counts them', () => {
    const two = [line('2026-01-11', 'A'), line('2026-01-11', 'A')];
    expect(newLines(two, [], covered)).toHaveLength(2);
    const known = [line('2026-01-09', 'A'), line('2026-01-09', 'A')];
    expect(newLines(known, known, covered)).toEqual([]);
    expect(problem(() => newLines([known[0]!], known, covered))).toContain('statement_conflict');
  });

  it.each([
    ['a changed amount', [line('2026-01-09', 'A', 101n)]],
    ['changed words', [line('2026-01-09', 'Another')]],
    ['a line that is gone', []],
    ['a line that is new', [line('2026-01-09', 'A'), line('2026-01-09', 'B')]],
  ])('refuses %s on a covered day', (_, lines) => {
    expect(problem(() => newLines(lines, [line('2026-01-09', 'A')], covered))).toBe(
      'statement_conflict: 2026-01-09',
    );
  });
});
