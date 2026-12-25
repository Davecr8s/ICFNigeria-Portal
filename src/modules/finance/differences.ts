import { and, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Transaction } from '@/platform/database/client';
import {
  differenceExplanation,
  type bankStates,
  type differenceKinds,
} from '@/platform/database/schema';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import {
  approvalState,
  checkFile,
  decideRequest,
  openRequest,
  requestFacts,
  withdrawRequest,
} from './approvals';
import { decisionInput } from './corrections';
import { FinanceError } from './errors';
import { audit, authorise, parse, reason, reconciliationOpen } from './shared';

export type DifferenceKind = (typeof differenceKinds)[number];
export type BankState = (typeof bankStates)[number];

const target = 'coalesce(e.line_id, e.payment_id, e.settlement_id, e.bank_entry_id)';
const part = (one: string | SQL) => (typeof one === 'string' ? sql.raw(one) : one);
/** Two people agreed on why this difference exists. Only for the kind it was written for. */
export const explained = (kind: string | SQL, id: string | SQL) =>
  sql`exists (select 1 from difference_explanation e where e.kind = ${part(kind)}
    and ${sql.raw(target)} = ${part(id)} and e.agreed_at is not null)`;

export type DifferenceRow = {
  id: string;
  kind: DifferenceKind;
  reference: string | null;
  beneficiary: string | null;
  payout: string | null;
  payoutId: string | null;
  /** What the portal recorded, or for a payout what the bank should show. */
  expectedMinor: bigint | null;
  expectedCurrency: string | null;
  expectedDay: string | null;
  /** What the provider or the bank says. */
  actualMinor: bigint | null;
  actualCurrency: string | null;
  actualDay: string | null;
  /** An online payment with this reference exists, but it is not recorded: held, or not confirmed. */
  attempt: string | null;
  day: string;
  state: 'open' | 'waiting' | 'explained';
  /** The people it is about. They may not touch it. */
  owners: string[];
};

const lagosDay = (column: string) => `(${column} at time zone 'Africa/Lagos')::date`;
const beneficiaries = (payment: string) =>
  `(select string_agg(distinct coalesce(i.beneficiary_name, m.full_name), ', ') from invoice i join member m on m.id = i.member_id
    where i.id in (select l.invoice_id from allocation l where l.payment_id = ${payment})
      or i.id = (select a.invoice_id from payment y join payment_attempt a on a.id = y.attempt_id where y.id = ${payment}))`;

/**
 * Everything that does not agree, worked out from the records each time, so that nothing can be hidden by a stored
 * status. A payment counts as missing once the provider has paid out payments of a later day. A payout counts as
 * missing once a statement of the bank goes past its day. Neither rule needs a number of days, which nobody decided.
 */
const all = sql.raw(`(
  select d.*, case
    when exists (select 1 from difference_explanation e where e.kind = d.kind and ${target} = d.id and e.agreed_at is not null)
      then 'explained'
    when exists (select 1 from difference_explanation e where e.kind = d.kind and ${target} = d.id
      and request_alive(e.approval_request_id)) then 'waiting'
    else 'open' end as state
  from (
    select l.id, c.finding as kind, l.provider_reference as reference,
      ${beneficiaries('coalesce(c.payment_id, j.payment_id)')} as beneficiary, s.provider_reference as payout, s.id as payout_id,
      coalesce(p.amount_minor, -j.amount_minor) as expected_minor, coalesce(p.currency, j.currency) as expected_currency,
      coalesce(${lagosDay('p.paid_at')}, j.executed_on) as expected_day,
      case when c.finding = 'other_line' then l.net_minor else l.gross_minor end as actual_minor, l.currency as actual_currency, l.paid_on as actual_day,
      (select a.status from payment_attempt a where c.payment_id is null and l.kind = 'payment'
        and a.provider = s.provider and a.provider_reference = l.provider_reference) as attempt,
      coalesce(l.paid_on, s.settled_on) as day,
      array(select payment_people(coalesce(c.payment_id, j.payment_id)) union
        select m.user_id from payment_attempt a join invoice i on i.id = a.invoice_id join member m on m.id = i.member_id
        where l.kind = 'payment' and a.provider = s.provider and a.provider_reference = l.provider_reference
          and m.user_id is not null) as owners
    from payout_line_check c join settlement_line l on l.id = c.line_id join settlement s on s.id = c.settlement_id
      left join payment p on p.id = c.payment_id left join adjustment j on j.id = c.adjustment_id
    where c.finding is not null
    union all
    select p.id, 'payment_missing', p.reference, ${beneficiaries('p.id')}, null, null,
      p.amount_minor, p.currency, ${lagosDay('p.paid_at')}, null, null, null, null, ${lagosDay('p.paid_at')},
      array(select payment_people(p.id))
    from payment p join payment_settlement b on b.payment_id = p.id
    where b.state = 'not_paid_out' and exists (select 1 from settlement_line l join settlement s on s.id = l.settlement_id
      where s.provider = p.provider and l.kind = 'payment' and l.paid_on > ${lagosDay('p.paid_at')})
    union all
    select s.id, 'payout_missing', s.provider_reference, null, s.provider_reference, s.id,
      s.net_minor, s.currency, s.settled_on, null, null, null, null, s.settled_on, array[]::text[]
    from settlement s where s.bank_entry_id is null
      and exists (select 1 from bank_statement t where t.currency = s.currency and t.ends_on > s.settled_on)
    union all
    select b.id, 'bank_unknown', coalesce(b.bank_reference, b.narration), null, null, null,
      null, null, null, b.amount_minor, b.currency, b.booked_on, null, b.booked_on, array[]::text[]
    from bank_entry b join bank_entry_mark k on k.bank_entry_id = b.id and k.ended_at is null
    where not exists (select 1 from settlement s where s.bank_entry_id = b.id)
  ) d
) x`);

