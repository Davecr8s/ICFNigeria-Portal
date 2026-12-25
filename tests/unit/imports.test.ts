import { describe, expect, it } from 'vitest';
import { csvLimits, readCsv, writeCsv } from '@/platform/files/csv';
import {
  choicesFor,
  guessColumn,
  importFields,
  pickColumns,
  readDate,
  readGlobalStatus,
  sortRows,
  type FileRow,
  type ImportSource,
  type KnownMember,
} from '@/modules/membership/import-rows';
import { importResults } from '@/platform/database/schema';

describe('reading a CSV file', () => {
  const cells = (text: string) => {
    const file = readCsv(text);
    return file.ok ? [file.headings, ...file.rows.map((row) => row.cells)] : file.problem;
  };
  it('reads quotes, line breaks inside a cell, other separators and the mark Excel adds', () => {
    const expected = [
      ['Name', 'ID'],
      ['Example, Ada', '1'],
    ];
    expect(cells('\uFEFFName,ID\r\n"Example, Ada",1\r\n')).toEqual(expected);
    expect(cells('Name;ID\n"Example, Ada";1')).toEqual(expected);
    expect(cells('Name\tID\rExample, Ada\t1')).toEqual(expected);
    expect(cells('Name,ID\n"Ada ""A"" \nExample",1')).toEqual([
      ['Name', 'ID'],
      ['Ada "A" Example', '1'],
    ]);
  });
  it('numbers rows as a spreadsheet does, and skips empty ones', () => {
    const file = readCsv('Name,ID\n\nAda,1\n,\nBayo,2\n');
    expect(file.ok && file.rows.map((row) => row.number)).toEqual([3, 5]);
  });
  it('drops hidden characters and keeps other alphabets', () => {
    expect(cells('Name\nA\u202Eda\u200B  Ọlábísí')).toEqual([['Name'], ['A da Ọlábísí']]);
  });
  it.each([
    ['', 'empty'],
    ['Name,ID\n', 'empty'],
    ['Name,ID\n"Ada,1', 'broken_quotes'],
    ['Name,ID\nAda "A",1', 'broken_quotes'],
    ['Name,ID\n"Ada"x,1', 'broken_quotes'],
    ['Name,,ID\nAda,x,1', 'empty_heading'],
    ['Name,name\nAda,1', 'repeated_heading'],
    [`${'a,'.repeat(csvLimits.columns + 1)}\n1`, 'too_many_columns'],
    [`Name\n${'x\n'.repeat(csvLimits.rows + 1)}`, 'too_many_rows'],
  ])('refuses %j as %s', (text, problem) => expect(cells(text)).toBe(problem));
  it('accepts the largest file quickly', () => {
    const file = readCsv(`Name\n${'x\n'.repeat(csvLimits.rows)}`);
    expect(file.ok && file.rows.length).toBe(csvLimits.rows);
  });
});

it('writes downloads that a spreadsheet cannot run', () => {
  const risky = [
    '=1+1',
    '+1',
    '-1',
    '@SUM(A1)',
    '\t=1',
    '  =1',
    '|x',
    'a"b',
    'a,b',
    'a\nb',
    'plain',
  ];
  const text = writeCsv([risky]);
  expect(text).toBe(
    `\uFEFF"'=1+1","'+1","'-1","'@SUM(A1)","'\t=1","'  =1","'|x","a""b","a,b","a\nb",plain\r\n`,
  );
});

it('writes money as a plain amount, and still protects text that looks like one', () => {
  const big = 900_719_925_474_099_301n;
  expect(writeCsv([[-150_050n, 5n, -5n, 0n, big, '-1500.50', 7]])).toBe(
    `\uFEFF-1500.50,0.05,-0.05,0.00,9007199254740993.01,"'-1500.50",7\r\n`,
  );
});

