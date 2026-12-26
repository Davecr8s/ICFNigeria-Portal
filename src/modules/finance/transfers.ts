import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  bankEntry,
  bankEntryMark,
  bankStatement,
  evidenceSorts,
  payment,
  paymentMatch,
  settlement,
  storedFile,
  transferAssignment,
  transferEvidence,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf, holdRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { checkFile } from './approvals';
import { assigneeOf, entryFacts, entryState, lockEntry } from './bank-lines';
import { FinanceError } from './errors';
import { matchesOf } from './matches';
import { parseAmount } from './money';
import { audit, authorise, parse, reason, today, transfersOpen } from './shared';
import { mostShown } from '@/platform/limits';

export type EvidenceSort = (typeof evidenceSorts)[number];
const mustBeOpen = () => {
  if (!transfersOpen()) throw new FinanceError('transfers_closed');
};

export const transferFilters = [
  'To allocate',
  'Waiting for approval',
  'Recorded',
  'Provider payouts',
  'In the January register',
] as const;
const filters: Record<string, SQL> = {
  'To allocate': sql`${entryState} in ('unallocated', 'returned')`,
  'Waiting for approval': sql`${entryState} = 'waiting'`,
  Recorded: sql`${entryState} = 'recorded'`,
  'Provider payouts': sql`${entryState} = 'payout'`,
  'In the January register': sql`${entryState} = 'register'`,
};
export const transferPageSize = 25;

/** Every line of money that came in. Money that went out is not a transfer to allocate. */
export async function listTransfers(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'transfer:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    sql`${bankEntry.amountMinor} > 0`,
    filters[status],
    q
      ? sql`(${bankEntry.narration} ilike ${like} or ${bankEntry.bankReference} ilike ${like})`
      : undefined,
  );
  return {
    rows: await db
      .select(entryFacts)
      .from(bankEntry)
      .where(wanted)
      .orderBy(desc(bankEntry.bookedOn), bankEntry.id)
      .limit(transferPageSize)
      .offset((page - 1) * transferPageSize),
    total: await db.$count(bankEntry, wanted),
  };
}
export const transfersToAllocate = (db: Database, period?: SQL) =>
  db.$count(bankEntry, and(sql`${bankEntry.amountMinor} > 0`, filters['To allocate'], period));
/** Every transfer that came in, without the payouts of the payment provider. */
export const transfersIn = (db: Database) =>
  db.$count(bankEntry, sql`${bankEntry.amountMinor} > 0 and ${entryState} <> 'payout'`);
export async function countTransfersToAllocate(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'transfer:view');
  return transfersToAllocate(db);
}

/** One transfer with everything that was proposed, decided and noted about it. */
export async function getTransfer(db: Database, actor: Actor, id: string) {
  authorise(actor, 'transfer:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      ...entryFacts,
      account: bankStatement.accountLabel,
      online: sql<string | null>`bank_entry_online("bank_entry"."id")`,
      payment: sql<
        string | null
      >`(select p.reference from payment p where p.bank_entry_id = "bank_entry"."id")`,
    })
    .from(bankEntry)
    .innerJoin(bankStatement, eq(bankStatement.id, bankEntry.statementId))
    .where(and(eq(bankEntry.id, id), sql`${bankEntry.amountMinor} > 0`));
  if (!row) return null;
  const alike = await db.execute<{ booked_on: string; reference: string | null; same: boolean }>(
    // One line at a time, with the rule the database uses for both.
    sql`select b.booked_on::text, b.bank_reference as reference, b.amount_minor = a.amount_minor as same
      from bank_entry a join bank_entry b on b.id <> a.id and b.currency = a.currency and b.amount_minor > 0
      where a.id = ${id} and bank_entry_lookalike(a.id) and (
        (b.booked_on = a.booked_on and b.amount_minor = a.amount_minor and lower(b.narration) = lower(a.narration)
          and upper(coalesce(b.bank_reference, '')) = upper(coalesce(a.bank_reference, '')))
        or upper(b.bank_reference) = upper(a.bank_reference))
      order by b.booked_on limit 10`,
  );
  // The bank's own words may name an invoice. That is a hint for a person, never a match.
  const named = await db.execute<{ reference: string }>(
    sql`select i.reference from invoice i join bank_entry b on b.id = ${id}
      where i.status = 'issued' and strpos(upper(b.narration || ' ' || coalesce(b.bank_reference, '')), upper(i.reference)) > 0
      order by length(i.reference) desc limit 5`,
  );
  const assignments = await db
    .select({
      id: transferAssignment.id,
      to: sql<string>`(select u.name from "user" u where u.id = ${transferAssignment.assignedTo})`,
      by: sql<string>`(select u.name from "user" u where u.id = ${transferAssignment.assignedBy})`,
      isYou: sql<boolean>`${transferAssignment.assignedTo} = ${actor.userId}`,
      reason: transferAssignment.reason,
      createdAt: transferAssignment.createdAt,
    })
    .from(transferAssignment)
    .where(eq(transferAssignment.bankEntryId, id))
    .orderBy(desc(transferAssignment.createdAt), desc(transferAssignment.id));
  const marks = await db
    .select({
      id: bankEntryMark.id,
      by: sql<string>`(select u.name from "user" u where u.id = ${bankEntryMark.markedBy})`,
      reason: bankEntryMark.reason,
      createdAt: bankEntryMark.createdAt,
      endedAt: bankEntryMark.endedAt,
      endReason: bankEntryMark.endReason,
    })
    .from(bankEntryMark)
    .where(eq(bankEntryMark.bankEntryId, id))
    .orderBy(desc(bankEntryMark.createdAt));
  return {
    ...row,
    lookalikes: alike.rows.map((one) => ({
      bookedOn: one.booked_on,
      reference: one.reference,
      sameAmount: one.same,
    })),
    named: named.rows.map((one) => one.reference),
    assignments,
    marks,
    versions: await matchesOf(db, actor, eq(paymentMatch.bankEntryId, id)),
  };
}
export type TransferView = NonNullable<Awaited<ReturnType<typeof getTransfer>>>;

