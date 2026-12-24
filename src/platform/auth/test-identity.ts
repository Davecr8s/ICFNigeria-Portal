import { sql } from 'drizzle-orm';
import type { Env } from '../config/env';
import type { Executor } from '../database/client';
import { user } from '../database/schema';

export const isDeployed = (environment: Env['APP_ENV']) =>
  environment === 'staging' || environment === 'production';

/** Addresses reserved for tests and documentation (RFC 2606). They can never belong to a real person. */
const reserved = '(\\.(test|example|invalid|localhost)|@([^@]+\\.)?example\\.(com|net|org))$';

export const isTestIdentity = (email: string) => new RegExp(reserved, 'i').test(email.trim());

/** Refuses to run staging or production on a database that holds an invented account. */
export async function assertNoTestIdentities(executor: Executor, environment: Env['APP_ENV']) {
  if (!isDeployed(environment)) return;
  const found = await executor
    .select({ id: user.id })
    .from(user)
    .where(sql`${user.email} ~* ${reserved}`)
    .limit(1);
  if (found.length) throw new Error(`Refusing to run in ${environment}: a test account exists`);
}