async function read(
  db: Database | Transaction,
  wanted: SQL,
  rest = sql``,
): Promise<DifferenceRow[]> {
  const minor = (value: unknown) => (value === null ? null : BigInt(value as string));
  const { rows } = await db.execute<Record<string, unknown>>(
    sql`select x.*, x.expected_day::text as expected_day, x.actual_day::text as actual_day, x.day::text as day
      from ${all} where ${wanted} ${rest}`,
  );
  return rows.map((row) => ({
    id: row.id as string,
    kind: row.kind as DifferenceKind,
    reference: row.reference as string | null,
    beneficiary: row.beneficiary as string | null,
    payout: row.payout as string | null,
    payoutId: row.payout_id as string | null,
    expectedMinor: minor(row.expected_minor),
    expectedCurrency: row.expected_currency as string | null,
    expectedDay: row.expected_day as string | null,
    actualMinor: minor(row.actual_minor),
    actualCurrency: row.actual_currency as string | null,
    actualDay: row.actual_day as string | null,
    attempt: row.attempt as string | null,
    day: row.day as string,
    state: row.state as DifferenceRow['state'],
    owners: row.owners as string[],
  }));
}

export const differenceFilters = ['To explain', 'Waiting for approval', 'Explained'] as const;
const filters: Record<string, SQL> = {
  'To explain': sql`x.state = 'open'`,
  'Waiting for approval': sql`x.state = 'waiting'`,
  Explained: sql`x.state = 'explained'`,
};
export const differencePageSize = 25;

/** The one list of what does not agree. What was explained stays readable, after the rest. */
export async function listDifferences(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'settlement:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    filters[status] ?? sql`true`,
    q
      ? sql`(x.reference ilike ${like} or x.beneficiary ilike ${like} or x.payout ilike ${like})`
      : undefined,
  )!;
  const { rows } = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from ${all} where ${wanted}`,
  );
  return {
    rows: await read(
      db,
      wanted,
      sql`order by (x.state = 'explained'), x.day, x.id limit ${differencePageSize} offset ${(page - 1) * differencePageSize}`,
    ),
    total: rows[0]!.n,
  };
}
/** Differences that nobody has explained yet, or whose explanation still waits. */
export async function countOpenDifferences(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'settlement:view');
  return differenceCount(db);
}
export async function differenceCount(db: Database): Promise<number> {
  const { rows } = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from ${all} where x.state <> 'explained'`,
  );
  return rows[0]!.n;
}

const explanationRows = (db: Database, wanted: SQL) =>
  db
    .select({
      id: differenceExplanation.id,
      kind: differenceExplanation.kind,
      targetId: sql<string>`coalesce(${differenceExplanation.lineId}, ${differenceExplanation.paymentId},
        ${differenceExplanation.settlementId}, ${differenceExplanation.bankEntryId})`,
      evidence: differenceExplanation.evidence,
      createdAt: differenceExplanation.createdAt,
      state: approvalState(differenceExplanation.approvalRequestId),
      reason: sql<string>`(select r.reason from approval_request r where r.id = ${differenceExplanation.approvalRequestId})`,
      ...requestFacts(db, differenceExplanation.approvalRequestId),
      file: sql<{
        id: string;
        name: string;
        ready: boolean;
      } | null>`(select json_build_object('id', f.id,
        'name', f.original_name, 'ready', f.scan_status = 'clean' and f.removed_at is null)
        from stored_file f where f.id = ${differenceExplanation.evidenceFileId})`,
    })
    .from(differenceExplanation)
    .where(wanted)
    .orderBy(differenceExplanation.createdAt)
    .limit(100);