/** Who may prepare a match. */
export async function listPreparers(db: Database, actor: Actor) {
  authorise(actor, 'transfer:manage');
  const ids = await holdersOf(db, 'finance_support');
  return ids.length
    ? db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(inArray(user.id, ids))
        .orderBy(user.name)
    : [];
}

/** Gives a transfer to somebody, with a reason. From then on only that person can propose. */
export async function assignTransfer(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'transfer:manage');
  mustBeOpen();
  const data = parse(
    z.object({ transfer: z.uuid(), person: z.string().min(1).max(100), reason }),
    raw,
  );
  await db.transaction(async (tx) => {
    await holdRoles(tx);
    const entry = await lockEntry(tx, data.transfer);
    if (['recorded', 'payout', 'register'].includes(entry.state))
      throw new FinanceError('not_open');
    if (!(await getActiveRoles(tx, data.person)).includes('finance_support'))
      throw new FinanceError('invalid_person');
    if ((await assigneeOf(tx, entry.id)) === data.person) throw new FinanceError('changed');
    const [row] = await tx
      .insert(transferAssignment)
      .values({
        bankEntryId: entry.id,
        assignedTo: data.person,
        assignedBy: actor.userId,
        reason: data.reason,
        // Later than the row before it, whatever the clock of the server says.
        createdAt: sql`clock_timestamp()` as unknown as Date,
      })
      .returning({ id: transferAssignment.id });
    await queueMessage(tx, {
      kind: 'transfer.assigned',
      to: data.person,
      about: ['bank_transfer', entry.id],
      key: row!.id,
    });
    await audit(tx, actor.userId, ['bank_transfer', entry.id], 'transfer.assigned', {
      reason: data.reason,
      metadata: { to: data.person },
    });
  });
}

const settled = ['recorded', 'payout', 'register'];
/** Bank transfers without an answer that somebody looks after. */
export async function openTransfersOf(db: Executor, from: string) {
  const rows = await db
    .select({ id: bankEntry.id, state: entryFacts.state })
    .from(bankEntry)
    .where(
      sql`${from} = (select t.assigned_to from transfer_assignment t
        where t.bank_entry_id = ${bankEntry.id} order by t.created_at desc, t.id desc limit 1)`,
    )
    .orderBy(bankEntry.bookedOn, bankEntry.id);
  return rows
    .filter((row) => !settled.includes(row.state))
    .map((row) => ({ id: row.id, reference: null, stays: false }));
}

/** At a handover. The caller has already changed the roles and holds the lock on them. */
export async function moveTransfers(
  tx: Transaction,
  { from, to, by, handover }: { from: string; to: string; by: string; handover: string },
) {
  const moved = [];
  for (const one of await openTransfersOf(tx, from)) {
    if (settled.includes((await lockEntry(tx, one.id)).state)) continue; // Recorded a moment ago.
    await tx.insert(transferAssignment).values({
      bankEntryId: one.id,
      assignedTo: to,
      assignedBy: by,
      reason: 'Handover of the role',
      createdAt: sql`clock_timestamp()` as unknown as Date,
    });
    await audit(tx, by, ['bank_transfer', one.id], 'transfer.assigned', {
      metadata: { to, handover },
    });
    moved.push(one);
  }
  return moved;
}

