import { sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import { getEnv } from '@/platform/config/env';
import type { Executor, Transaction } from '@/platform/database/client';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { RecordError } from './errors';

/** Closed: nothing can be read, added or downloaded. What was recorded stays. */
export const minutesOpen = () => getEnv().MINUTES_MODE === 'open';

/** Every command and query checks for itself, whatever the page has already checked. */
export function authorise(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new RecordError('not_allowed');
  if (!minutesOpen()) throw new RecordError('closed');
}
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new RecordError('invalid_input');
  return result.data;
}
export const reason = z.string().trim().min(5).max(1000);
/** An empty field of a form counts as left out. */
export const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' || value === undefined ? null : value), schema.nullable());

/** Today in Lagos, which is one hour ahead of UTC all year. */
export const today = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
/** Something that has happened. */
export const pastDay = z.iso.date().refine((day) => day <= today());

type Target = 'minutes' | 'decision' | 'page' | 'approval';
export const audit = (
  db: Executor,
  actor: Actor,
  action: string,
  target: readonly [Target, string],
  more: { reason?: string; metadata?: Record<string, string | number | boolean | null> } = {},
) =>
  recordAudit(db, {
    actorId: actor.userId,
    action,
    targetType: target[0],
    targetId: target[1],
    ...more,
  });

/** Changes of one record follow each other. The rows themselves can never be updated, so they cannot be locked. */
export const lockRecord = (tx: Transaction, id: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`governance:${id}`}, 0))`);

export const pageSize = 25;
export type RecordFilter = {
  q: string;
  status: string;
  from: string | null;
  to: string | null;
  page: number;
};
const text = z.string().trim();
/** Reads what somebody chose in the address. Anything malformed counts as not chosen. */
export const readFilter = (
  params: Record<string, string | string[] | undefined>,
  statuses: readonly string[],
): RecordFilter =>
  z
    .object({
      q: text.max(100).catch(''),
      status: text.refine((value) => statuses.includes(value)).catch(''),
      from: z.iso.date().nullable().catch(null),
      to: z.iso.date().nullable().catch(null),
      page: z.coerce.number().int().min(1).max(10_000).catch(1),
    })
    .parse(params);
/** For the history: which filters were used, never the words somebody typed. */
export const filterFacts = (filter: RecordFilter) => ({
  searched: filter.q !== '',
  status: filter.status || 'all',
  from: filter.from,
  to: filter.to,
  page: filter.page,
});
export const contains = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;
export const between = (
  day: AnyPgColumn | SQL,
  filter: Pick<RecordFilter, 'from' | 'to'>,
): SQL[] => [
  ...(filter.from ? [sql`${day} >= ${filter.from}`] : []),
  ...(filter.to ? [sql`${day} <= ${filter.to}`] : []),
];
