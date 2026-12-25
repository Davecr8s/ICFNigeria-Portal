import { and, asc, eq, inArray, isNull, not, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import {
  chooseTier,
  openCycles,
  paymentOnItsWay,
  readEvidence,
  renewalsOpen,
  rulesOf,
} from '@/modules/finance';
import { writeCsv } from '@/modules/membership';
import { exportRows } from '@/platform/audit/export';
import type { Database, Executor } from '@/platform/database/client';
import {
  chapterStatusChange,
  invoice,
  invoiceBalance,
  invoiceLine,
  member,
  memberProfile,
  membershipRenewal,
  membershipTerm,
  renewalStatus,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { IdentityError } from './errors';
import { chapterStatusNames, globalStatusNames } from './records';
import {
  audit,
  authorise,
  latestFinding,
  mergesOf,
  parse,
  reason,
  today,
  type MemberRow,
} from './shared';

/** Why settled renewal dues have not renewed a membership. DRAFT until ICF Nigeria answers D03. */
export type RenewalHold =
  'closed' | 'joined' | 'ended' | 'evidence' | 'tier_changed' | 'term_over' | 'has_term';

/** Renewal invoices that verified money or an approved exemption covers, and that opened no term yet. */
const settledBills = (db: Executor, wanted?: SQL) =>
  db
    .select({
      bill: invoice,
      settledMinor: invoiceBalance.allocatedMinor,
      exemptedMinor: invoiceBalance.exemptedMinor,
    })
    .from(invoice)
    .innerJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .innerJoin(
      invoiceLine,
      and(eq(invoiceLine.invoiceId, invoice.id), eq(invoiceLine.purpose, 'renewal')),
    )
    .leftJoin(membershipRenewal, eq(membershipRenewal.invoiceId, invoice.id))
    .where(
      and(
        eq(invoice.status, 'issued'),
        isNull(membershipRenewal.id),
        sql`${invoiceBalance.balanceMinor} <= 0`,
        wanted,
      ),
    )
    .orderBy(asc(invoice.renewalYear));

async function holdsOn(db: Executor, person: MemberRow, bill: typeof invoice.$inferSelect) {
  const holds: RenewalHold[] = [];
  if (!renewalsOpen()) holds.push('closed');
  if ((await mergesOf(db, person.id)).joinedTo) holds.push('joined');
  if (person.chapterStatus !== 'active' && person.chapterStatus !== 'lapsed') holds.push('ended');
  // Evidence that only grew old since the invoice was issued does not matter. A newer finding does: the
  // invoice never changes, so a person must look when it leads to another tier.
  const finding = await latestFinding(db, person.id);
  if ((finding?.id ?? null) !== bill.globalStatusCheckId) {
    const evidence = await readEvidence(db, person.id, today());
    if (evidence.hold) holds.push('evidence');
    else {
      const tier = chooseTier(await rulesOf(db, [bill.feeScheduleId!]), 'renewal', evidence.status);
      if (typeof tier === 'string' || tier.annual.tierCode !== bill.tierCode)
        holds.push('tier_changed');
    }
  }
  if (bill.termEndsOn! < today()) holds.push('term_over');
  if (
    await db.$count(
      membershipTerm,
      and(
        eq(membershipTerm.memberId, person.id),
        sql`daterange(${membershipTerm.startsOn}, coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn}), '[]')
          && daterange(${bill.termStartsOn}::date, ${bill.termEndsOn}::date, '[]')`,
      ),
    )
  )
    holds.push('has_term');
  return holds;
}

export type RenewalResult = 'renewed' | 'nothing_settled' | 'held';

/**
 * Adds the next membership period once the renewal dues are settled, and makes a lapsed member active again.
 * The Chapter ID never changes. Payment posting calls this (P18), the approval of an exemption does, and the
 * worker looks again. However often it runs, one invoice opens one period.
 */
export async function renewIfReady(db: Database, memberId: string): Promise<RenewalResult> {
  return db.transaction(async (tx) => {
    const [person] = await tx.select().from(member).where(eq(member.id, memberId)).for('update');
    if (!person) return 'nothing_settled';
    const bills = await settledBills(tx, eq(invoice.memberId, memberId));
    for (const { bill, settledMinor, exemptedMinor } of bills) {
      if ((await holdsOn(tx, person, bill)).length) continue;
      const [term] = await tx
        .insert(membershipTerm)
        .values({
          memberId,
          tierCode: bill.tierCode!,
          startsOn: bill.termStartsOn!,
          endsOn: bill.termEndsOn!,
        })
        .returning({ id: membershipTerm.id });
      const from = person.chapterStatus as 'active' | 'lapsed';
      const [renewal] = await tx
        .insert(membershipRenewal)
        .values({
          memberId,
          invoiceId: bill.id,
          termId: term!.id,
          fromStatus: from,
          settledMinor,
          exemptedMinor,
          currency: bill.currency,
        })
        .returning({ id: membershipRenewal.id });
      const why = `Renewal invoice ${bill.reference} settled`;
      if (from === 'lapsed')
        await tx.insert(chapterStatusChange).values({
          memberId,
          fromStatus: 'lapsed',
          toStatus: 'active',
          reason: why,
          changedAt: new Date(),
        });
      await audit(tx, null, memberId, 'membership.renewed', {
        reason: why,
        metadata: { renewal: renewal!.id, invoice: bill.id, term: term!.id },
      });
      if (person.userId)
        await queueMessage(tx, {
          kind: 'membership.renewed',
          to: person.userId,
          about: ['member', memberId],
          key: renewal!.id,
        });
      return 'renewed';
    }
    return bills.length ? 'held' : 'nothing_settled';
  });
}

/** For the worker: everyone whose renewal dues are settled but who has no new period yet. */
export async function renewWaiting(db: Database): Promise<number> {
  if (!renewalsOpen()) return 0;
  let renewed = 0;
  for (const id of new Set((await settledBills(db)).map((row) => row.bill.memberId)))
    if ((await renewIfReady(db, id)) === 'renewed') renewed += 1;
  return renewed;
}

/** For Membership: why settled dues have not renewed this person. Null when nothing is waiting. */
export async function getRenewalHolds(
  db: Database,
  actor: Actor,
  memberId: string,
): Promise<RenewalHold[] | null> {
  authorise(actor, 'billing_status:view');
  const [person] = await db.select().from(member).where(eq(member.id, memberId));
  const [first] = person ? await settledBills(db, eq(invoice.memberId, memberId)) : [];
  return person && first ? holdsOn(db, person, first.bill) : null;
}

/**
 * Lapsing by itself touches only what is plain: an active member without a period today whose issued dues are
 * wholly unpaid after the approved grace. Never someone on a review hold, never invoiced, part paid, with agreed
 * instalments, or with a payment on its way. The database checks most of this again.
 */
const overdue = and(
  eq(renewalStatus.chapterStatus, 'active'),
  eq(renewalStatus.state, 'due'),
  eq(renewalStatus.onHold, false),
  eq(renewalStatus.inTermToday, false),
  sql`greatest(${renewalStatus.graceEndsOn}, ${renewalStatus.dueOn}) < (now() at time zone 'Africa/Lagos')::date`,
  not(paymentOnItsWay(sql`"renewal_status"."invoice_id"`)),
  // Agreed instalments, and money that went back: a person decides, not the calendar (D07).
  sql`not exists (select 1 from instalment_plan p where p.invoice_id = "renewal_status"."invoice_id"
    and p.approved_at is not null and p.ended_at is null)`,
  sql`not exists (select 1 from membership_review r where r.member_id = "renewal_status"."member_id"
    and r.closed_at is null)`,
);

export async function lapseOverdue(db: Database): Promise<number> {
  if (!renewalsOpen()) return 0;
  const found = await db.select({ id: renewalStatus.memberId }).from(renewalStatus).where(overdue);
  let lapsed = 0;
  for (const id of new Set(found.map((row) => row.id)))
    lapsed += await db.transaction(async (tx) => {
      const [person] = await tx.select().from(member).where(eq(member.id, id)).for('update');
      await tx
        .select({ id: invoice.id })
        .from(invoice)
        .where(and(eq(invoice.memberId, id), eq(invoice.status, 'issued')))
        .orderBy(invoice.id)
        .for('update');
      // Read again under the locks: a payment may have arrived.
      const [row] = await tx
        .select()
        .from(renewalStatus)
        .where(and(eq(renewalStatus.memberId, id), overdue))
        .orderBy(asc(renewalStatus.renewalYear))
        .limit(1);
      if (!row) return 0;
      const why = `Dues for ${row.renewalYear} unpaid after the approved days of grace`;
      const [change] = await tx
        .insert(chapterStatusChange)
        .values({
          memberId: id,
          fromStatus: 'active',
          toStatus: 'lapsed',
          reason: why,
          changedAt: new Date(),
        })
        .returning({ id: chapterStatusChange.id });
      await audit(tx, null, id, 'membership.lapsed', {
        reason: why,
        metadata: { invoice: row.invoiceId, year: row.renewalYear },
      });
      if (person!.userId)
        await queueMessage(tx, {
          kind: 'membership.lapsed',
          to: person!.userId,
          about: ['member', id],
          key: String(change!.id),
        });
      return 1;
    });
  return lapsed;
}

const unpaid = ['on_hold', 'not_started', 'due', 'part_paid'] as const;
export const renewalStateNames = {
  on_hold: 'ICF Global evidence to review',
  not_started: 'Dues not confirmed',
  due: 'Payment due',
  part_paid: 'Part paid',
  settled: 'Settled, not renewed',
  renewed: 'Renewed',
  interim: 'In the January register',
} as const;
const extraFilters = {
  unpaid: 'Unpaid',
  late: 'Unpaid after grace',
  affiliates: 'Unpaid ICF Global affiliates',
};
export const renewalFilters: readonly string[] = [
  ...Object.values(renewalStateNames),
  ...Object.values(extraFilters),
];
export const renewalPageSize = 25;

const members = inArray(renewalStatus.chapterStatus, ['active', 'lapsed']);
const affiliates = and(
  eq(renewalStatus.chapterStatus, 'pending'),
  eq(renewalStatus.globalStatus, 'valid'),
  inArray(renewalStatus.state, unpaid),
);

/** One row for each member and open year. People who never became members show only under their own filter. */
export async function listRenewals(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'renewal:view');
  const cycles = (await openCycles(db)).map((cycle) => cycle.id);
  if (!cycles.length) return { rows: [], total: 0, counts: [] };
  const text = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const state = (Object.keys(renewalStateNames) as (keyof typeof renewalStateNames)[]).find(
    (key) => renewalStateNames[key] === status,
  );
  const open = inArray(renewalStatus.cycleId, cycles);
  const wanted = and(
    open,
    status === extraFilters.affiliates ? affiliates : members,
    state && eq(renewalStatus.state, state),
    status === extraFilters.unpaid ? inArray(renewalStatus.state, unpaid) : undefined,
    status === extraFilters.late
      ? and(
          inArray(renewalStatus.state, unpaid),
          sql`${renewalStatus.graceEndsOn} < (now() at time zone 'Africa/Lagos')::date`,
        )
      : undefined,
    q
      ? or(sql`${member.fullName} ilike ${text}`, sql`${member.chapterId} ilike ${text}`)
      : undefined,
  );
  const found = db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      year: renewalStatus.renewalYear,
      chapterStatus: renewalStatus.chapterStatus,
      state: renewalStatus.state,
      graceEndsOn: renewalStatus.graceEndsOn,
    })
    .from(renewalStatus)
    .innerJoin(member, eq(member.id, renewalStatus.memberId))
    .where(wanted);
  // Counted first: adding a limit changes the query itself, and the count would then stop at one page.
  const total = await db.$count(found.as('found'));
  const [rows, counts] = await Promise.all([
    found
      .orderBy(asc(renewalStatus.renewalYear), asc(member.fullName), asc(member.id))
      .limit(renewalPageSize)
      .offset((page - 1) * renewalPageSize),
    db
      .select({ state: renewalStatus.state, count: sql<number>`count(*)::int` })
      .from(renewalStatus)
      .where(and(open, members))
      .groupBy(renewalStatus.state),
  ]);
  return {
    rows,
    total,
    counts: (Object.keys(renewalStateNames) as (keyof typeof renewalStateNames)[]).map((key) => ({
      filter: renewalStateNames[key],
      count: counts.find((row) => row.state === key)?.count ?? 0,
    })),
  };
}

