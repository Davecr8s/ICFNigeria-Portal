import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, escapeIdentifier } from 'pg';
import { PgBoss } from 'pg-boss';
import { failedQueue, queueNames, queueOptions, retention } from '../src/platform/jobs/queues';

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
          [failedQueue(name), retention],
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
      revoke update, delete on audit_event from ${role};
      revoke delete on role_assignment from ${role};
      commit;
    `);
  } finally {
    await client.end();
  }
}
