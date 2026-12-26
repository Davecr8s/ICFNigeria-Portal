/**
 * What the monitor looks at. An alert says what is wrong, how much of it, what to do first and who does it. It holds
 * counts only: never a name, an address, an amount or a reference.
 */
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { statfs } from 'node:fs/promises';
import { connect } from 'node:tls';
import { sql } from 'drizzle-orm';
import type { OperationsEnv } from '../src/platform/config/env';
import type { Database } from '../src/platform/database/client';
import { statusFile, type BackupStatus } from './backup-status';

/** Our own starting points. ICF Nigeria has not agreed any (D20). */
export const limits = {
  jobMinutes: 10,
  workerMinutes: 10,
  mailMinutes: 15,
  noticeMinutes: 15,
  providerMinutes: 15,
  fileMinutes: 30,
  backupHours: 26,
  diskShare: 0.8,
  diskFreeBytes: 50 * 1024 ** 3,
  certificateDays: 21,
  errors: 5,
} as const;

export const alertRules = {
  'portal.silent': {
    level: 'urgent',
    title: 'The portal does not answer',
    first: 'Restart the portal, then read the last lines of its log',
    who: 'Technical support',
    guide: 'operations.md, "The portal does not answer"',
  },
  'database.silent': {
    level: 'urgent',
    title: 'The database does not answer',
    first: 'Look at the database at the host. Do not restart the portal first',
    who: 'Technical support',
    guide: 'operations.md, "The portal does not answer"',
  },
  'worker.silent': {
    level: 'urgent',
    title: 'The background worker has stopped',
    first: 'Restart the worker. Waiting work starts by itself',
    who: 'Technical support',
    guide: 'failed-jobs.md',
  },
  'jobs.late': {
    level: 'urgent',
    title: 'Background work waits too long',
    first: 'Check that the worker runs, then open Background jobs',
    who: 'Technical support',
    guide: 'failed-jobs.md',
  },
  'jobs.failed': {
    level: 'soon',
    title: 'Background work failed after every retry',
    first: 'Open Background jobs, read the reason, then choose Try again',
    who: 'IT (super admin)',
    guide: 'failed-jobs.md',
  },
  'payments.check': {
    level: 'soon',
    title: 'Payments or notices do not match and wait for a person',
    first: 'Open Payment notices, "Needs checking". Do not mark anything as paid by hand',
    who: 'Finance',
    guide: 'payment-notices.md',
  },
  'payments.notices': {
    level: 'urgent',
    title: 'Payment notices arrived and were not worked on',
    first: 'Check the worker, then the status page of the payment provider',
    who: 'Technical support',
    guide: 'payment-notices.md',
  },
  'payments.provider': {
    level: 'urgent',
    title: 'The payment provider does not answer',
    first: 'Look at its status page. Tell members not to pay again',
    who: 'Finance and technical support',
    guide: 'operations.md, "The payment provider is down"',
  },
  'mail.late': {
    level: 'urgent',
    title: 'Emails are late',
    first: 'Check the worker, then the email service and its limits',
    who: 'Technical support',
    guide: 'failed-jobs.md',
  },
  'mail.failed': {
    level: 'soon',
    title: 'Emails could not be sent in the last day',
    first: 'Open Background jobs and check the email service, then choose Try again',
    who: 'IT (super admin)',
    guide: 'failed-jobs.md',
  },
  'zoom.failed': {
    level: 'soon',
    title: 'Zoom does not agree with the portal',
    first: 'Open Education, Zoom, and read the reason beside each event',
    who: 'Education',
    guide: 'failed-jobs.md',
  },
  'files.late': {
    level: 'soon',
    title: 'Uploaded files wait too long for their check',
    first: 'Check the worker and the scanning service',
    who: 'Technical support',
    guide: 'failed-jobs.md',
  },
  'errors.many': {
    level: 'soon',
    title: 'The portal wrote unusually many errors',
    first: 'Read the log and compare the time with the last release',
    who: 'Technical support',
    guide: 'operations.md, "An incident"',
  },
  'backup.old': {
    level: 'urgent',
    title: 'There is no good backup of the last day',
    first: 'Run the backup again today and read its message. Two missed nights are an incident',
    who: 'Technical support',
    guide: 'backups.md',
  },
  'backup.failed': {
    level: 'urgent',
    title: 'The last backup failed or is not whole',
    first: 'Read its message, correct the cause and run it again',
    who: 'Technical support',
    guide: 'backups.md',
  },
  'disk.full': {
    level: 'soon',
    title: 'A disk is almost full',
    first: 'Extend it. Never delete backups or records to make room',
    who: 'Host and technical support',
    guide: 'operations.md',
  },
  'certificate.old': {
    level: 'soon',
    title: 'The certificate of the portal address ends soon',
    first: 'Renew it at the host',
    who: 'Host and technical support',
    guide: 'web-address.md',
  },
} as const satisfies Record<
  string,
  { level: 'urgent' | 'soon'; title: string; first: string; who: string; guide: string }
>;
export type AlertKey = keyof typeof alertRules;
export type Found = Partial<Record<AlertKey, number>>;

type Fetch = (url: string) => Promise<{ status: number }>;
const ask: Fetch = (url) => fetch(url, { signal: AbortSignal.timeout(10_000), redirect: 'manual' });

/** Two failures in a row, because one can be a restart. */
export async function checkPortal(site: string, get: Fetch = ask, pause = 5_000): Promise<Found> {
  for (let look = 0; look < 2; look += 1) {
    if (look) await new Promise((resolve) => setTimeout(resolve, pause));
    const status = await get(`${site}/api/health`).then(
      (answer) => answer.status,
      () => 0,
    );
    // 503 says that the portal runs and its database does not. The database check reports that.
    if (status === 200 || status === 503) return {};
  }
  return { 'portal.silent': 1 };
}

