import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import type { Executor } from '@/platform/database/client';
import { feeRule, feeSchedule } from '@/platform/database/schema';

/**
 * Whether approved fees for joining exist on a date (YYYY-MM-DD). Until they do, an approved application
 * is held and nothing may be invoiced (D02).
 */
export async function joiningFeesApproved(db: Executor, on: string): Promise<boolean> {
  const rows = await db
    .select({ id: feeRule.id })
    .from(feeRule)
    .innerJoin(feeSchedule, eq(feeSchedule.id, feeRule.scheduleId))
    .where(
      and(
        eq(feeSchedule.status, 'approved'),
        inArray(feeRule.purpose, ['joining', 'membership']),
        lte(feeSchedule.effectiveFrom, on),
        or(isNull(feeSchedule.effectiveTo), gte(feeSchedule.effectiveTo, on)),
      ),
    )
    .limit(1);
  return rows.length > 0;
}
