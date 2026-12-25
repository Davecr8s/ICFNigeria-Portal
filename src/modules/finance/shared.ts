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

/** The name of the database rule that refused a row, if one did. */
export const violated = (error: unknown) =>
  (error as { cause?: { constraint?: string } }).cause?.constraint;
