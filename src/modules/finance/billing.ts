import { inArray } from 'drizzle-orm';
import type { Executor } from '@/platform/database/client';
import { invoiceBalance, type billingStatuses } from '@/platform/database/schema';

export type BillingStatus = (typeof billingStatuses)[number];

/** What needs attention first decides the answer, so that one paid invoice never hides an unpaid one. */
const order: readonly BillingStatus[] = ['due', 'part_paid', 'overpaid', 'paid', 'exempt'];
export const worstOf = (statuses: readonly BillingStatus[]) =>
  order.find((status) => statuses.includes(status)) ?? null;

/** Billing status of member records taken together. Null means that nothing was ever invoiced. */
export async function billingStatusOf(
  db: Executor,
  memberIds: readonly string[],
): Promise<BillingStatus | null> {
  if (!memberIds.length) return null;
  const rows = await db
    .select({ status: invoiceBalance.billingStatus })
    .from(invoiceBalance)
    .where(inArray(invoiceBalance.memberId, [...memberIds]));
  return worstOf(rows.map((row) => row.status));
}