const ago = (minutes: number) => sql`now() - make_interval(mins => ${minutes})`;

export async function checkDatabase(db: Database): Promise<Found> {
  const { rows } = await db.execute<Record<string, number>>(sql`
    select
      (select count(*) from pgboss.job where name like '%.failed' and state = 'created')::int as "jobs.failed",
      (select count(*) from pgboss.job where name not like '%.failed' and (
        (state in ('created', 'retry') and start_after < ${ago(limits.jobMinutes)})
        or (state = 'active' and started_on < ${ago(limits.jobMinutes)})))::int as "jobs.late",
      (select case when max(monitor_on) < ${ago(limits.workerMinutes)} or max(monitor_on) is null then 1 else 0 end
        from pgboss.queue)::int as "worker.silent",
      ((select count(*) from provider_event where outcome = 'held')
        + (select count(*) from payment_attempt a where (a.status = 'mismatched' or a.hold_reason is not null)
            and not exists (select 1 from payment p where p.attempt_id = a.id)
            and not exists (select 1 from exception_closure c where c.attempt_id = a.id and c.closed_at is not null)
            and not exists (select 1 from provider_event e where e.attempt_id = a.id and e.outcome = 'held')))::int as "payments.check",
      (select count(*) from provider_event where outcome = 'received'
        and received_at < ${ago(limits.noticeMinutes)})::int as "payments.notices",
      (select count(*) from payment_attempt where status in ('started', 'pending')
        and coalesce(checked_at, created_at) < ${ago(limits.providerMinutes)})::int as "payments.provider",
      (select count(*) from notification where by_email and status in ('queued', 'sending')
        and created_at < ${ago(limits.mailMinutes)})::int as "mail.late",
      (select count(*) from notification where by_email and status = 'failed'
        and settled_at > ${ago(24 * 60)})::int as "mail.failed",
      (select count(*) from zoom_sync where status = 'failed')::int as "zoom.failed",
      (select count(*) from stored_file where kind is not null and scan_status = 'pending'
        and removed_at is null and created_at < ${ago(limits.fileMinutes)})::int as "files.late"`);
  return rows[0] as Found;
}

export function checkBackups(settings: OperationsEnv, now = Date.now()): Found {
  const { BACKUP_DIR: directory, APP_ENV } = settings;
  const deployed = APP_ENV === 'staging' || APP_ENV === 'production';
  // Development has nothing worth keeping, unless somebody is practising.
  if (!directory) return deployed ? { 'backup.old': 1 } : {};
  let status: Partial<BackupStatus> = {};
  try {
    status = JSON.parse(readFileSync(statusFile(directory, APP_ENV), 'utf8')) as BackupStatus;
  } catch {
    // Unreadable is as bad as none.
  }
  const age = now - Date.parse(status.goodAt ?? '1970-01-01T00:00:00Z');
  return {
    // Written so that a time that makes no sense also counts as old.
    ...(!(age < limits.backupHours * 3_600_000) && { 'backup.old': 1 }),
    ...(status.problem && { 'backup.failed': 1 }),
  };
}

type Disk = { blocks: number; bavail: number; bsize: number };
/** Both, because a fifth of a very large disk is still plenty. */
export const isAlmostFull = ({ blocks, bavail, bsize }: Disk) =>
  blocks > 0 && 1 - bavail / blocks > limits.diskShare && bavail * bsize < limits.diskFreeBytes;

export async function checkDisk(folders: string[]): Promise<Found> {
  const disks = await Promise.all(folders.map((folder) => statfs(folder).catch(() => null)));
  return { 'disk.full': disks.filter((disk) => disk && isAlmostFull(disk)).length };
}

/** Counts what was written since the last look. A log that began again is read from its start. */
export function checkErrors(file: string | undefined, from: number): { found: Found; to: number } {
  if (!file || !existsSync(file)) return { found: {}, to: 0 };
  const { size } = statSync(file);
  const start = size < from ? 0 : from;
  // Enough to know that something is wrong. The rest is for a person to read.
  const body = Buffer.alloc(Math.min(size - start, 20 * 1024 * 1024));
  const handle = openSync(file, 'r');
  try {
    readSync(handle, body, 0, body.length, start);
  } finally {
    closeSync(handle);
  }
  // Our own lines, and those that Next.js writes by itself when a page or an address fails.
  const errors = body.toString('utf8').match(/"level":[56]0\b|^\s*⨯ /gm)?.length ?? 0;
  return { found: { 'errors.many': errors >= limits.errors ? errors : 0 }, to: size };
}

export const daysLeft = (until: string, now = Date.now()) =>
  Math.floor((Date.parse(until) - now) / 86_400_000);

export async function checkCertificate(site: string): Promise<Found> {
  const { protocol, hostname, port } = new URL(site);
  if (protocol !== 'https:') return {};
  const until = await new Promise<string | null>((resolve) => {
    const socket = connect(
      // Only the date is read here. The portal check refuses a certificate that is not trusted.
      {
        host: hostname,
        port: Number(port || 443),
        servername: hostname,
        rejectUnauthorized: false,
      },
      () => {
        resolve(socket.getPeerCertificate().valid_to ?? null);
        socket.end();
      },
    );
    socket.setTimeout(10_000, () => socket.destroy(new Error('silent')));
    socket.on('error', () => resolve(null));
  });
  // No answer at all is the portal check's to report.
  return until && daysLeft(until) < limits.certificateDays ? { 'certificate.old': 1 } : {};
}
