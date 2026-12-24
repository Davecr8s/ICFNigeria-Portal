import { sql, type SQL } from 'drizzle-orm';
import { bigint, check, text, timestamp, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';

/** Stored in UTC. */
export const instant = (name: string) => timestamp(name, { withTimezone: true });
export const createdAt = () => instant('created_at').notNull().defaultNow();
export const updatedAt = () => instant('updated_at').notNull().defaultNow();

/** Random and meaningless, so it gives nothing away and never needs to change. */
export const key = () => uuid('id').primaryKey().defaultRandom();

/** Whole minor units, such as kobo. Always beside a currency. */
export const money = (name: string) => bigint(name, { mode: 'bigint' });
export const currency = () => text('currency').notNull();

export const currencyCheck = (name: string, column: AnyPgColumn) =>
  check(name, sql`${column} ~ '^[A-Z]{3}$'`);

export const oneOf = (name: string, column: AnyPgColumn, values: readonly string[]) =>
  check(name, sql`${column} in (${quoted(values)})`);

export const quoted = (values: readonly string[]): SQL =>
  sql.raw(values.map((value) => `'${value}'`).join(', '));

/** Limits a history table to the allowed steps. An empty `from` marks the first entry. */
export const steps = (
  name: string,
  from: AnyPgColumn,
  to: AnyPgColumn,
  allowed: Record<string, readonly string[]>,
) =>
  check(
    name,
    sql`(coalesce(${from}, ''), ${to}) in (${sql.raw(
      Object.entries(allowed)
        .flatMap(([start, ends]) => ends.map((end) => `('${start}', '${end}')`))
        .join(', '),
    )})`,
  );
