import type {
  duesPurposes,
  feeRule,
  feeSchedule,
  tierGlobalStatuses,
} from '@/platform/database/schema';

export type Schedule = typeof feeSchedule.$inferSelect;
export type FeeRule = typeof feeRule.$inferSelect;
export type FeePurpose = FeeRule['purpose'];
export type TierStatus = (typeof tierGlobalStatuses)[number];

const dues: readonly FeePurpose[] = [
  'membership',
  'joining',
  'renewal',
] satisfies readonly (typeof duesPurposes)[number][];
export const isDues = (purpose: FeePurpose) => dues.includes(purpose);
export const isAnnual = (purpose: FeePurpose) => purpose === 'membership' || purpose === 'renewal';

export type ScheduleProblem =
  | 'no_fees'
  | 'no_due_rule'
  | 'no_year'
  | 'year_without_dues'
  | 'tier_missing'
  | 'tier_not_needed'
  | 'shared_conditions'
  | 'joining_without_dues'
  | 'zero_fee';

/** What stops a schedule from being sent for approval. The database repeats these rules when it is approved. */
export function scheduleProblems(schedule: Schedule, rules: readonly FeeRule[]): ScheduleProblem[] {
  const found = new Set<ScheduleProblem>();
  if (!rules.length) found.add('no_fees');
  if ((schedule.dueOn === null) === (schedule.dueDays === null)) found.add('no_due_rule');
  const hasYear =
    schedule.renewalYear !== null && schedule.termStartsOn !== null && schedule.termEndsOn !== null;
  const hasDues = rules.some((rule) => isDues(rule.purpose));
  if (hasDues && !hasYear) found.add('no_year');
  if (!hasDues && (schedule.renewalYear ?? schedule.termStartsOn ?? schedule.termEndsOn) !== null)
    found.add('year_without_dues');
  for (const rule of rules) {
    if (rule.amountMinor <= 0n) found.add('zero_fee');
    const hasTier = rule.tierCode !== null && rule.tierName !== null;
    const statuses = rule.globalStatuses ?? [];
    if (isAnnual(rule.purpose) && !(hasTier && statuses.length)) found.add('tier_missing');
    if (rule.purpose === 'joining') {
      if (!hasTier) found.add('tier_missing');
      if (rule.globalStatuses) found.add('tier_not_needed');
      if (!rules.some((one) => one.purpose === 'membership' && one.tierCode === rule.tierCode))
        found.add('joining_without_dues');
    }
    if (!isDues(rule.purpose) && (rule.tierCode ?? rule.tierName ?? rule.globalStatuses) !== null)
      found.add('tier_not_needed');
    if (
      rules.some(
        (one) =>
          one.id !== rule.id &&
          one.purpose === rule.purpose &&
          (rule.purpose === 'joining'
            ? one.tierCode === rule.tierCode
            : statuses.some((status) => one.globalStatuses?.includes(status))),
      )
    )
      found.add('shared_conditions');
  }
  return [...found];
}

/** Whether two schedules would both price the same fee: the same dues of one year, or the same other fee. */
export const samePrice = (
  a: { schedule: Schedule; rules: readonly FeeRule[] },
  b: { schedule: Schedule; rules: readonly FeeRule[] },
) =>
  a.rules.some((mine) =>
    b.rules.some(
      (theirs) =>
        mine.purpose === theirs.purpose &&
        (isDues(mine.purpose)
          ? a.schedule.renewalYear === b.schedule.renewalYear
          : mine.code === theirs.code),
    ),
  );

/** Both days count. A missing end means that it goes on. */
export const overlap = (
  a: Pick<Schedule, 'effectiveFrom' | 'effectiveTo'>,
  b: Pick<Schedule, 'effectiveFrom' | 'effectiveTo'>,
) =>
  (a.effectiveTo === null || a.effectiveTo >= b.effectiveFrom) &&
  (b.effectiveTo === null || b.effectiveTo >= a.effectiveFrom);
export const inForce = (
  schedule: Pick<Schedule, 'status' | 'effectiveFrom' | 'effectiveTo'>,
  on: string,
) =>
  schedule.status === 'approved' &&
  schedule.effectiveFrom <= on &&
  (schedule.effectiveTo === null || schedule.effectiveTo >= on);

export type Tier = { annual: FeeRule; joining: FeeRule | null };

/** The one tier whose approved conditions fit. Never a guess: no tier, or more than one, is a hold. */
export function chooseTier(
  rules: readonly FeeRule[],
  purpose: 'membership' | 'renewal',
  status: TierStatus,
): Tier | 'no_tier' | 'several_tiers' {
  const fits = rules.filter(
    (rule) => rule.purpose === purpose && rule.globalStatuses?.includes(status),
  );
  if (fits.length !== 1) return fits.length ? 'several_tiers' : 'no_tier';
  const annual = fits[0]!;
  const joining =
    purpose === 'membership'
      ? rules.find((rule) => rule.purpose === 'joining' && rule.tierCode === annual.tierCode)
      : undefined;
  return { annual, joining: joining ?? null };
}
