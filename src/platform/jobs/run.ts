import type { PgBoss } from 'pg-boss';
import type { Logger } from 'pino';
import { logger } from '../logging/logger';
import { queues, type JobData, type QueueName } from './queues';

/** A failure with a safe, stable name. Anything else is recorded as `unexpected`. */
export class JobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/**
 * What the queue keeps about a failure. Provider errors can repeat an address or a file name, so only
 * our own code is stored and logged.
 */
export function safeFailure(error: unknown): Error {
  const failure = new Error(error instanceof JobError ? error.code : 'unexpected');
  failure.stack = undefined;
  return failure;
}

/** Runs one queue. Delivery is at least once, so every handler must tolerate a repeat. */
export async function runQueue<Q extends QueueName>(
  boss: PgBoss,
  name: Q,
  handle: (data: JobData<Q>, jobId: string) => Promise<string>,
  log: Pick<Logger, 'info' | 'warn'> = logger,
): Promise<void> {
  // One at a time, so that a failure affects only its own job. Goes straight on while more are waiting.
  const options = { batchSize: 1, pollingIntervalSeconds: 2, burstWhenBatchFull: true };
  await boss.work(name, options, async (jobs) => {
    for (const job of jobs) {
      const started = Date.now();
      try {
        const outcome = await handle(queues[name].parse(job.data) as JobData<Q>, job.id);
        log.info({ queue: name, jobId: job.id, outcome, ms: Date.now() - started }, 'job done');
      } catch (error) {
        const failure = safeFailure(error);
        log.warn({ queue: name, jobId: job.id, code: failure.message }, 'job attempt failed');
        throw failure;
      }
    }
  });
}
