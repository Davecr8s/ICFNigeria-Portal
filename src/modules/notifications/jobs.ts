import { and, count, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Database } from '@/platform/database/client';
import { notification } from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import {
  acceptsJobs,
  failedQueue,
  queueNames,
  queues,
  type QueueName,
} from '@/platform/jobs/queues';
import { decide, type Actor } from '@/platform/permissions/policy';

export type JobProblem = 'not_allowed' | 'invalid_input' | 'not_open';
export class JobActionError extends Error {
  constructor(readonly code: JobProblem) {
    super(code);
  }
}

const authorise = (actor: Actor) => {
  if (decide(actor, 'jobs:manage') !== 'allowed') throw new JobActionError('not_allowed');
};
const names = (list: readonly string[]) =>
  sql.join(
    list.map((name) => sql`${name}`),
    sql`, `,
  );

/** Counts and internal references only: never a name, an address or what a job contains. */
export async function getJobOverview(db: Database, actor: Actor) {
  authorise(actor);
  const totals = await db.execute<{
    name: QueueName;
    waiting: number;
    running: number;
    delayed: number;
    oldest: string | null;
  }>(sql`
    select name,
      count(*) filter (where state = 'created')::int as waiting,
      count(*) filter (where state = 'active')::int as running,
      count(*) filter (where state = 'retry')::int as delayed,
      extract(epoch from now() - min(created_on) filter (where state = 'created')) / 60 as oldest
    from pgboss.job where name in (${names(queueNames)}) group by name`);
  const failed = await db.execute<{
    id: string;
    name: string;
    failed_at: string;
    code: string;
  }>(sql`
    select id, name, created_on::text as failed_at, coalesce(source_output->>'message', '') as code
    from pgboss.job where name in (${names(queueNames.map(failedQueue))}) and state = 'created'
    order by created_on desc limit 100`);
  const [held] = await db
    .select({ messages: count() })
    .from(notification)
    .where(eq(notification.status, 'held'));
  return {
    held: held!.messages,
    queues: queueNames.map((name) => {
      const row = totals.rows.find((total) => total.name === name);
      return {
        name,
        waiting: row?.waiting ?? 0,
        running: row?.running ?? 0,
        delayed: row?.delayed ?? 0,
        oldestMinutes: Math.floor(Number(row?.oldest ?? 0)),
      };
    }),
    failed: failed.rows.map((row) => {
      const queue = row.name.replace(/\.failed$/, '') as QueueName;
      return {
        id: row.id,
        queue,
        failedAt: new Date(row.failed_at),
        // Only our own codes. Anything else could repeat an address.
        code: /^[a-z_]{1,40}$/.test(row.code) ? row.code : 'unexpected',
        canRetry: acceptsJobs(queue),
      };
    }),
  };
}

const retryInput = z.object({
  jobId: z.uuid(),
  reason: z.string().trim().min(5).max(500),
});

/** Queues a failed job once more. A message that was sent in the meantime is not sent again. */
export async function retryFailedJob(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor);
  const parsed = retryInput.safeParse(input);
  if (!parsed.success) throw new JobActionError('invalid_input');
  const { jobId, reason } = parsed.data;
  await db.transaction(async (tx) => {
    const open = queueNames.filter(acceptsJobs);
    // Taking the row out first means that two people pressing the button queue it once.
    const { rows } = await tx.execute<{ name: string; data: unknown }>(sql`
      delete from pgboss.job where id = ${jobId} and state = 'created'
        and name in (${names(open.map(failedQueue))}) returning name, data`);
    const job = rows[0];
    if (!job) throw new JobActionError('not_open');
    const queue = open.find((name) => failedQueue(name) === job.name)!;
    const data = queues[queue].parse(job.data);
    if ('notificationId' in data)
      await tx
        .update(notification)
        .set({ status: 'queued', settledAt: null })
        .where(and(eq(notification.id, data.notificationId), eq(notification.status, 'failed')));
    await enqueue(tx, queue, data);
    await recordAudit(tx, {
      actorId: actor.userId,
      action: 'job.retried',
      targetType: 'job',
      targetId: Object.values(data)[0]!,
      reason,
      metadata: { queue },
    });
  });
}