describe('reading a date', () => {
  it.each([
    ['2026-12-31', 'dmy', '2026-12-31'],
    ['31/12/2026', 'dmy', '2026-12-31'],
    ['12/31/2026', 'mdy', '2026-12-31'],
    ['03/04/2026', 'dmy', '2026-04-03'],
    ['03/04/2026', 'mdy', '2026-03-04'],
    ['12/31/2026 0:00', 'mdy', '2026-12-31'],
    ['31-Dec-2026', 'mdy', '2026-12-31'],
    ['December 31, 2026', 'dmy', '2026-12-31'],
    ['31/12/2026', 'mdy', null],
    ['31/02/2026', 'dmy', null],
    ['31/12/26', 'dmy', null],
    ['46022', 'dmy', null],
    ['soon', 'dmy', null],
  ] as const)('%s as %s is %s', (text, format, expected) =>
    expect(readDate(text, format)).toBe(expected),
  );
});

it('calls an ICF Global status unclear unless the date and the word agree', () => {
  const read = (expiresOn: string, globalStatus = '') =>
    readGlobalStatus({ expiresOn, globalStatus }, '2026-12-01', 'ymd')?.status ?? null;
  expect(read('2026-12-01')).toBe('valid');
  expect(read('2026-11-30')).toBe('expired');
  expect(read('2027-01-01', 'Active')).toBe('valid');
  expect(read('2027-01-01', 'Lapsed')).toBe('unclear');
  expect(read('2027-01-01', 'Something')).toBe('unclear');
  expect(read('2026-01-01', 'Active')).toBe('unclear');
  expect(read('', 'Active')).toBe('unclear');
  expect(read('nonsense')).toBe(null);
});

it('suggests a column only for a heading it knows', () => {
  const field = importFields.master_list.chapterId!;
  expect(guessColumn(field, ['Name', 'Chapter ID'])).toBe('Chapter ID');
  expect(guessColumn(field, ['Name', 'Number'])).toBe('');
});

it('keeps only the chosen columns, and marks rows whose cells have moved', () => {
  const rows = pickColumns(
    ['Name', 'Notes', 'Global'],
    [
      { number: 2, cells: ['Ada', 'private', 'n/a'] },
      { number: 3, cells: ['Bayo', 'x'] },
      { number: 4, cells: ['Chidi', 'x', 'G1', 'moved'] },
      { number: 5, cells: ['Dayo', 'x', 'y'.repeat(csvLimits.cell + 1), ''] },
    ],
    { fullName: 'Name', globalId: 'Global' },
  );
  expect(rows[0]).toEqual({ number: 2, data: { fullName: 'Ada', globalId: '' }, broken: [] });
  expect(rows.map((row) => row.broken)).toEqual([
    [],
    ['wrong_columns'],
    ['wrong_columns'],
    ['too_long'],
  ]);
  expect(JSON.stringify(rows)).not.toContain('private');
});

const person = (id: string, more: Partial<KnownMember> = {}): KnownMember => ({
  id,
  name: `${id} Example`,
  emails: [`${id.toLowerCase()}@example.test`],
  chapterId: null,
  verifiedGlobalId: null,
  claimedGlobalIds: [],
  currentMember: false,
  latest: null,
  ...more,
});
const sort = (source: ImportSource, rows: Record<string, string>[], members: KnownMember[] = []) =>
  sortRows(
    source,
    rows.map((data, at): FileRow => ({ number: at + 2, data, broken: [] })),
    members,
    { fileDate: '2026-12-01', format: 'ymd' },
  );