/** How many members of the open years have renewed. Totals only. */
export async function getRenewalMeasure(db: Database, actor: Actor) {
  authorise(actor, 'measure:view');
  const cycles = (await openCycles(db)).map((cycle) => cycle.id);
  if (!cycles.length) return { part: 0, whole: 0 };
  const [row] = await db
    .select({
      part: sql<number>`count(*) filter (where ${renewalStatus.state} = 'renewed')::int`,
      whole: sql<number>`count(*)::int`,
    })
    .from(renewalStatus)
    .where(and(inArray(renewalStatus.cycleId, cycles), members));
  return row!;
}

/**
 * The unpaid list for follow-up, one year and one group at a time. DRAFT contents until D24: no amounts, no bank
 * details. It is recorded with its reason. The portal never reads or changes a WhatsApp group.
 */
export async function exportUnpaid(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'renewal:export');
  const data = parse(
    z.object({ cycle: z.uuid(), who: z.enum(['members', 'affiliates']), reason }),
    input,
  );
  if (!renewalsOpen()) throw new IdentityError('closed');
  if (!recentlyConfirmed(actor)) throw new IdentityError('confirmation_needed');
  return db.transaction(async (tx) => {
    const cycle = (await openCycles(tx)).find((one) => one.id === data.cycle);
    if (!cycle) throw new IdentityError('not_open');
    const rows = await exportRows(
      tx,
      actor,
      {
        name: 'unpaid_renewals',
        permission: 'renewal:export',
        reason: data.reason,
        filter: { year: String(cycle.year), who: data.who },
      },
      () =>
        tx
          .select({
            name: member.fullName,
            email: sql<string | null>`coalesce(${user.email}, ${member.contactEmail})`,
            phone: memberProfile.phone,
            chapterStatus: renewalStatus.chapterStatus,
            globalStatus: renewalStatus.globalStatus,
            state: renewalStatus.state,
          })
          .from(renewalStatus)
          .innerJoin(member, eq(member.id, renewalStatus.memberId))
          .leftJoin(user, eq(user.id, member.userId))
          .leftJoin(memberProfile, eq(memberProfile.memberId, member.id))
          .where(
            and(
              eq(renewalStatus.cycleId, cycle.id),
              data.who === 'members'
                ? and(members, inArray(renewalStatus.state, unpaid))
                : affiliates,
            ),
          )
          .orderBy(asc(member.fullName), asc(member.id)),
    );
    return {
      name: `unpaid-${data.who}-${cycle.year}.csv`,
      body: writeCsv([
        ['Name', 'Email', 'Phone', 'Chapter status', 'ICF Global status', 'Paid status'],
        ...rows.map((row) => [
          row.name,
          row.email ?? '',
          row.phone ?? '',
          chapterStatusNames[row.chapterStatus],
          row.globalStatus ? globalStatusNames[row.globalStatus] : 'Not recorded',
          row.state === 'part_paid' ? 'Part paid' : 'Unpaid',
        ]),
      ]),
    };
  });
}
