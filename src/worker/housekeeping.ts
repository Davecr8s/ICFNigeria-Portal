import { sql, type SQL } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import { removeOldLimits } from '@/platform/auth/limits';
import { filesPastPeriod, removeFile } from '@/platform/files/retention';
import { enqueue } from '@/platform/jobs/client';
import { failedQueue, type QueueName } from '@/platform/jobs/queues';
import { claimSeconds } from '@/platform/messages/deliver';

/** Whether a job for this row is still waiting, running or parked as failed. */
const hasJob = (queue: QueueName, field: string, id: SQL) => sql`exists (
  select 1 from pgboss.job j
  where j.data->>${field} = ${id}::text
    and ((j.name = ${queue} and j.state in ('created', 'retry', 'active'))
      or (j.name = ${failedQueue(queue)} and j.state = 'created')))`;

/**
 * Finds work that no job is looking after, for example after a long outage or once email is connected,
 * and queues it again. Safe to run at any time and by two workers.
 */
export async function keepHouse(
  db: Database,
  ready: { email: boolean; files: boolean; mailboxes?: readonly string[]; zoom?: boolean },
): Promise<Record<string, number>> {
  const counts = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(72419003)`);
    // Jobs that used up their retries. A person decides what happens next on the Background jobs page.
    const failed = await tx.execute(sql`
      update notification n set status = 'failed', settled_at = now()
      where n.status in ('queued', 'sending', 'held') and exists (
        select 1 from pgboss.job j
        where j.name = ${failedQueue('message.send')} and j.state = 'created'
          and j.data->>'notificationId' = n.id::text)`);
    const messages = await tx.execute<{ id: string }>(sql`
      select n.id from notification n
      where n.by_email and not ${hasJob('message.send', 'notificationId', sql`n.id`)}
        and (n.status = 'queued'
          or (n.status = 'sending' and n.claimed_at < now() - make_interval(secs => ${claimSeconds}))
          or (n.status = 'held' and ${ready.email}
            and (n.recipient_mailbox is null or n.recipient_mailbox = any(string_to_array(${ready.mailboxes?.join() ?? ''}, ',')))))
      order by n.created_at limit 200`);
    for (const { id } of messages.rows) await enqueue(tx, 'message.send', { notificationId: id });
    const files = ready.files
      ? await tx.execute<{ id: string }>(sql`
          select f.id from stored_file f
          where f.kind is not null and f.scan_status = 'pending' and f.removed_at is null
            and not ${hasJob('file.check', 'fileId', sql`f.id`)}
          order by f.created_at limit 200`)
      : { rows: [] };
    for (const { id } of files.rows) await enqueue(tx, 'file.check', { fileId: id });
    const imports = await tx.execute<{ id: string }>(sql`
      select b.id from import_batch b
      where b.status = 'checking' and b.updated_at < now() - interval '1 minute'
        and not ${hasJob('import.run', 'importId', sql`b.id`)}
      order by b.created_at limit 20`);
    for (const { id } of imports.rows) await enqueue(tx, 'import.run', { importId: id });
    // Registrations wait for the session of their event, which queues them once it exists.
    const syncs = ready.zoom
      ? await tx.execute<{ id: string }>(sql`
          select z.id from zoom_sync z join event e on e.id = z.event_id
          where z.status = 'waiting' and z.updated_at < now() - interval '1 minute'
            and (z.registration_id is null or e.zoom_meeting_id is not null)
            and not ${hasJob('zoom.sync', 'syncId', sql`z.id`)}
          order by z.updated_at limit 200`)
      : { rows: [] };
    for (const { id } of syncs.rows) await enqueue(tx, 'zoom.sync', { syncId: id });
    return {
      syncsQueued: syncs.rows.length,
      importsQueued: imports.rows.length,
      messagesFailed: failed.rowCount ?? 0,
      messagesQueued: messages.rows.length,
      filesQueued: files.rows.length,
    };
  });
  const due = await filesPastPeriod(db);
  for (const id of due)
    await db.transaction((tx) => removeFile(tx, null, id, 'The approved period ended'));
  await removeOldLimits(db);
  return { ...counts, filesRemoved: due.length };
}
