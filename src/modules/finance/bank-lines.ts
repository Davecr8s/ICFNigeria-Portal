import { and, desc, eq, sql } from 'drizzle-orm';
import type { Executor, Transaction } from '@/platform/database/client';
import { bankEntry, transferAssignment } from '@/platform/database/schema';
import { FinanceError } from './errors';

export type TransferState =
  'unallocated' | 'returned' | 'waiting' | 'recorded' | 'payout' | 'register';

/** Where one incoming bank line stands. Always worked out, never stored. */
export const entryState = sql<TransferState>`case
  when exists (select 1 from payment p where p.bank_entry_id = "bank_entry"."id") then 'recorded'
  when bank_entry_register("bank_entry"."id") is not null then 'register'
  when exists (select 1 from bank_entry_mark k where k.bank_entry_id = "bank_entry"."id" and k.ended_at is null)
    or exists (select 1 from settlement s where s.bank_entry_id = "bank_entry"."id") then 'payout'
  when exists (select 1 from payment_match m where m.bank_entry_id = "bank_entry"."id"
    and request_alive(m.approval_request_id)) then 'waiting'
  when exists (select 1 from payment_match m where m.bank_entry_id = "bank_entry"."id") then 'returned'
  else 'unallocated' end`;
const assigned = sql<
  string | null
>`(select u.name from transfer_assignment t join "user" u on u.id = t.assigned_to
  where t.bank_entry_id = "bank_entry"."id" order by t.created_at desc, t.id desc limit 1)`;
export const entryFacts = {
  id: bankEntry.id,
  bookedOn: bankEntry.bookedOn,
  amountMinor: bankEntry.amountMinor,
  currency: bankEntry.currency,
  narration: bankEntry.narration,
  bankReference: bankEntry.bankReference,
  state: entryState,
  assigned,
};

/** One command at a time for each bank line. The app may never change a line, so it cannot lock the row itself. */
export async function lockEntry(tx: Transaction, id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(72419010, hashtext(${id}))`);
  const [entry] = await tx
    .select({ ...entryFacts, externalKey: bankEntry.externalKey })
    .from(bankEntry)
    .where(and(eq(bankEntry.id, id), sql`${bankEntry.amountMinor} > 0`));
  if (!entry) throw new FinanceError('not_found');
  return entry;
}
export const assigneeOf = async (db: Executor, entryId: string) =>
  (
    await db
      .select({ id: transferAssignment.assignedTo })
      .from(transferAssignment)
      .where(eq(transferAssignment.bankEntryId, entryId))
      .orderBy(desc(transferAssignment.createdAt), desc(transferAssignment.id))
      .limit(1)
  )[0]?.id ?? null;
