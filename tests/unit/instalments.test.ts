import { describe, expect, it } from 'vitest';
import { partsLeft } from '@/modules/finance/instalments';

const parts = [
  { position: 1, amountMinor: 50_000n, dueOn: '2027-01-01' },
  { position: 2, amountMinor: 100_000n, dueOn: '2027-02-01' },
  { position: 3, amountMinor: 1n, dueOn: '2027-03-01' },
];
const total = 150_001n;

describe('what is left of agreed instalments', () => {
  it('always adds up to the balance, to the kobo, and the first open part comes next', () => {
    for (const balance of [total, 150_000n, 100_001n, 100_000n, 99_999n, 2n, 1n, 0n]) {
      const { parts: shown, next } = partsLeft(parts, total, balance);
      expect(shown.reduce((sum, part) => sum + part.leftMinor!, 0n)).toBe(balance);
      expect(next?.position ?? null).toBe(
        shown.find((part) => part.leftMinor! > 0n)?.position ?? null,
      );
    }
  });

  it('asks only for the rest of a part that was paid in part', () => {
    expect(partsLeft(parts, total, 120_001n).next).toMatchObject({
      position: 1,
      amountMinor: 20_000n,
    });
    expect(partsLeft(parts, total, 1n).next).toMatchObject({ position: 3, amountMinor: 1n });
  });

  it('has nothing next when all is paid, too much was paid, or more is owed than was agreed', () => {
    for (const balance of [0n, -5n, total + 1n])
      expect(partsLeft(parts, total, balance).next).toBeNull();
  });
});
