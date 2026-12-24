import { describe, expect, it } from 'vitest';
import { worstOf } from '@/modules/finance';
import {
  globalStatusNow,
  mergeHolds,
  refusedStep,
  statusFromEvidence,
  type ChapterStatus,
  type MergeSide,
} from '@/modules/identity/rules';
import { chapterStatuses } from '@/platform/database/schema';
import { standingFor } from '@/platform/permissions/standing';

// Written out by hand from docs/workflows.md, so that a mistake in the code is caught.
it('allows exactly the draft status steps by hand', () => {
  const allowed: Record<ChapterStatus, ChapterStatus[]> = {
    pending: [],
    active: ['suspended', 'closed'],
    lapsed: ['closed'],
    suspended: ['active', 'closed'],
    closed: [],
  };
  for (const from of chapterStatuses)
    for (const to of chapterStatuses)
      expect(refusedStep(from, to) === null, `${from} to ${to}`).toBe(allowed[from].includes(to));
  // Nobody activates or renews a membership by hand.
  expect(refusedStep('pending', 'active')).toBe('needs_payment');
  expect(refusedStep('lapsed', 'active')).toBe('needs_payment');
});

it('opens the member area by Chapter status and term, not by role alone', () => {
  const of = (status: ChapterStatus, inTerm: boolean) => standingFor({ status, inTerm });
  expect(of('active', true)).toBe('current');
  expect(of('active', false)).toBe('waiting');
  for (const inTerm of [true, false]) {
    expect(of('pending', inTerm)).toBe('waiting');
    expect(of('lapsed', inTerm)).toBe('waiting');
    expect(of('suspended', inTerm)).toBe('ended');
    expect(of('closed', inTerm)).toBe('ended');
  }
  expect(standingFor(undefined)).toBe('none');
});

describe('ICF Global status', () => {
  const finding = {
    status: 'valid',
    validUntil: '2026-06-30',
    reportDate: '2026-01-01',
    source: 'report',
    recordedAt: new Date(),
  } as const;

  it('never calls evidence valid when it does not say until when', () => {
    expect(statusFromEvidence(null, '2026-01-01')).toBe('unclear');
    expect(statusFromEvidence('2026-01-01', '2026-01-01')).toBe('valid');
    expect(statusFromEvidence('2025-12-31', '2026-01-01')).toBe('expired');
  });

  it('expires by itself when the date passes', () => {
    expect(globalStatusNow(undefined, '2026-01-01')).toBe('not_claimed');
    expect(globalStatusNow(finding, '2026-06-30')).toBe('valid');
    expect(globalStatusNow(finding, '2026-07-01')).toBe('expired');
    expect(globalStatusNow({ ...finding, status: 'unclear' }, '2026-01-01')).toBe('unclear');
  });
});

describe('joining two records', () => {
  const side = (more: Partial<MergeSide> = {}): MergeSide => ({
    chapterId: null,
    chapterStatus: 'pending',
    userId: null,
    verifiedGlobalId: null,
    claimedGlobalIds: [],
    joined: false,
    hasJoined: false,
    ...more,
  });
  const kept = side({ chapterId: 'C1', chapterStatus: 'active' });

  it('is free only with real evidence and nothing that contradicts it', () => {
    expect(mergeHolds(kept, side(), 'document', true)).toEqual([]);
    expect(mergeHolds(kept, side(), 'contact', false)).toEqual([]);
    const verified = { ...kept, verifiedGlobalId: 'G1' };
    expect(mergeHolds(verified, side({ claimedGlobalIds: [' g1'] }), 'global_id', false)).toEqual(
      [],
    );
  });

  it.each<[string, MergeSide, MergeSide, string, boolean]>([
    ['both_chapter_ids', kept, side({ chapterId: 'C2' }), 'document', true],
    ['keep_the_other', side(), side({ chapterId: 'C2' }), 'document', true],
    ['both_were_members', kept, side({ chapterStatus: 'lapsed' }), 'document', true],
    [
      'different_global_ids',
      { ...kept, verifiedGlobalId: 'G1' },
      side({ verifiedGlobalId: 'G2' }),
      'document',
      true,
    ],
    ['both_accounts', { ...kept, userId: 'a' }, side({ userId: 'b' }), 'document', true],
    ['already_joined', kept, side({ hasJoined: true }), 'document', true],
    ['name_or_email_only', kept, side(), 'name_or_email', true],
    ['document_missing', kept, side(), 'document', false],
    [
      'no_shared_global_id',
      { ...kept, claimedGlobalIds: ['G1'] },
      side({ claimedGlobalIds: ['G1'] }),
      'global_id',
      false,
    ],
  ])('is held: %s', (hold, one, two, basis, hasFile) => {
    expect(mergeHolds(one, two, basis, hasFile)).toEqual([hold]);
  });
});

it('never lets a paid invoice hide an unpaid one', () => {
  expect(worstOf([])).toBeNull();
  expect(worstOf(['paid', 'due', 'exempt'])).toBe('due');
  expect(worstOf(['paid', 'part_paid', 'overpaid'])).toBe('part_paid');
  expect(worstOf(['exempt', 'paid'])).toBe('paid');
});
