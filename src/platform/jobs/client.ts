import { sql } from 'drizzle-orm';
import { PgBoss, fromDrizzle } from 'pg-boss';
import { getEnv } from '../config/env';
import type { Executor } from '../database/client';
import { logger } from '../logging/logger';
import { briefError } from '../logging/safe-console';
import { acceptsJobs, queues, type JobData, type QueueName } from './queues';

/** Queue tables are created by `db:migrate`; the running app has no rights to change them. */
export function createBoss(role: 'sender' | 'worker'): PgBoss {
  const boss = new PgBoss({
    connectionString: getEnv().DATABASE_URL,
    max: role === 'sender' ? 2 : 5,
    migrate: false,
    createSchema: false,
    supervise: role === 'worker',
    schedule: role === 'worker',
  });
  boss.on('error', (error) => logger.error(briefError(error), 'job queue error'));
  return boss;
}

const store = globalThis as typeof globalThis & { __icfBoss?: Promise<PgBoss> };

function getSender(): Promise<PgBoss> {
  store.__icfBoss ??= createBoss('sender')
    .start()
    .catch((error: unknown) => {
      store.__icfBoss = undefined; // allow a retry after a database outage
      throw error;
    });
  return store.__icfBoss;
}

export async function stopSender(): Promise<void> {
  const boss = store.__icfBoss;
  store.__icfBoss = undefined;
  if (boss) await (await boss).stop();
}

/**
 * Queues a job through the given executor. Inside a transaction the job is committed with the
 * business change, or not at all. With a `key`, asking twice queues it once: returns false then.
 */
export async function enqueue<Q extends QueueName>(
  executor: Executor,
  name: Q,
  data: JobData<Q>,
  key?: string,
): Promise<string | false> {
  if (!acceptsJobs(name)) throw new Error(`Queue ${name} is not open`);
  const payload = queues[name].parse(data);
  const boss = await getSender();
  const id = await boss.send(name, payload, {
    ...(key && { id: key }),
    db: fromDrizzle(executor, sql),
  });
  if (!id && !key) throw new Error(`Job was not accepted by queue ${name}`);
  return id ?? false;
}
