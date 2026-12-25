import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Executor } from '@/platform/database/client';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { FinanceError } from './errors';

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new FinanceError('not_allowed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new FinanceError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(1000);

export const invoicesOpen = () => getEnv().INVOICES_MODE === 'open';
export const renewalsOpen = () => invoicesOpen() && getEnv().RENEWALS_MODE === 'open';

/** Instalments, extra money, refunds, chargebacks and reversals. DRAFT rules until D07. */
export const correctionsOpen = () => invoicesOpen() && getEnv().CORRECTIONS_MODE === 'open';

/** Bank transfers and who approves them. DRAFT rules until D08 and D27. */
export const transfersOpen = () => invoicesOpen() && getEnv().TRANSFERS_MODE === 'open';

/** Payout reports, matching with the bank, and differences. DRAFT until ICF Nigeria names who agrees (D30). */
export const reconciliationOpen = () => invoicesOpen() && getEnv().RECONCILIATION_MODE === 'open';

/** The day in Lagos. A fee, a due date and a term are days there, not in UTC. */
export const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const audit = (
  db: Executor,
  actorId: string | null,
  target: readonly [type: string, id: string],
  action: string,
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) => recordAudit(db, { actorId, action, targetType: target[0], targetId: target[1], ...more });

/**
 * Someone is paying this invoice online, or the provider reported money that is not posted yet. Until that is
 * settled, a second payment could take the money twice, and an exemption could excuse what was paid.
 * Give a column with its table name in raw SQL: the query builder can drop the name, and the inner table has
 * an `invoice_id` too.
 */
export const paymentOnItsWay = (invoiceId: string | SQL) => sql<boolean>`exists (
  select 1 from payment_attempt a where a.invoice_id = ${invoiceId} and (a.status in ('started', 'pending')
    or (a.status = 'mismatched' and not exists (select 1 from exception_closure c
      where c.attempt_id = a.id and c.closed_at is not null))
    or (a.status = 'verified' and not exists (select 1 from payment p where p.attempt_id = a.id))))`;

export async function hasPaymentOnItsWay(db: Executor, invoiceId: string): Promise<boolean> {
  const { rows } = await db.execute<{ found: boolean }>(
    sql`select ${paymentOnItsWay(invoiceId)} as found`,
  );
  return rows[0]!.found;
}

/** The name of the database rule that refused a row, if one did. */
export const violated = (error: unknown) =>
  (error as { cause?: { constraint?: string } }).cause?.constraint;
