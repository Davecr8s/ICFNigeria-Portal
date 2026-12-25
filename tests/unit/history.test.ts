import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  moneyOf,
  planRow,
  readMoney,
  sortFile,
  splitEmpty,
  type Context,
} from '@/modules/membership/earlier-rows';
import { assertExact, sumUp } from '@/modules/membership/earlier';
import {
  choicesFor,
  guessColumn,
  importFields,
  pickColumns,
  type ImportSource,
  type KnownMember,
} from '@/modules/membership/import-rows';
import { readCsv } from '@/platform/files/csv';

const person = (id: string, name: string, more: Partial<KnownMember> = {}): KnownMember => ({
  id,
  name,
  emails: [],
  chapterId: id.toUpperCase(),
  verifiedGlobalId: null,
  claimedGlobalIds: [],
  currentMember: false,
  latest: null,
  ...more,
});
const ada = person('a-1', 'Ada Example', { emails: ['ada@example.test'], verifiedGlobalId: 'G1' });
const bayo = person('b-1', 'Bayo Sample');
const base: Context = { fileDate: '2026-11-30', format: 'dmy', currency: 'NGN' };
const sort = (
  source: ImportSource,
  rows: Record<string, string>[],
  context: Partial<Context> = {},
  members = [ada, bayo],
) =>
  sortFile(
    source,
    rows.map((data, at) => ({ number: at + 2, data, broken: [] })),
    members,
    { ...base, ...context },
  );
const said = (readings: ReturnType<typeof sort>) =>
  readings.map((one) => [one.result, ...one.reasons]);
const paid = (more: Record<string, string> = {}) => ({
  sourceReference: 'P1',
  paidOn: '31/01/2025',
  amount: '5,000.00',
  chapterId: 'A-1',
  fullName: 'Ada Example',
  ...more,
});

describe('money in an old file', () => {
  it.each([
    ['25,000.50', 2500050n],
    ['-1,500.00', -150000n],
    ['(1,500.00)', -150000n],
    ['0.00', 0n],
    ['0', 0n],
    ['1.234,56', null],
    ['5e3', null],
    ['12.345', null],
    ['NGN 5', null],
    ['--5', null],
    ['', null],
  ])('reads %j as %s', (text, minor) => expect(readMoney(text)).toBe(minor));

  it('never supplies a date or a currency that is not there', () => {
    expect(moneyOf('payment_history', paid({ paidOn: '' }), base)).toEqual({
      period: 'unknown',
      currency: 'NGN',
      amountMinor: 500000n,
    });
    expect(moneyOf('payment_history', paid(), { ...base, currency: null })).toBeNull();
  });

  it('turns a balance round only when a person said what a plain number means', () => {
    const row = { amount: '10.00' };
    const read = (positiveMeans: 'owes' | 'credit') =>
      moneyOf('opening_balance', row, { ...base, positiveMeans })?.amountMinor;
    expect([read('owes'), read('credit')]).toEqual([1000n, -1000n]);
  });

  it('stops when the totals afterwards are not the totals before plus what was added', () => {
    const sum = (amountMinor: bigint, period = '2025') =>
      sumUp([{ period, currency: 'NGN', amountMinor }]);
    expect(() => assertExact([], [], [])).not.toThrow();
    expect(() => assertExact(sum(5n), sum(3n), [{ ...sum(8n)[0]!, rows: 2 }])).not.toThrow();
    expect(() => assertExact(sum(5n), sum(3n), [{ ...sum(9n)[0]!, rows: 2 }])).toThrow('totals');
    expect(() => assertExact(sum(5n), sum(3n), [{ ...sum(8n)[0]!, rows: 1 }])).toThrow('totals');
    expect(() => assertExact([], sum(3n, '2024'), sum(3n))).toThrow('totals');
  });
});

