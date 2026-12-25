import { describe, expect, it } from 'vitest';
import { readPayout } from '@/modules/finance/payouts';

// Every line is invented. The payment provider has not given a sample (D09).
const heading = 'Reference,Paid on,Kind,Currency,Gross,Fees,Net';
const problem = (...rows: string[]) => {
  try {
    readPayout([heading, ...rows].join('\n'));
    return 'accepted';
  } catch (error) {
    const { code, detail } = error as { code: string; detail?: string };
    return detail ? `${code}: ${detail}` : code;
  }
};

describe('reading a payout report', () => {
  it('reads payments, money taken back and other lines', () => {
    const text = [
      heading,
      'PAY-1,2026-01-31,payment,NGN,"1,000.00",15.50,984.50',
      'PAY-1,01/02/2026,Refund,NGN,-200,0,-200',
      'FEE-1,2026-02-01,other,NGN,0,10,-10',
    ].join('\n');
    expect(readPayout(text)).toMatchObject([
      { row: 2, kind: 'payment', grossMinor: 100_000n, feeMinor: 1_550n, netMinor: 98_450n },
      { row: 3, kind: 'refund', paidOn: '2026-02-01', netMinor: -20_000n },
      { row: 4, kind: 'other', grossMinor: 0n, feeMinor: 1_000n, netMinor: -1_000n },
    ]);
  });

  it.each([
    ['fees that do not add up', 'PAY-1,2026-01-31,payment,NGN,100,1,98'],
    ['a payment below nothing', 'PAY-1,2026-01-31,payment,NGN,-100,0,-100'],
    ['a refund above nothing', 'PAY-1,2026-01-31,refund,NGN,100,0,100'],
    ['a dispute above nothing', 'PAY-1,2026-01-31,dispute,NGN,100,0,100'],
    ['a kind nobody knows', 'PAY-1,2026-01-31,bonus,NGN,100,0,100'],
    ['a formula as the reference', '=1+1,2026-01-31,payment,NGN,100,0,100'],
    ['an amount that is missing', 'PAY-1,2026-01-31,payment,NGN,100,,100'],
    ['a currency in small letters', 'PAY-1,2026-01-31,payment,ngn,100,0,100'],
    ['a cell too many', 'PAY-1,2026-01-31,payment,NGN,100,0,100,x'],
  ])('refuses %s', (_, row) => expect(problem(row)).toBe('payout_row: row 2'));

  it('refuses the same line twice, a second currency and other headings', () => {
    const row = 'PAY-1,2026-01-31,payment,NGN,100,0,100';
    expect(problem(row, row)).toBe('payout_row: row 3');
    expect(problem(row, row.replace('PAY-1', 'PAY-2').replace('NGN', 'USD'))).toBe(
      'payout_row: row 3',
    );
    expect(() => readPayout('Reference,Amount\nPAY-1,100')).toThrow('payout_headings');
  });
});