/** A payout of the payment provider holds money that is already recorded, payment by payment. */
export async function markPayout(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'transfer:manage');
  mustBeOpen();
  const data = parse(z.object({ transfer: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const entry = await lockEntry(tx, data.transfer);
    if (entry.state !== 'unallocated' && entry.state !== 'returned')
      throw new FinanceError('not_open');
    await tx
      .insert(bankEntryMark)
      .values({ bankEntryId: entry.id, reason: data.reason, markedBy: actor.userId });
    await audit(tx, actor.userId, ['bank_transfer', entry.id], 'transfer.marked_payout', {
      reason: data.reason,
    });
  });
}
export async function unmarkPayout(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'transfer:manage');
  mustBeOpen();
  const data = parse(z.object({ transfer: z.uuid(), reason }), raw);
  await db.transaction(async (tx) => {
    const entry = await lockEntry(tx, data.transfer);
    if (await tx.$count(settlement, eq(settlement.bankEntryId, entry.id)))
      throw new FinanceError('not_open');
    const rows = await tx
      .update(bankEntryMark)
      .set({ endedAt: new Date(), endedBy: actor.userId, endReason: data.reason })
      .where(and(eq(bankEntryMark.bankEntryId, entry.id), isNull(bankEntryMark.endedAt)))
      .returning({ id: bankEntryMark.id });
    if (!rows.length) throw new FinanceError('not_open');
    await audit(tx, actor.userId, ['bank_transfer', entry.id], 'transfer.unmarked_payout', {
      reason: data.reason,
    });
  });
}

const evidenceInput = z.object({
  file: z.uuid(),
  kind: z.enum(evidenceSorts),
  payerName: z.string().trim().min(2).max(120),
  amount: z.string().trim().max(30),
  paidOn: z.iso.date(),
  bankReference: z.string().trim().max(100).default(''),
  note: z.string().trim().max(1000).default(''),
  replaces: z.preprocess((value) => value || undefined, z.uuid().optional()),
});

/**
 * Records one document under its own number. A document never records money. The same file is refused twice, and a
 * better copy replaces the older one, which stays readable.
 */
export async function addEvidence(db: Database, actor: Actor, raw: unknown): Promise<string> {
  authorise(actor, 'transfer:propose');
  mustBeOpen();
  const data = parse(evidenceInput, raw);
  const amountMinor = parseAmount(data.amount);
  if (amountMinor === null) throw new FinanceError('invalid_amount');
  if (data.paidOn > today()) throw new FinanceError('invalid_day');
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(72419012)`);
    const fileId = (await checkFile(tx, actor, data.file))!;
    const [same] = await tx
      .select({ reference: transferEvidence.reference })
      .from(transferEvidence)
      .innerJoin(storedFile, eq(storedFile.id, transferEvidence.fileId))
      .where(
        sql`${storedFile.sha256} = (select f.sha256 from stored_file f where f.id = ${fileId})`,
      )
      .limit(1);
    if (same) throw new FinanceError('same_evidence', same.reference);
    if (data.replaces) {
      const known = await tx.$count(transferEvidence, eq(transferEvidence.id, data.replaces));
      const newer = await tx.$count(
        transferEvidence,
        eq(transferEvidence.replacesId, data.replaces),
      );
      if (!known || newer) throw new FinanceError('evidence_changed');
    }
    const { rows } = await tx.execute<{ n: string }>(
      sql`select nextval('evidence_number')::text as n`,
    );
    const reference = `EVD-${rows[0]!.n.padStart(6, '0')}`;
    const [row] = await tx
      .insert(transferEvidence)
      .values({
        reference,
        kind: data.kind,
        fileId,
        payerName: data.payerName,
        amountMinor,
        currency: 'NGN',
        paidOn: data.paidOn,
        bankReference: data.bankReference || null,
        note: data.note || null,
        replacesId: data.replaces,
        addedBy: actor.userId,
      })
      .returning({ id: transferEvidence.id });
    await audit(tx, actor.userId, ['transfer_evidence', row!.id], 'transfer_evidence.added', {
      metadata: { reference, replaces: data.replaces ?? null },
    });
    return reference;
  });
}

/** The newest version of each piece that no recorded transfer has used yet, newest first. */
export async function listEvidence(db: Database, actor: Actor) {
  authorise(actor, 'transfer:view');
  return db
    .select({
      id: transferEvidence.id,
      reference: transferEvidence.reference,
      kind: transferEvidence.kind,
      payerName: transferEvidence.payerName,
      amountMinor: transferEvidence.amountMinor,
      currency: transferEvidence.currency,
      paidOn: transferEvidence.paidOn,
      ready: sql<boolean>`exists (select 1 from stored_file f where f.id = ${transferEvidence.fileId}
        and f.scan_status = 'clean' and f.removed_at is null)`,
      fileId: transferEvidence.fileId,
      fileName: sql<string>`(select f.original_name from stored_file f where f.id = ${transferEvidence.fileId})`,
    })
    .from(transferEvidence)
    .where(
      and(
        sql`not exists (select 1 from transfer_evidence n where n.replaces_id = "transfer_evidence"."id")`,
        sql`exists (select 1 from stored_file f where f.id = "transfer_evidence"."file_id" and f.removed_at is null)`,
        sql`not exists (select 1 from payment_match_evidence e join ${payment} p on p.match_id = e.match_id
          where e.evidence_id = "transfer_evidence"."id")`,
      ),
    )
    .orderBy(desc(transferEvidence.createdAt))
    .limit(mostShown);
}
export type EvidenceItem = Awaited<ReturnType<typeof listEvidence>>[number];