describe('sorting a Master List', () => {
  const ada = person('Ada', { chapterId: 'ICF-001', verifiedGlobalId: 'G1' });
  const one = (data: Record<string, string>, members = [ada]) =>
    sort('master_list', [data], members)[0]!;

  it('matches on the exact Chapter ID only', () => {
    expect(
      one({ chapterId: 'ICF-001', fullName: 'Example Ada', email: 'ADA@example.test' }),
    ).toMatchObject({ result: 'no_change', memberId: 'Ada' });
    expect(one({ chapterId: 'ICF-001', fullName: 'Ada Mary Example' })).toMatchObject({
      result: 'no_change',
      notes: ['name_close'],
    });
    expect(one({ chapterId: 'ICF-1', fullName: 'Ada Example' })).toMatchObject({
      result: 'conflict',
      reasons: ['chapter_id_spelling'],
      memberId: null,
    });
    expect(one({ chapterId: 'ICF-001', fullName: 'Ada Example', globalId: 'g1' }).result).toBe(
      'no_change',
    );
  });
  it('never treats a name or an email as proof, and says how sure it is', () => {
    const same = (data: Record<string, string>) => one({ chapterId: 'ICF-9', ...data });
    expect(same({ fullName: 'Ada Example' })).toMatchObject({
      result: 'duplicate',
      memberId: null,
      candidates: [{ memberId: 'Ada', reasons: ['name'], confidence: 'low' }],
    });
    expect(same({ fullName: 'Other', email: 'ada@example.test' }).candidates[0]!.confidence).toBe(
      'medium',
    );
    expect(
      same({ fullName: 'Ada Example', email: 'ada@example.test' }).candidates[0]!.confidence,
    ).toBe('high');
    expect(same({ fullName: 'Other', globalId: 'G1' }).candidates[0]).toMatchObject({
      reasons: ['global_id'],
      confidence: 'high',
    });
  });
  it('reports every difference and proposes none of them', () => {
    const bayo = person('Bayo', { chapterId: 'ICF-002', verifiedGlobalId: 'G2' });
    expect(
      one(
        { chapterId: 'ICF-001', fullName: 'Someone Else', email: 'x@example.test', globalId: 'G2' },
        [ada, bayo],
      ),
    ).toMatchObject({
      result: 'conflict',
      reasons: ['name_differs', 'email_differs', 'global_id_differs', 'global_id_elsewhere'],
    });
  });
  it('holds a row without a Chapter ID and accepts one without a Global ID', () => {
    expect(one({ chapterId: '', fullName: 'New Person' })).toMatchObject({
      result: 'held',
      reasons: ['no_chapter_id'],
    });
    expect(one({ chapterId: 'ICF-9', fullName: 'New Person', globalId: '' }).result).toBe('ready');
  });
  it('rejects every copy of a repeated ID, however it is written', () => {
    const rows = sort('master_list', [
      { chapterId: 'ICF-9', fullName: 'One' },
      { chapterId: 'icf 009', fullName: 'Two' },
      { chapterId: 'ICF-10', fullName: 'Three', globalId: 'g7' },
      { chapterId: 'ICF-11', fullName: 'Four', globalId: 'G7' },
      { chapterId: '20-1', fullName: 'Five' },
      { chapterId: '201', fullName: 'Six' },
    ]);
    expect(rows.map((row) => row.result)).toEqual([
      ...Array.from({ length: 4 }, () => 'rejected'),
      'ready',
      'ready',
    ]);
    expect(rows[0]!.reasons).toEqual(['repeated_chapter_id']);
    expect(rows[2]!.reasons).toEqual(['repeated_global_id']);
  });
  it('asks about two rows that share a name or an email', () => {
    const rows = sort('master_list', [
      { chapterId: 'A1', fullName: 'Same Name', email: 'a@example.test' },
      { chapterId: 'A2', fullName: 'Name Same', email: 'b@example.test' },
      { chapterId: 'A3', fullName: 'Third', email: 'B@example.test' },
    ]);
    expect(rows.map((row) => [row.result, row.reasons.join()])).toEqual([
      ['duplicate', 'same_name_in_file'],
      ['duplicate', 'same_email_in_file,same_name_in_file'],
      ['duplicate', 'same_email_in_file'],
    ]);
  });
  it.each([
    [{ fullName: '' }, 'no_name'],
    [{ fullName: '=HYPERLINK("x")' }, 'formula'],
    [{ chapterId: '1.23E+11' }, 'shortened_number'],
    [{ chapterId: '<b>1</b>' }, 'bad_chapter_id'],
    [{ globalId: 'G 1' }, 'bad_global_id'],
    [{ email: 'not an email' }, 'bad_email'],
  ])('rejects %j as %s', (data, reason) =>
    expect(one({ chapterId: 'ICF-9', fullName: 'New Person', ...data })).toMatchObject({
      result: 'rejected',
      reasons: [reason],
    }),
  );
});