describe('earlier payments', () => {
  it('waits for whatever is missing and refuses what cannot be right', () => {
    expect(
      said(
        sort('payment_history', [
          paid(),
          paid({ sourceReference: '' }),
          paid({ sourceReference: 'P3', paidOn: '' }),
          paid({ sourceReference: 'P4', amount: '' }),
          paid({ sourceReference: 'P5', amount: '0.00' }),
          paid({ sourceReference: 'P6', amount: '-5.00' }),
          paid({ sourceReference: 'P7', paidOn: '01/12/2026' }),
          paid({ sourceReference: 'P8', paidOn: '31/02/2025' }),
          paid({ sourceReference: 'P9', currency: 'naira' }),
        ]),
      ),
    ).toEqual([
      ['ready', 'earlier_payment'],
      ['held', 'no_reference'],
      ['held', 'no_date'],
      ['held', 'no_amount'],
      ['rejected', 'bad_amount'],
      ['rejected', 'bad_amount'],
      ['rejected', 'after_file_date'],
      ['rejected', 'bad_date'],
      ['rejected', 'bad_currency'],
    ]);
    expect(said(sort('payment_history', [paid()], { currency: null }))).toEqual([
      ['held', 'no_currency'],
    ]);
  });

  it('matches by exact ID only, and offers anyone else as a suggestion', () => {
    const rows = sort('payment_history', [
      paid({ sourceReference: '1', chapterId: '', globalId: 'g1', amount: '1' }),
      paid({ sourceReference: '2', chapterId: '', amount: '2' }),
      paid({ sourceReference: '3', chapterId: 'Z-9', fullName: 'Nobody Known', amount: '3' }),
      paid({ sourceReference: '4', fullName: 'Somebody Else', amount: '4' }),
      paid({ sourceReference: '5', chapterId: 'B-1', globalId: 'G1', amount: '5' }),
    ]);
    expect(said(rows)).toEqual([
      ['ready', 'earlier_payment'],
      ['duplicate', 'may_be_known'],
      ['held', 'nobody_found', 'chapter_id_not_known'],
      ['conflict', 'name_differs'],
      ['conflict', 'ids_disagree'],
    ]);
    const people = new Map([ada, bayo].map((one) => [one.id, one]));
    const choices = rows.map((row) => choicesFor('payment_history', row, people));
    expect(choices.map((one) => one.samePerson)).toEqual([[], ['a-1'], [], ['a-1'], []]);
    expect(choices.some((one) => one.newPerson)).toBe(false);
  });

  it('adds nothing twice: the same reference, another reference, or money the portal recorded', () => {
    const held = {
      memberId: 'a-1',
      sourceReference: 'P1',
      paidOn: '2025-01-31',
      amountMinor: 500000n,
      currency: 'NGN',
      receiptNumber: null,
    };
    const one = (more: Record<string, string>, context: Partial<Context> = {}) =>
      said(sort('payment_history', [paid(more)], { earlier: [held], ...context }))[0];
    expect(one({})).toEqual(['no_change']);
    expect(one({ amount: '5,000.01' })).toEqual(['conflict', 'reference_differs']);
    expect(one({ receiptNumber: 'R1' })).toEqual(['conflict', 'reference_differs']);
    expect(one({ sourceReference: 'P2' })).toEqual(['conflict', 'looks_repeated']);
    expect(one({ sourceReference: 'x9' }, { recorded: new Set(['X9']) })).toEqual([
      'conflict',
      'already_recorded',
    ]);
    const twice = sort('payment_history', [paid(), paid({ sourceReference: 'p1 ' })]);
    expect(said(twice)).toEqual([
      ['rejected', 'repeated_reference'],
      ['rejected', 'repeated_reference'],
    ]);
  });
});

describe('opening balances', () => {
  const row = (amount: string, chapterId = 'A-1') => ({ chapterId, amount });
  it('allows nothing owed and money held, and one balance for each person and currency', () => {
    expect(
      said(sort('opening_balance', [row('0.00'), row('-5.00', 'B-1')], { positiveMeans: 'owes' })),
    ).toEqual([
      ['ready', 'opening_balance'],
      ['ready', 'opening_balance'],
    ]);
    expect(said(sort('opening_balance', [row('1'), row('2'), row('')]))).toEqual([
      ['conflict', 'second_balance'],
      ['conflict', 'second_balance'],
      ['held', 'no_amount'],
    ]);
    const balances = [{ memberId: 'a-1', asAt: '2026-11-30', amountMinor: 100n, currency: 'NGN' }];
    expect(said(sort('opening_balance', [row('1')], { balances }))).toEqual([['no_change']]);
    expect(said(sort('opening_balance', [row('2')], { balances }))).toEqual([
      ['conflict', 'balance_differs'],
    ]);
  });
});

describe('old membership forms', () => {
  it('fills only what is empty, and leaves people who sign in alone', () => {
    const row = (more: Record<string, string>) => ({
      chapterId: 'B-1',
      fullName: 'Bayo Sample',
      ...more,
    });
    const one = (more: Record<string, string>, members = [ada, bayo]) =>
      said(sort('historic_form', [row(more)], {}, members))[0];
    expect(one({ email: 'b@example.test', phone: '08030000001', credential: 'ACC' })).toEqual([
      'ready',
      'fills_email',
      'fills_phone',
      'fills_credential',
    ]);
    expect(one({})).toEqual(['no_change']);
    expect(one({ phone: '12' })).toEqual(['rejected', 'bad_phone']);
    expect(one({ chapterId: 'A-1', fullName: 'Ada Example', email: 'x@example.test' })).toEqual([
      'conflict',
      'email_differs',
    ]);
    expect(one({ phone: '08030000001' }, [{ ...bayo, hasAccount: true }])).toEqual([
      'held',
      'has_account',
    ]);
  });
});

