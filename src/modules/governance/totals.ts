import { sql } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { RecordError } from './errors';
import { handoversOpen } from './handovers';
import { minutesOpen } from './shared';

/** Numbers for the Board: never a name, a role, a summary or a reference. Null while that part is closed. */
export async function getGovernanceTotals(db: Database, actor: Actor) {
  if (decide(actor, 'board_overview:view') !== 'allowed') throw new RecordError('not_allowed');
  const { rows } = await db.execute<Record<'waiting' | 'scheduled' | 'open' | 'overdue', number>>(
    sql`with handover as (
      select h.applied_at, h.cancelled_at, r.withdrawn_at, d.decision
      from role_handover h join approval_request r on r.id = h.approval_request_id
      left join approval_decision d on d.request_id = r.id
    ), unfinished as (
      select due_on from decision newest where status in ('open', 'in_progress')
        and not exists (select 1 from decision later where later.supersedes_id = newest.id)
    )
    select
      (select count(*) from handover where decision is null and withdrawn_at is null)::int as waiting,
      (select count(*) from handover where decision = 'approved' and applied_at is null and cancelled_at is null)::int
        as scheduled,
      (select count(*) from unfinished)::int as open,
      (select count(*) from unfinished where due_on < (now() at time zone 'Africa/Lagos')::date)::int as overdue`,
  );
  const { waiting, scheduled, open, overdue } = rows[0]!;
  return {
    handovers: handoversOpen() ? { waiting, scheduled } : null,
    decisions: minutesOpen() ? { open, overdue } : null,
  };
}