describe('sorting a Global report', () => {
  const row = { globalId: 'G1', fullName: 'Ada Example', expiresOn: '2027-03-31' };
  const ada = (more: Partial<KnownMember> = {}) =>
    person('Ada', { verifiedGlobalId: 'G1', ...more });
  const one = (known: KnownMember, data: Record<string, string> = {}) =>
    sort('global_report', [{ ...row, ...data }], [known])[0]!;
  const valid = { status: 'valid', validUntil: '2027-03-31', on: '2026-11-01' } as const;

  it('proposes a status for a verified Global ID only', () => {
    expect(one(ada())).toMatchObject({ result: 'ready', memberId: 'Ada', reasons: ['now_valid'] });
    expect(one(person('Ada', { claimedGlobalIds: ['g1'] }))).toMatchObject({
      result: 'duplicate',
      memberId: null,
      candidates: [{ reasons: ['claimed_global_id', 'name'], confidence: 'high' }],
    });
    expect(one(person('Bayo'))).toMatchObject({ result: 'held', reasons: ['not_known'] });
  });
  it('lists valid affiliates without a current Chapter membership, whoever they are', () => {
    expect(one(ada()).notes).toContain('no_chapter_membership');
    expect(one(ada({ currentMember: true })).notes).not.toContain('no_chapter_membership');
    expect(one(person('Bayo')).notes).toContain('no_chapter_membership');
    expect(one(ada(), { expiresOn: '2026-01-01' }).notes).not.toContain('no_chapter_membership');
  });
  it('changes nothing for a repeated or an older report, and shows a changed date', () => {
    expect(one(ada({ latest: valid })).result).toBe('no_change');
    expect(one(ada({ latest: { ...valid, on: '2026-12-02', validUntil: null } }))).toMatchObject({
      result: 'no_change',
      reasons: ['newer_known'],
    });
    expect(one(ada({ latest: valid }), { expiresOn: '2028-03-31' })).toMatchObject({
      result: 'ready',
      reasons: ['date_changed'],
    });
  });
  it('holds back anything that disagrees', () => {
    const reasons = (known: KnownMember, data = {}) => {
      const { result, reasons: found } = one(known, data);
      return [result, ...found];
    };
    expect(reasons(ada(), { fullName: 'Someone Else' })).toEqual(['conflict', 'name_differs']);
    expect(reasons(ada({ latest: { ...valid, status: 'expired', on: '2026-12-01' } }))).toEqual([
      'conflict',
      'same_date_differs',
    ]);
    expect(reasons(ada({ latest: valid }), { expiresOn: '' })).toEqual(['conflict', 'now_unclear']);
    expect(reasons(ada(), { expiresOn: '31/31/2027' })).toEqual(['rejected', 'bad_date']);
    expect(reasons(ada(), { globalId: '' })).toEqual(['rejected', 'no_global_id']);
  });
});

it('offers a decision only where one is safe', () => {
  const row = (result: (typeof importResults)[number], more: object = {}) => ({
    result,
    reasons: ['may_be_known'],
    memberId: null,
    candidates: [
      { memberId: 'free', reasons: ['name'], confidence: 'low' as const },
      { memberId: 'taken', reasons: ['name'], confidence: 'low' as const },
    ],
    ...more,
  });
  const people = new Map([
    ['free', { chapterId: null, verifiedGlobalId: null }],
    ['taken', { chapterId: 'ICF-1', verifiedGlobalId: 'G1' }],
  ]);
  expect(choicesFor('master_list', row('duplicate'), people)).toEqual({
    newPerson: true,
    samePerson: ['free'],
    leaveOut: true,
  });
  expect(choicesFor('global_report', row('duplicate'), people)).toEqual({
    newPerson: false,
    samePerson: ['free'],
    leaveOut: true,
  });
  const verified = [{ memberId: 'taken', reasons: ['global_id'], confidence: 'high' as const }];
  expect(choicesFor('master_list', row('duplicate', { candidates: verified }), people)).toEqual({
    newPerson: false,
    samePerson: [],
    leaveOut: true,
  });
  const named = row('conflict', { reasons: ['name_differs'], memberId: 'taken' });
  expect(choicesFor('global_report', named, people).samePerson).toEqual(['taken']);
  for (const [source, entry] of [
    ['master_list', named],
    ['global_report', row('conflict', { reasons: ['same_date_differs'], memberId: 'taken' })],
    ['master_list', row('held')],
    ['global_report', row('held')],
    ['master_list', row('rejected')],
    ['master_list', row('no_change')],
  ] as const)
    expect(choicesFor(source, entry, people)).toEqual({
      newPerson: false,
      samePerson: [],
      leaveOut: false,
    });
});