describe('the January register', () => {
  const sheet = (source: ImportSource, file: string, first: string, context = {}) => {
    const csv = readCsv(readFileSync(`tests/fixtures/migration/${file}.csv`, 'utf8'), first);
    if (!csv.ok) throw new Error(csv.problem);
    const columns = Object.fromEntries(
      Object.entries(importFields[source]).map(([name, rule]) => [
        name,
        guessColumn(rule, csv.headings),
      ]),
    );
    // Every column is recognised from the register's own headings.
    expect(Object.values(columns)).not.toContain('');
    const { used, empty } = splitEmpty(source, pickColumns(csv.headings, csv.rows, columns));
    const members = ['Ada Rehearsal', 'Bayo Dryrun', 'Chidi Throwaway'].map((name, at) =>
      person(`mig-00${at + 1}`, name),
    );
    return {
      row: csv.headingRow,
      empty,
      read: sortFile(source, used, members, { ...base, fileDate: '2026-12-20', ...context }),
    };
  };
  it('finds the headings under the title, skips the printed numbers and compares the sheets', () => {
    const renewals = sheet('interim_renewals', 'register-renewals', 'Renewal reference');
    expect([renewals.row, renewals.empty]).toEqual([4, 2]);
    expect(said(renewals.read)).toEqual([
      ['ready', 'agrees'],
      ['ready', 'agrees'],
      ['ready', 'agrees'],
      ['held', 'nobody_found'],
    ]);
    const context = { renewals: renewals.read };
    const payments = sheet('interim_payments', 'register-payments', 'Payment number', context);
    expect(payments.empty).toBe(1);
    expect(said(payments.read)).toEqual([
      ['ready', 'agrees'],
      ['ready', 'agrees'],
      ['held', 'not_on_statement', 'not_checked'],
      ['held', 'no_such_renewal'],
    ]);
    expect(payments.read[0]!.notes).toEqual(['receipt_kept']);
    const more = { payments: payments.read };
    const unmatched = sheet('interim_unmatched', 'register-unmatched', 'Item number', more);
    expect(said(unmatched.read)).toEqual([
      ['ready', 'agrees'],
      ['held', 'still_open'],
    ]);
    const alone = sheet('interim_payments', 'register-payments', 'Payment number');
    expect(new Set(alone.read.map((one) => one.reasons[0]))).toEqual(
      new Set(['no_renewals_sheet']),
    );
  });

  it('counts a payment only by the rules of the register', () => {
    const renewals = sort('interim_renewals', [
      {
        renewalReference: 'R1',
        fullName: 'Ada Example',
        chapterId: 'A-1',
        amount: '5',
        confirmedBy: 'x',
        paidOn: '01/11/2026',
      },
    ]);
    const good = {
      sourceReference: 'P1',
      paidOn: '02/11/2026',
      renewalReference: 'r1',
      amount: '5',
      bankReference: 'B1',
      onStatement: 'Yes',
      checkedBy: 'One',
      fromUnmatched: 'No',
      financeApproval: '',
      presidentApproval: '',
      receiptNumber: '',
    };
    const one = (more: Record<string, string>, context: Partial<Context> = {}) =>
      said(sort('interim_payments', [{ ...good, ...more }], { renewals, ...context }))[0];
    expect(one({})).toEqual(['ready', 'agrees']);
    expect(one({ fromUnmatched: 'Yes', financeApproval: 'One' })).toEqual([
      'held',
      'needs_two_approvals',
    ]);
    expect(one({ fromUnmatched: 'Yes', financeApproval: 'One', presidentApproval: 'one' })).toEqual(
      ['held', 'needs_two_approvals'],
    );
    expect(one({ onStatement: 'No', receiptNumber: 'R1' })).toEqual([
      'conflict',
      'receipt_too_early',
      'not_on_statement',
    ]);
    expect(one({ counted: 'No' })).toEqual(['conflict', 'counted_differs']);
    expect(one({}, { recorded: new Set(['B1']) })).toEqual(['conflict', 'already_recorded']);
    const two = sort('interim_payments', [good, { ...good, sourceReference: 'P2' }], { renewals });
    expect(said(two)).toEqual([
      ['held', 'repeated_bank_reference'],
      ['held', 'repeated_bank_reference'],
    ]);
  });
});

it('leaves a row out unless it is plain or a person decided', () => {
  const row = (result: 'ready' | 'held' | 'duplicate' | 'no_change') => ({
    result,
    memberId: 'a-1',
    reasons: result === 'held' ? ['still_open'] : [],
  });
  expect(planRow('payment_history', row('held')).outcome).toBe('left_out');
  // Only a transfer without an owner is kept, and only in its own list.
  expect(planRow('interim_unmatched', row('held')).outcome).toBe('unmatched_listed');
  expect(planRow('interim_unmatched', { ...row('held'), reasons: ['no_amount'] }).outcome).toBe(
    'left_out',
  );
  expect(planRow('interim_unmatched', row('ready')).outcome).toBe('no_change');
  expect(planRow('payment_history', row('duplicate')).outcome).toBe('left_out');
  expect(planRow('payment_history', row('no_change')).outcome).toBe('no_change');
  expect(
    planRow('payment_history', row('duplicate'), { decision: 'same_person', memberId: 'b-1' }),
  ).toEqual({ outcome: 'payment_recorded', memberId: 'b-1' });
  expect(
    planRow('payment_history', row('ready'), { decision: 'leave_out', memberId: null }).outcome,
  ).toBe('left_out');
});