export async function getDifference(db: Database, actor: Actor, id: string) {
  authorise(actor, 'settlement:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [found] = await read(db, sql`x.id = ${id}::uuid`);
  if (!found) return null;
  const { owners, ...row } = found;
  const all = await explanationRows(
    db,
    sql`${id}::uuid in (${differenceExplanation.lineId}, ${differenceExplanation.paymentId},
      ${differenceExplanation.settlementId}, ${differenceExplanation.bankEntryId})`,
  );
  return {
    ...row,
    isOwn: owners.includes(actor.userId),
    explanations: all.map(({ askedById, ...one }) => ({
      ...one,
      isRequester: askedById === actor.userId,
    })),
  };
}
export type DifferenceView = NonNullable<Awaited<ReturnType<typeof getDifference>>>;

const mustBeOpen = () => {
  if (!reconciliationOpen()) throw new FinanceError('reconciliation_closed');
};
/** One command at a time for each difference. The database takes the same lock. */
const lock = (tx: Transaction, id: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(72419014, hashtext(${id}))`);

const columnFor = (kind: DifferenceKind, id: string) =>
  kind === 'payment_missing'
    ? { paymentId: id }
    : kind === 'payout_missing'
      ? { settlementId: id }
      : kind === 'bank_unknown'
        ? { bankEntryId: id }
        : { lineId: id };

/** Finance says why the two do not agree, with evidence. It changes no amount, and the difference stays readable. */
export async function explainDifference(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'settlement:manage');
  mustBeOpen();
  const data = parse(
    z.object({
      id: z.uuid(),
      reason,
      evidence: reason,
      file: z.preprocess((value) => value || undefined, z.uuid().optional()),
    }),
    raw,
  );
  await db.transaction(async (tx) => {
    await lock(tx, data.id);
    const [row] = await read(tx, sql`x.id = ${data.id}::uuid`);
    if (!row) throw new FinanceError('no_difference');
    if (row.state !== 'open') throw new FinanceError('not_open');
    if (row.owners.includes(actor.userId)) throw new FinanceError('own_record');
    const about = ['finance_difference', data.id] as const;
    const requestId = await openRequest(tx, actor, 'finance_difference', data.reason, about);
    await tx.insert(differenceExplanation).values({
      kind: row.kind,
      ...columnFor(row.kind, data.id),
      evidence: data.evidence,
      evidenceFileId: await checkFile(tx, actor, data.file),
      approvalRequestId: requestId,
    });
    await audit(tx, actor.userId, about, 'difference.explained', {
      reason: data.reason,
      metadata: { kind: row.kind },
    });
  });
}

async function lockExplanation(tx: Transaction, id: string) {
  const [row] = await tx
    .select()
    .from(differenceExplanation)
    .where(eq(differenceExplanation.id, id));
  if (!row) throw new FinanceError('not_found');
  const about = (row.lineId ?? row.paymentId ?? row.settlementId ?? row.bankEntryId)!;
  await lock(tx, about);
  return { row, about };
}

export async function withdrawExplanation(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'settlement:manage');
  const data = parse(z.object({ explanation: z.uuid() }), raw);
  await db.transaction(async (tx) => {
    const { row, about } = await lockExplanation(tx, data.explanation);
    await withdrawRequest(tx, actor, row.approvalRequestId);
    await audit(tx, actor.userId, ['finance_difference', about], 'difference.withdrawn');
  });
}

/** The second person. If the difference changed in the meantime, the explanation no longer fits and is not agreed. */
export async function decideExplanation(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'difference:approve');
  mustBeOpen();
  const data = parse(z.object({ explanation: z.uuid(), ...decisionInput }), raw);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const { row, about } = await lockExplanation(tx, data.explanation);
    const [difference] = await read(tx, sql`x.id = ${about}::uuid`);
    if (difference?.owners.includes(actor.userId)) throw new FinanceError('own_record');
    if (data.decision === 'approved' && difference?.kind !== row.kind)
      throw new FinanceError('no_difference');
    const target = ['finance_difference', about] as const;
    await decideRequest(tx, actor, row.approvalRequestId, data, target);
    if (data.decision === 'approved')
      await tx
        .update(differenceExplanation)
        .set({ agreedAt: new Date() })
        .where(eq(differenceExplanation.id, row.id));
    await audit(tx, actor.userId, target, `difference.${data.decision}`, {
      reason: data.reason,
      metadata: { kind: row.kind },
    });
  });
}

/** For the approver: each explanation with both sides of the difference. */
export async function listWaitingExplanations(db: Database, actor: Actor) {
  authorise(actor, 'difference:approve');
  const waiting = await explanationRows(
    db,
    sql`${approvalState(differenceExplanation.approvalRequestId)} = 'waiting'`,
  );
  const found = [];
  for (const { askedById, ...one } of waiting) {
    const [about] = await read(db, sql`x.id = ${one.targetId}::uuid`);
    const { owners, ...row } = about ?? { owners: [] as string[] };
    found.push({
      ...one,
      /** Null when the two agree by now. It can only be refused then. */
      about: about ? (row as Omit<DifferenceRow, 'owners'>) : null,
      mayDecide: askedById !== actor.userId && !owners.includes(actor.userId),
    });
  }
  return found;
}
export type WaitingExplanation = Awaited<ReturnType<typeof listWaitingExplanations>>[number];
