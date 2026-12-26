import { sql } from 'drizzle-orm';
import { assertNoTestIdentities } from '../auth/test-identity';
import { getDatabase, type Executor } from '../database/client';
import { environmentMark } from '../database/schema';
import { logger } from '../logging/logger';
import { getEnv, type Env } from './env';

/**
 * The rules in the database hold only for the limited login. The one that owns the tables could switch them off, so the
 * portal does not run with it.
 */
export async function assertLimitedLogin(executor: Executor): Promise<void> {
  const { rows } = await executor.execute<{ strong: boolean }>(sql`
    select r.rolsuper or r.rolcreaterole or r.rolcreatedb or r.rolbypassrls or r.rolreplication
      or has_schema_privilege(current_user, 'public', 'create')
      or has_table_privilege(current_user, 'audit_event', 'update, delete, truncate, trigger')
      or exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public', 'pgboss') and c.relkind in ('r', 'p')
          and pg_has_role(current_user, c.relowner, 'member')) as strong
    from pg_roles r where r.rolname = current_user`);
  if (rows[0]?.strong !== false)
    throw new Error('Refusing to run: the login in DATABASE_URL has too many rights');
}

/** A copy of production that is restored elsewhere must not send its emails or take payments there. */
export async function assertOwnDatabase(
  executor: Executor,
  environment: Env['APP_ENV'],
): Promise<void> {
  const [mark] = await executor.select({ name: environmentMark.name }).from(environmentMark);
  if (mark?.name !== environment)
    throw new Error(
      `Refusing to run in ${environment}: the database belongs to ${mark?.name ?? 'no environment'}`,
    );
}

/** Runs before the app or worker accepts work. Any problem stops the process. */
export async function checkStartup(): Promise<void> {
  try {
    const { APP_ENV } = getEnv();
    await assertLimitedLogin(getDatabase());
    await assertNoTestIdentities(getDatabase(), APP_ENV);
    await assertOwnDatabase(getDatabase(), APP_ENV);
    logger.info({ environment: APP_ENV }, 'settings validated');
  } catch (error) {
    // Written directly so the message is flushed before the process ends.
    const { message, cause } = error as Error;
    process.stderr.write(`${cause ? 'The database could not be checked' : message}\n`);
    process.exit(1);
  }
}
