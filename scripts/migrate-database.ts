import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, escapeIdentifier } from 'pg';
import { PgBoss } from 'pg-boss';
import {
  failedQueue,
  failedQueueOptions,
  queueNames,
  queueOptions,
} from '../src/platform/jobs/queues';

/**
 * Applies migrations as the owner role, creates job queues, then grants the app role
 * only the rights it needs. Safe to run repeatedly.
 */
export async function migrateDatabase(ownerUrl: string, appUrl: string): Promise<void> {
  const appRole = decodeURIComponent(new URL(appUrl).username);
  const ownerRole = decodeURIComponent(new URL(ownerUrl).username);
  if (!appRole || appRole === ownerRole)
    throw new Error('DATABASE_URL and DATABASE_MIGRATION_URL must use different roles');

  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    // One migration run at a time, even if two deployments overlap.
    await client.query('select pg_advisory_lock(72419001)');
    await migrate(drizzle(client), { migrationsFolder: 'db/migrations' });

    const boss = new PgBoss({ connectionString: ownerUrl, supervise: false, schedule: false });
    boss.on('error', (error) => console.error(error.message));
    await boss.start();
    try {
      for (const name of queueNames) {
        for (const [queue, options] of [
          [failedQueue(name), failedQueueOptions(name)],
          [name, { ...queueOptions, deadLetter: failedQueue(name) }],
        ] as const) {
          if (await boss.getQueue(queue)) await boss.updateQueue(queue, options);
          else await boss.createQueue(queue, options);
        }
      }
    } finally {
      await boss.stop();
    }

    const role = escapeIdentifier(appRole);
    await client.query(`
      begin;
      grant usage on schema public, pgboss to ${role};
      grant select, insert, update, delete on all tables in schema public, pgboss to ${role};
      grant usage, select on all sequences in schema public, pgboss to ${role};
      -- Business records are never deleted. Only the sign-in library's own tables allow it.
      revoke delete on all tables in schema public from ${role};
      grant delete on "user", session, account, verification, two_factor, rate_limit to ${role};
    `);
    // Tables that a trigger keeps append-only are read and insert only for the app.
    const { rows } = await client.query<{ name: string }>(`
      select distinct t.tgrelid::regclass::text as name
      from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where p.proname in ('reject_change', 'reject_audit_change') and t.tgtype & 16 = 16
    `);
    for (const { name } of rows) await client.query(`revoke update on ${name} from ${role}`);
    await client.query('commit');
  } finally {
    await client.end();
  }
}
