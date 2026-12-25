import { and, eq, inArray, not, sql, type SQL } from 'drizzle-orm';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import { renewalStatus } from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';

const open = () => getEnv().RENEWALS_MODE === 'open';
/** The provider reported money for these dues that is not posted yet. Asking again would invite a second payment. */
const reported = (invoiceId: SQL) => sql`exists (
  select 1 from payment_attempt a where a.invoice_id = ${invoiceId} and ((a.status = 'mismatched'
      and not exists (select 1 from exception_closure c where c.attempt_id = a.id and c.closed_at is not null))
    or (a.status = 'verified' and not exists (select 1 from payment p where p.attempt_id = a.id))))`;
const owing = ['not_started', 'due', 'part_paid'] as const;

/**
 * Queues one reminder for each member and approved day, from 8 in the morning in Lagos. After an outage it
 * still sends the latest one if it is at most two days old. The key makes a second run or a second worker
 * harmless. People on a review hold are left out: there is nothing they can do.
 */
export async function queueReminders(db: Database): Promise<number> {
  if (!open()) return 0;
  const { rows } = await db.execute<{ user: string; about: string; key: string }>(sql`
    select m.user_id as "user", r.member_id || ':' || r.renewal_year as about,
      r.renewal_year || ':' || d.day as key
    from renewal_status r
    join renewal_cycle c on c.id = r.cycle_id
    join member m on m.id = r.member_id
    cross join (select now() at time zone 'Africa/Lagos' as now) n
    cross join lateral (
      select max(day) as day from unnest(c.remind_on) day where day between n.now::date - 2 and n.now::date
    ) d
    where d.day is not null and (d.day < n.now::date or extract(hour from n.now) >= 8)
      and r.opens_on <= n.now::date
      and r.state in ('not_started', 'due', 'part_paid') and r.chapter_status in ('active', 'lapsed')
      and m.user_id is not null and not ${reported(sql`r.invoice_id`)}
      and not exists (select 1 from notification x
        where x.dedupe_key = 'renewal.reminder:' || m.user_id || ':' || r.renewal_year || ':' || d.day)
    order by r.member_id limit 500`);
  let queued = 0;
  for (const row of rows)
    if (
      await db.transaction((tx) =>
        queueMessage(tx, {
          kind: 'renewal.reminder',
          to: row.user,
          about: ['renewal', row.about],
          key: row.key,
        }),
      )
    )
      queued += 1;
  return queued;
}

/** Asked just before a reminder is sent: do they still owe these dues, and is that year still open? */
export async function reminderStillNeeded(
  db: Database,
  target: { type: string; id: string },
): Promise<boolean> {
  const [memberId, year] = target.id.split(':');
  if (!open() || target.type !== 'renewal' || !memberId || !year) return false;
  const [row] = await db
    .select({ id: renewalStatus.memberId })
    .from(renewalStatus)
    .where(
      and(
        eq(renewalStatus.memberId, memberId),
        eq(renewalStatus.renewalYear, Number(year)),
        inArray(renewalStatus.state, owing),
        inArray(renewalStatus.chapterStatus, ['active', 'lapsed']),
        not(reported(sql`"renewal_status"."invoice_id"`)),
      ),
    );
  return Boolean(row);
}
