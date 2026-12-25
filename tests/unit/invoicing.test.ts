import { describe, expect, it } from 'vitest';
import { formatMoney, parseAmount } from '@/modules/finance';
import {
  chooseTier,
  overlap,
  samePrice,
  scheduleProblems,
  type FeeRule,
  type Schedule,
} from '../../src/modules/finance/fee-rules';

// Every fee, tier and date here is invented. ICF Nigeria has decided none of them (D02, D03).
const schedule = (more: Partial<Schedule> = {}): Schedule => ({
  id: 's',
  name: 'Invented',
  version: 1,
  currency: 'NGN',
  effectiveFrom: '2031-01-01',
  effectiveTo: null,
  status: 'draft',
  draftedBy: 'u',
  approvalRequestId: null,
  approvedAt: null,
  createdAt: new Date(),
  renewalYear: 2031,
  termStartsOn: '2031-01-01',
  termEndsOn: '2031-12-31',
  dueOn: null,
  dueDays: 14,
  ...more,
});
let next = 0;
const fee = (more: Partial<FeeRule> = {}): FeeRule => ({
  id: String(++next),
  scheduleId: 's',
  code: `C${next}`,
  purpose: 'membership',
  description: 'Invented',
  amountMinor: 100n,
  tierCode: 'A',
  tierName: 'Tier A',
  globalStatuses: ['valid'],
  ...more,
});
const plain = { tierCode: null, tierName: null, globalStatuses: null } as const;

describe('money', () => {
  it.each([
    ['1', 100n],
    ['1500', 150_000n],
    ['1,500.5', 150_050n],
    [' 25,000.50 ', 2_500_050n],
    ['999999999999.99', 99_999_999_999_999n],
  ])('reads %s exactly', (text, minor) => expect(parseAmount(text)).toBe(minor));

  it.each(['', '0', '0.00', '-5', '1.005', '1,50', '1e3', 'NaN', '٣', '10 000', '₦50', '1.', '.5'])(
    'refuses %s',
    (text) => expect(parseAmount(text)).toBeNull(),
  );

  it('writes every unit back, without rounding', () => {
    expect(formatMoney(2_500_050n, 'NGN')).toBe('NGN 25,000.50');
    expect(formatMoney(5n, 'NGN')).toBe('NGN 0.05');
    expect(formatMoney(-150_000n, 'NGN')).toBe('NGN -1,500.00');
    expect(formatMoney(9_007_199_254_740_993n, 'NGN')).toBe('NGN 90,071,992,547,409.93');
  });
});

describe('what a schedule needs before approval', () => {
  it('accepts complete dues, and other fees without a year', () => {
    const rules = [
      fee(),
      fee({ tierCode: 'B', tierName: 'Tier B', globalStatuses: ['expired', 'not_claimed'] }),
      fee({ purpose: 'joining', globalStatuses: null }),
      fee({ purpose: 'renewal' }),
      fee({ purpose: 'other', ...plain }),
    ];
    expect(scheduleProblems(schedule(), rules)).toEqual([]);
    const noYear = { renewalYear: null, termStartsOn: null, termEndsOn: null };
    expect(scheduleProblems(schedule(noYear), [fee({ purpose: 'event', ...plain })])).toEqual([]);
  });

  it.each<[string, Partial<Schedule>, FeeRule[]]>([
    ['no_fees', {}, []],
    ['no_due_rule', { dueDays: null }, [fee()]],
    ['no_year', { termEndsOn: null }, [fee()]],
    ['year_without_dues', {}, [fee({ purpose: 'event', ...plain })]],
    ['tier_missing', {}, [fee({ globalStatuses: [] })]],
    ['tier_missing', {}, [fee({ tierName: null })]],
    ['tier_not_needed', {}, [fee(), fee({ purpose: 'other' })]],
    [
      'shared_conditions',
      {},
      [fee(), fee({ tierCode: 'B', globalStatuses: ['valid', 'expired'] })],
    ],
    [
      'joining_without_dues',
      {},
      [fee(), fee({ purpose: 'joining', tierCode: 'B', globalStatuses: null })],
    ],
    ['zero_fee', {}, [fee({ amountMinor: 0n })]],
  ])('finds %s', (problem, more, rules) => {
    expect(scheduleProblems(schedule(more), rules)).toContain(problem);
  });
});

describe('the tier', () => {
  const rules = [
    fee({ id: 'valid', amountMinor: 1n }),
    fee({ id: 'lapsed', tierCode: 'B', globalStatuses: ['expired'], amountMinor: 2n }),
    fee({ id: 'join-b', purpose: 'joining', tierCode: 'B', globalStatuses: null }),
    fee({ id: 'renew', purpose: 'renewal', tierCode: 'C', globalStatuses: ['valid'] }),
  ];
  it('follows the approved condition and nothing else', () => {
    expect(chooseTier(rules, 'membership', 'valid')).toMatchObject({
      annual: { id: 'valid' },
      joining: null,
    });
    expect(chooseTier(rules, 'membership', 'expired')).toMatchObject({
      annual: { id: 'lapsed' },
      joining: { id: 'join-b' },
    });
    expect(chooseTier(rules, 'renewal', 'valid')).toMatchObject({
      annual: { id: 'renew' },
      joining: null,
    });
  });
  it('is never guessed when none or several fit', () => {
    expect(chooseTier(rules, 'membership', 'not_claimed')).toBe('no_tier');
    expect(chooseTier([...rules, fee()], 'membership', 'valid')).toBe('several_tiers');
  });
});

it('sees when two schedules price the same fee on the same day', () => {
  const at = (effectiveFrom: string, effectiveTo: string | null) => ({
    effectiveFrom,
    effectiveTo,
  });
  expect(overlap(at('2031-01-01', '2031-01-31'), at('2031-01-31', null))).toBe(true);
  expect(overlap(at('2031-01-01', '2031-01-31'), at('2031-02-01', null))).toBe(false);
  expect(overlap(at('2031-01-01', null), at('2035-01-01', null))).toBe(true);
  const dues = { schedule: schedule(), rules: [fee()] };
  expect(samePrice(dues, { schedule: schedule(), rules: [fee()] })).toBe(true);
  expect(samePrice(dues, { schedule: schedule({ renewalYear: 2032 }), rules: [fee()] })).toBe(
    false,
  );
  const other = (code: string) => ({
    schedule: schedule({ renewalYear: null }),
    rules: [fee({ purpose: 'other', code, ...plain })],
  });
  expect(samePrice(other('X'), other('X'))).toBe(true);
  expect(samePrice(other('X'), other('Y'))).toBe(false);
});
