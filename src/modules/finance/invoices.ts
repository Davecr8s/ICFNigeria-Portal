import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  allocation,
  feeRule,
  feeSchedule,
  invoice,
  invoiceBalance,
  invoiceLine,
  member,
  membershipTerm,
  payer,
  payment,
  receipt,
  user,
} from '@/platform/database/schema';
import { exportRows } from '@/platform/audit/export';
import { writeCsv } from '@/platform/files/csv';
import { queueMessage } from '@/platform/messages/queue';
import { decide, recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import { getStanding, memberOwner, standingNeeded } from '@/platform/permissions/standing';
import type { BillingStatus } from './billing';
import {
  approvedApplication,
  readEvidence,
  wasJoined,
  type EvidenceHold,
  type MemberRow,
} from './eligibility';
import { FinanceError } from './errors';
import {
  chooseTier,
  inForce,
  isDues,
  type FeePurpose,
  type FeeRule,
  type Schedule,
  type TierStatus,
} from './fee-rules';
import { rulesOf } from './fees';
import { plansInForce, type PlanView } from './instalments';
import {
  addDays,
  audit,
  authorise,
  hasPaymentOnItsWay,
  invoicesOpen,
  parse,
  reason,
  today,
  violated,
} from './shared';

export type InvoiceHold =
  | EvidenceHold
  | 'no_fees'
  | 'not_approved'
  | 'ended'
  | 'joined'
  | 'no_tier'
  | 'several_tiers'
  | 'already_invoiced'
  | 'in_register'
  | 'has_term'
  | 'due_date_passed';

type Line = {
  ruleId: string;
  purpose: FeePurpose;
  description: string;
  quantity: number;
  unitMinor: bigint;
  amountMinor: bigint;
};
type Dues = {
  renewalYear: number;
  tierCode: string;
  tierName: string;
  termStartsOn: string;
  termEndsOn: string;
  globalStatus: TierStatus;
  checkId: string | null;
  applicationId: string | null;
};
export type Bill = {
  scheduleId: string;
  currency: string;
  dueOn: string;
  lines: Line[];
  totalMinor: bigint;
  dues: Dues | null;
};

const scheduleInForce = async (db: Executor, id: string, on: string) => {
  const [row] = await db.select().from(feeSchedule).where(eq(feeSchedule.id, id));
  return row && inForce(row, on) ? row : null;
};
const line = (rule: FeeRule, quantity = 1): Line => ({
  ruleId: rule.id,
  purpose: rule.purpose,
  description: rule.description,
  quantity,
  unitMinor: rule.amountMinor,
  amountMinor: rule.amountMinor * BigInt(quantity),
});
/** Null when a fixed due date has passed: a new date needs an approved version, not a guess. */
function dueDate(schedule: Schedule, on: string): string | null {
  const due = schedule.dueOn ?? (schedule.dueDays === null ? null : addDays(on, schedule.dueDays));
  return due && due >= on ? due : null;
}
const billOf = (schedule: Schedule, lines: Line[], dueOn: string, dues: Dues | null): Bill => ({
  scheduleId: schedule.id,
  currency: schedule.currency,
  dueOn,
  lines,
  totalMinor: lines.reduce((sum, one) => sum + one.amountMinor, 0n),
  dues,
});

/**
 * The dues that the approved fees and the reviewed evidence lead to, or everything that holds them up.
 * A pending member with an approved application is new; an active or lapsed one is renewing.
 */
export async function assessDues(
  db: Executor,
  person: MemberRow,
  scheduleId: string,
  on = today(),
): Promise<{ holds: InvoiceHold[]; bill: Bill | null }> {
  const holds: InvoiceHold[] = [];
  if (await wasJoined(db, person.id)) return { holds: ['joined'], bill: null };
  if (person.chapterStatus === 'suspended' || person.chapterStatus === 'closed')
    return { holds: ['ended'], bill: null };
  const schedule = await scheduleInForce(db, scheduleId, on);
  const purpose = person.chapterStatus === 'pending' ? 'membership' : 'renewal';
  const rules = schedule ? await rulesOf(db, [schedule.id]) : [];
  const usable =
    schedule?.renewalYear && schedule.termStartsOn && schedule.termEndsOn
      ? {
          ...schedule,
          year: schedule.renewalYear,
          from: schedule.termStartsOn,
          to: schedule.termEndsOn,
        }
      : null;
  if (!usable || !rules.some((rule) => rule.purpose === purpose)) holds.push('no_fees');
  if (purpose === 'membership' && !(await approvedApplication(db, person.id)))
    holds.push('not_approved');
  const evidence = await readEvidence(db, person.id, on);
  if (evidence.hold) holds.push(evidence.hold);
  if (usable) {
    const [invoiced, register, terms] = await Promise.all([
      db.$count(
        invoice,
        and(
          eq(invoice.memberId, person.id),
          eq(invoice.renewalYear, usable.year),
          eq(invoice.status, 'issued'),
        ),
      ),
      // Also for a record joined to this one. The database refuses the invoice too.
      db.$count(
        member,
        and(eq(member.id, person.id), sql`in_register(${member.id}, ${usable.year})`),
      ),
      db.$count(
        membershipTerm,
        and(
          eq(membershipTerm.memberId, person.id),
          sql`daterange(${membershipTerm.startsOn}, coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn}), '[]')
            && daterange(${usable.from}::date, ${usable.to}::date, '[]')`,
        ),
      ),
    ]);
    if (invoiced) holds.push('already_invoiced');
    if (register) holds.push('in_register');
    if (terms) holds.push('has_term');
  }
  const dueOn = schedule && dueDate(schedule, on);
  if (schedule && !dueOn) holds.push('due_date_passed');
  if (holds.length || !usable || !dueOn || evidence.hold !== null) return { holds, bill: null };
  const tier = chooseTier(rules, purpose, evidence.status);
  if (typeof tier === 'string') return { holds: [tier], bill: null };
  const lines = [...(tier.joining ? [tier.joining] : []), tier.annual].map((rule) => line(rule));
  return {
    holds: [],
    bill: billOf(usable, lines, dueOn, {
      renewalYear: usable.year,
      tierCode: tier.annual.tierCode!,
      tierName: tier.annual.tierName!,
      termStartsOn: usable.from,
      termEndsOn: usable.to,
      globalStatus: evidence.status,
      checkId: evidence.checkId,
      applicationId: evidence.applicationId,
    }),
  };
}

/** Approved fees that can be used today: one entry for each membership year, and the other purposes. */
export async function getFeeChoices(db: Database, actor: Actor) {
  authorise(actor, 'invoice:issue');
  const on = today();
  const schedules = (
    await db
      .select()
      .from(feeSchedule)
      .where(eq(feeSchedule.status, 'approved'))
      .orderBy(asc(feeSchedule.renewalYear), asc(feeSchedule.name))
  ).filter((row) => inForce(row, on));
  const rules = await rulesOf(
    db,
    schedules.map((row) => row.id),
  );
  return {
    years: schedules.flatMap((row) =>
      row.renewalYear
        ? [{ id: row.id, year: row.renewalYear, name: row.name, version: row.version }]
        : [],
    ),
    others: rules
      .filter((rule) => !isDues(rule.purpose))
      .map((rule) => {
        const schedule = schedules.find((row) => row.id === rule.scheduleId)!;
        return {
          id: rule.id,
          description: rule.description,
          amountMinor: rule.amountMinor,
          currency: schedule.currency,
          schedule: `${schedule.name}, version ${schedule.version}`,
        };
      }),
  };
}

const invoiceInput = z
  .object({
    member: z.uuid(),
    kind: z.enum(['dues', 'other']),
    schedule: z.union([z.literal(''), z.uuid()]).default(''),
    lines: z
      .array(z.object({ rule: z.uuid(), quantity: z.number().int().min(1).max(100) }))
      .max(20)
      .default([]),
    payerKind: z.enum(['member', 'person', 'organisation']).default('member'),
    payerName: z.string().trim().max(120).default(''),
    payerEmail: z.union([z.literal(''), z.email().max(200)]).default(''),
    replaces: z.union([z.literal(''), z.uuid()]).default(''),
  })
  .refine((data) => data.kind !== 'dues' || data.schedule !== '')
  .refine((data) => data.payerKind === 'member' || data.payerName.length >= 2);
type InvoiceInput = z.infer<typeof invoiceInput>;

/** Approved purposes other than dues. They never affect a membership. */
async function otherBill(
  db: Executor,
  person: MemberRow,
  data: InvoiceInput,
): Promise<{ holds: InvoiceHold[]; bill: Bill | null }> {
  if (await wasJoined(db, person.id)) return { holds: ['joined'], bill: null };
  if (person.chapterStatus === 'suspended' || person.chapterStatus === 'closed')
    return { holds: ['ended'], bill: null };
  if (!data.lines.length) throw new FinanceError('no_lines');
  const ids = data.lines.map((one) => one.rule);
  if (new Set(ids).size !== ids.length) throw new FinanceError('invalid_input');
  const rules = await db.select().from(feeRule).where(inArray(feeRule.id, ids));
  if (rules.length !== ids.length || rules.some((rule) => isDues(rule.purpose)))
    throw new FinanceError('invalid_input');
  // An invoice names one fee version, so purposes from two schedules need two invoices.
  if (new Set(rules.map((rule) => rule.scheduleId)).size > 1)
    throw new FinanceError('mixed_schedules');
  const on = today();
  const schedule = await scheduleInForce(db, rules[0]!.scheduleId, on);
  if (!schedule) return { holds: ['no_fees'], bill: null };
  const dueOn = dueDate(schedule, on);
  if (!dueOn) return { holds: ['due_date_passed'], bill: null };
  const lines = data.lines.map((one) =>
    line(
      rules.find((rule) => rule.id === one.rule)!,
      one.quantity,
    ),
  );
  return { holds: [], bill: billOf(schedule, lines, dueOn, null) };
}

export const fingerprint = (content: unknown) =>
  createHash('sha256')
    .update(
      JSON.stringify(content, (_, value) => (typeof value === 'bigint' ? value.toString() : value)),
    )
    .digest('hex');

/** Works out the whole invoice. Reads only: nothing is stored until it is issued. */
async function draw(db: Executor, actor: Actor, data: InvoiceInput) {
  const [person] = await db.select().from(member).where(eq(member.id, data.member));
  if (!person) throw new FinanceError('not_found');
  if (person.userId === actor.userId) throw new FinanceError('own_record');
  if (data.replaces) {
    const [old] = await db.select().from(invoice).where(eq(invoice.id, data.replaces));
    if (!old || old.status !== 'void' || old.memberId !== person.id)
      throw new FinanceError('not_open');
    if (await db.$count(invoice, eq(invoice.replacesInvoiceId, old.id)))
      throw new FinanceError('already_replaced');
  }
  const { holds, bill } =
    data.kind === 'dues'
      ? await assessDues(db, person, data.schedule)
      : await otherBill(db, person, data);
  const paidBy = data.payerKind === 'member' ? person.fullName : data.payerName;
  // A fingerprint of everything on screen, so that what is issued is what was read.
  const token = bill
    ? fingerprint([person.id, person.fullName, person.chapterId, paidBy, data, bill])
    : null;
  return { person, holds, bill, paidBy, token };
}

/** Shows what would be issued, or why it is held. */
export async function previewInvoice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'invoice:issue');
  const { person, holds, bill, paidBy, token } = await draw(db, actor, parse(invoiceInput, input));
  return {
    beneficiary: person.fullName,
    chapterId: person.chapterId,
    paidBy,
    holds,
    bill,
    token,
  };
}
export type InvoicePreview = Awaited<ReturnType<typeof previewInvoice>>;

/** Writes one issued invoice with its audit entry and message. The caller has checked everything on it. */
export async function writeInvoice(
  tx: Transaction,
  actor: Actor,
  person: MemberRow,
  bill: Bill,
  how: { kind: string; payerId: string | null; payerName: string; replaces: string | null },
): Promise<string> {
  const number = await tx.execute<{ n: string }>(sql`select nextval('invoice_number')::text as n`);
  const reference = `INV-${number.rows[0]!.n.padStart(6, '0')}`;
  const [draft] = await tx
    .insert(invoice)
    .values({
      reference,
      memberId: person.id,
      payerId: how.payerId,
      feeScheduleId: bill.scheduleId,
      currency: bill.currency,
      totalMinor: bill.totalMinor,
      dueOn: bill.dueOn,
      createdBy: actor.userId,
      replacesInvoiceId: how.replaces,
      beneficiaryName: person.fullName,
      beneficiaryChapterId: person.chapterId,
      payerName: how.payerName,
      ...(bill.dues && {
        periodLabel: `Membership year ${bill.dues.renewalYear}`,
        renewalYear: bill.dues.renewalYear,
        termStartsOn: bill.dues.termStartsOn,
        termEndsOn: bill.dues.termEndsOn,
        tierCode: bill.dues.tierCode,
        tierName: bill.dues.tierName,
        globalStatus: bill.dues.globalStatus,
        globalStatusCheckId: bill.dues.checkId,
        applicationId: bill.dues.applicationId,
      }),
    })
    .returning({ id: invoice.id });
  const id = draft!.id;
  await tx.insert(invoiceLine).values(
    bill.lines.map((one, index) => ({
      invoiceId: id,
      position: index + 1,
      purpose: one.purpose,
      feeRuleId: one.ruleId,
      description: one.description,
      quantity: one.quantity,
      unitMinor: one.unitMinor,
      amountMinor: one.amountMinor,
    })),
  );
  await tx
    .update(invoice)
    .set({ status: 'issued', issuedAt: new Date(), issuedBy: actor.userId })
    .where(eq(invoice.id, id));
  await audit(tx, actor.userId, ['invoice', id], 'invoice.issued', {
    metadata: { reference, kind: how.kind, replaces: how.replaces },
  });
  if (person.userId)
    await queueMessage(tx, {
      kind: 'invoice.issued',
      to: person.userId,
      about: ['invoice', id],
      key: id,
    });
  return reference;
}

/** Issues exactly the invoice that was previewed. If a fee or the evidence changed since, it is refused. */
export async function issueInvoice(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'invoice:issue');
  if (!invoicesOpen()) throw new FinanceError('closed');
  const { token } = parse(z.object({ token: z.string().length(64) }), input);
  const data = parse(invoiceInput, input);
  try {
    return await db.transaction(async (tx) => {
      // Nothing about this person changes until the invoice is there.
      await tx
        .select({ id: member.id })
        .from(member)
        .where(eq(member.id, data.member))
        .for('update');
      const drawn = await draw(tx, actor, data);
      if (drawn.holds.length || !drawn.bill) throw new FinanceError('held');
      if (drawn.token !== token) throw new FinanceError('changed');
      const { person, bill, paidBy } = drawn;
      return writeInvoice(tx, actor, person, bill, {
        kind: data.kind,
        payerId: await payerFor(tx, data),
        payerName: paidBy,
        replaces: data.replaces || null,
      });
    });
  } catch (error) {
    if (violated(error) === 'invoice_one_dues') throw new FinanceError('changed');
    if (violated(error) === 'invoice_replaces_invoice_id_unique')
      throw new FinanceError('already_replaced');
    throw error;
  }
}

/** Someone else who pays. The member who pays for themselves needs no record of their own. */
export async function payerFor(
  db: Executor,
  data: Pick<InvoiceInput, 'payerKind' | 'payerName' | 'payerEmail'>,
): Promise<string | null> {
  if (data.payerKind === 'member') return null;
  const values = {
    kind: data.payerKind,
    name: data.payerName,
    email: data.payerEmail.toLowerCase() || null,
  };
  const [known] = await db
    .select({ id: payer.id })
    .from(payer)
    .where(
      and(
        eq(payer.kind, values.kind),
        eq(payer.name, values.name),
        sql`${payer.email} is not distinct from ${values.email}`,
        sql`${payer.memberId} is null`,
      ),
    )
    .limit(1);
  if (known) return known.id;
  const [created] = await db.insert(payer).values(values).returning({ id: payer.id });
  return created!.id;
}

/** Cancels an unpaid invoice. It stays on record, and a corrected one can replace it. */
export async function voidInvoice(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'invoice:void');
  const data = parse(z.object({ invoice: z.uuid(), reason }), input);
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(invoice).where(eq(invoice.id, data.invoice)).for('update');
    if (!row || row.status === 'draft') throw new FinanceError('not_found');
    if (row.status === 'void') throw new FinanceError('not_open');
    const [person] = await tx.select().from(member).where(eq(member.id, row.memberId));
    if (person!.userId === actor.userId) throw new FinanceError('own_record');
    const [balance] = await tx
      .select()
      .from(invoiceBalance)
      .where(eq(invoiceBalance.invoiceId, row.id));
    if (balance!.allocatedMinor !== 0n || balance!.exemptedMinor !== 0n)
      throw new FinanceError('has_money');
    if (await hasPaymentOnItsWay(tx, row.id)) throw new FinanceError('payment_waiting');
    await tx
      .update(invoice)
      .set({
        status: 'void',
        voidedAt: new Date(),
        voidedBy: actor.userId,
        voidReason: data.reason,
      })
      .where(eq(invoice.id, row.id));
    await audit(tx, actor.userId, ['invoice', row.id], 'invoice.voided', { reason: data.reason });
    if (person!.userId)
      await queueMessage(tx, {
        kind: 'invoice.voided',
        to: person!.userId,
        about: ['invoice', row.id],
        key: row.id,
      });
  });
}

export const invoiceFilters = [
  'To pay',
  'Past the due date',
  'Payment due',
  'Part paid',
  'Paid',
  'Overpaid',
  'Exempt',
  'Void',
  'Dues',
  'Other purposes',
] as const;
const balanceFilter: Record<string, BillingStatus> = {
  'Payment due': 'due',
  'Part paid': 'part_paid',
  Paid: 'paid',
  Overpaid: 'overpaid',
  Exempt: 'exempt',
};
export const invoicePageSize = 25;
const like = (q: string) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

const summary = {
  id: invoice.id,
  reference: invoice.reference,
  status: invoice.status,
  beneficiary: sql<string>`coalesce(${invoice.beneficiaryName}, ${member.fullName})`,
  chapterId: invoice.beneficiaryChapterId,
  payer: invoice.payerName,
  payerKind: sql<
    'person' | 'organisation' | null
  >`(select p.kind from payer p where p.id = "invoice"."payer_id")`,
  period: invoice.periodLabel,
  renewalYear: invoice.renewalYear,
  tierName: invoice.tierName,
  termStartsOn: invoice.termStartsOn,
  termEndsOn: invoice.termEndsOn,
  currency: invoice.currency,
  totalMinor: invoice.totalMinor,
  dueOn: invoice.dueOn,
  issuedAt: invoice.issuedAt,
  voidedAt: invoice.voidedAt,
  billing: invoiceBalance.billingStatus,
  balanceMinor: invoiceBalance.balanceMinor,
  allocatedMinor: invoiceBalance.allocatedMinor,
};

const toPay = inArray(invoiceBalance.billingStatus, ['due', 'part_paid']);
/** The list, its totals and the export share this, so they cannot disagree. */
function withStatus(status: string): SQL | undefined {
  switch (status) {
    case 'To pay':
      return toPay;
    case 'Past the due date':
      return and(toPay, sql`${invoice.dueOn} < (now() at time zone 'Africa/Lagos')::date`);
    case 'Void':
      return eq(invoice.status, 'void');
    case 'Dues':
      return isNotNull(invoice.renewalYear);
    case 'Other purposes':
      return sql`${invoice.renewalYear} is null`;
    default:
      return status in balanceFilter
        ? eq(invoiceBalance.billingStatus, balanceFilter[status]!)
        : undefined;
  }
}
export type Money = { currency: string; minor: bigint };
/** How many invoices, and what is still owed on them for each currency. Extra money on one never lowers another. */
export async function invoiceTotals(db: Executor, wanted: SQL | undefined) {
  const rows = await db
    .select({
      currency: invoice.currency,
      n: sql<number>`count(*)::int`,
      owed: sql<string>`coalesce(sum(greatest(${invoiceBalance.balanceMinor}, 0)), 0)`,
    })
    .from(invoice)
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(and(ne(invoice.status, 'draft'), wanted))
    .groupBy(invoice.currency)
    .orderBy(asc(invoice.currency));
  return {
    total: rows.reduce((sum, row) => sum + row.n, 0),
    owed: rows.map((row): Money => ({ currency: row.currency, minor: BigInt(row.owed) })),
  };
}
export const invoicesToPay = (db: Executor, only?: 'dues') =>
  invoiceTotals(db, and(toPay, only && withStatus('Dues')));

/** Every invoice of one status as a file, with what was paid and what is owed. Recorded with its reason. */
export async function exportInvoices(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'finance_report:export');
  const data = parse(
    z.object({
      status: z.preprocess((value) => value || undefined, z.enum(invoiceFilters).optional()),
      reason,
    }),
    raw,
  );
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  return db.transaction(async (tx) => {
    const rows = await exportRows(
      tx,
      actor,
      {
        name: 'finance_invoices',
        permission: 'finance_report:export',
        reason: data.reason,
        filter: { status: data.status ?? 'All' },
      },
      () =>
        tx
          .select({ ...summary, exemptedMinor: invoiceBalance.exemptedMinor })
          .from(invoice)
          .innerJoin(member, eq(member.id, invoice.memberId))
          .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
          .where(and(ne(invoice.status, 'draft'), withStatus(data.status ?? '')))
          .orderBy(asc(invoice.issuedAt), asc(invoice.reference)),
    );
    return {
      name: `invoices-${today()}.csv`,
      body: writeCsv([
        [
          'Invoice',
          'Beneficiary',
          'Chapter ID',
          'Payer',
          'About',
          'Issued on',
          'Due on',
          'Status',
          'Currency',
          'Total',
          'Paid',
          'Excused',
          'Balance',
        ],
        ...rows.map((row) => [
          row.reference,
          row.beneficiary,
          row.chapterId ?? '',
          row.payer ?? '',
          row.period ?? 'Other purpose',
          row.issuedAt ? dayInLagos(row.issuedAt) : '',
          row.dueOn ?? '',
          Object.keys(balanceFilter).find((name) => balanceFilter[name] === row.billing) ?? 'Void',
          row.currency,
          row.totalMinor,
          row.allocatedMinor ?? '',
          row.exemptedMinor ?? '',
          row.balanceMinor ?? '',
        ]),
      ]),
    };
  });
}
const dayInLagos = (at: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(at);

/** Issued and void invoices, newest first. */
export async function listInvoices(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'invoice:view');
  const wanted = and(
    ne(invoice.status, 'draft'),
    withStatus(status),
    q
      ? or(
          sql`${invoice.reference} ilike ${like(q)}`,
          sql`coalesce(${invoice.beneficiaryName}, ${member.fullName}) ilike ${like(q)}`,
          sql`${invoice.beneficiaryChapterId} ilike ${like(q)}`,
          sql`${invoice.payerName} ilike ${like(q)}`,
        )
      : undefined,
  );
  const [rows, totals] = await Promise.all([
    db
      .select(summary)
      .from(invoice)
      .innerJoin(member, eq(member.id, invoice.memberId))
      .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
      .where(wanted)
      .orderBy(desc(invoice.issuedAt), desc(invoice.reference))
      .limit(invoicePageSize)
      .offset((page - 1) * invoicePageSize),
    invoiceTotals(db, wanted),
  ]);
  return { rows, ...totals };
}

const linesOf = async (db: Executor, ids: string[]) =>
  ids.length
    ? db
        .select({
          id: invoiceLine.id,
          invoiceId: invoiceLine.invoiceId,
          purpose: invoiceLine.purpose,
          description: invoiceLine.description,
          quantity: invoiceLine.quantity,
          unitMinor: invoiceLine.unitMinor,
          amountMinor: invoiceLine.amountMinor,
        })
        .from(invoiceLine)
        .where(inArray(invoiceLine.invoiceId, ids))
        .orderBy(asc(invoiceLine.position))
    : [];

/** Payments on these invoices, each with its receipt number. The receipt itself is a later step (P21). */
const receiptsOf = async (db: Executor, ids: string[]) =>
  ids.length
    ? db
        .select({
          reference: receipt.reference,
          invoiceId: allocation.invoiceId,
          amountMinor: allocation.amountMinor,
          currency: allocation.currency,
          paidAt: payment.paidAt,
          corrected: sql<boolean>`exists (select 1 from allocation back where back.reversal_of_id = "allocation"."id")`,
        })
        .from(receipt)
        .innerJoin(allocation, eq(allocation.id, receipt.allocationId))
        .innerJoin(payment, eq(payment.id, allocation.paymentId))
        .where(inArray(allocation.invoiceId, ids))
        .orderBy(asc(payment.paidAt), asc(receipt.reference))
    : [];

/** One invoice for Finance, with its fee version, its evidence and what it replaced. */
export async function getInvoice(db: Database, actor: Actor, reference: string) {
  authorise(actor, 'invoice:view');
  const [row] = await db
    .select({
      ...summary,
      memberId: invoice.memberId,
      memberUserId: member.userId,
      globalStatus: invoice.globalStatus,
      fromApplication: sql<boolean>`${invoice.applicationId} is not null`,
      voidReason: invoice.voidReason,
      replacesId: invoice.replacesInvoiceId,
      issuedBy: user.name,
      schedule: sql<string | null>`${feeSchedule.name} || ', version ' || ${feeSchedule.version}`,
    })
    .from(invoice)
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .leftJoin(feeSchedule, eq(feeSchedule.id, invoice.feeScheduleId))
    .leftJoin(user, eq(user.id, invoice.issuedBy))
    .where(and(eq(invoice.reference, reference), ne(invoice.status, 'draft')));
  if (!row) return null;
  const { memberUserId, replacesId, ...rest } = row;
  const [linked, lines, receipts] = await Promise.all([
    db
      .select({ reference: invoice.reference, replaces: invoice.replacesInvoiceId })
      .from(invoice)
      .where(
        or(
          eq(invoice.replacesInvoiceId, row.id),
          replacesId ? eq(invoice.id, replacesId) : undefined,
        ),
      ),
    linesOf(db, [row.id]),
    receiptsOf(db, [row.id]),
  ]);
  return {
    ...rest,
    lines,
    receipts,
    isOwn: memberUserId === actor.userId,
    // A receipt stays on record when its money went back, and the invoice can then be voided.
    hasMoney: (row.allocatedMinor ?? 0n) !== 0n || row.billing === 'exempt',
    replaces: linked.find((one) => one.replaces !== row.id)?.reference ?? null,
    replacedBy: linked.find((one) => one.replaces === row.id)?.reference ?? null,
  };
}
export type InvoiceView = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

/** People Finance can invoice. Only what tells two people apart: no contact details. */
export async function findBeneficiaries(db: Database, actor: Actor, q: string) {
  authorise(actor, 'invoice:issue');
  const text = q.trim();
  if (text.length < 2) return [];
  return db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
    })
    .from(member)
    .where(
      and(
        or(
          sql`${member.fullName} ilike ${like(text)}`,
          sql`${member.chapterId} ilike ${like(text)}`,
        ),
        sql`not exists (select 1 from member_merge g where g.duplicate_member_id = "member"."id")`,
      ),
    )
    .orderBy(asc(member.fullName), asc(member.id))
    .limit(20);
}
export async function getBeneficiary(db: Database, actor: Actor, id: string) {
  authorise(actor, 'invoice:issue');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select({
      id: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      status: member.chapterStatus,
    })
    .from(member)
    .where(eq(member.id, id));
  return row ?? null;
}

/** Approved applicants who have no dues invoice yet, the longest wait first. */
export async function listWaitingForInvoice(db: Database, actor: Actor) {
  authorise(actor, 'invoice:issue');
  return db
    .select({
      id: member.id,
      name: member.fullName,
      since: member.createdAt,
    })
    .from(member)
    .where(
      and(
        eq(member.chapterStatus, 'pending'),
        sql`exists (select 1 from application a where a.member_id = "member"."id" and a.status = 'approved')`,
        sql`not exists (select 1 from invoice i where i.member_id = "member"."id" and i.status = 'issued'
          and i.renewal_year is not null)`,
        sql`not exists (select 1 from member_merge g where g.duplicate_member_id = "member"."id")`,
      ),
    )
    .orderBy(asc(member.createdAt), asc(member.id))
    .limit(50);
}

/** The person's own issued and void invoices, with their lines. Null when their status does not open them. */
export async function listOwnInvoices(db: Database, actor: Actor) {
  if (decide(actor, 'own_invoice:view') !== 'allowed') throw new FinanceError('not_allowed');
  const standing = await getStanding(db, actor.userId);
  if (standing === 'none') return [];
  if (!standingNeeded['own_invoice:view']!.includes(standing)) return null;
  const rows = await db
    .select(summary)
    .from(invoice)
    .innerJoin(member, eq(member.id, invoice.memberId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(and(ne(invoice.status, 'draft'), sql`${memberOwner} = ${actor.userId}`))
    .orderBy(desc(invoice.issuedAt), desc(invoice.reference));
  const ids = rows.map((row) => row.id);
  const [lines, receipts, plans] = await Promise.all([
    linesOf(db, ids),
    receiptsOf(db, ids),
    plansInForce(db, ids),
  ]);
  return rows.map((row) => ({
    ...row,
    lines: lines.filter((one) => one.invoiceId === row.id),
    receipts: receipts.filter((one) => one.invoiceId === row.id),
    plan: ownPlan(plans.find((one) => one.invoiceId === row.id)),
  }));
}
/** Only the parts. Reasons and names of staff stay with staff. */
const ownPlan = (plan: PlanView | undefined) =>
  plan ? { parts: plan.parts, next: plan.next } : null;
export type OwnInvoice = NonNullable<Awaited<ReturnType<typeof listOwnInvoices>>>[number];

/** What Membership may see before an invoice exists: whether the dues can be worked out, and what holds them. */
export async function getDuesOutlook(db: Database, actor: Actor, memberId: string) {
  authorise(actor, 'billing_status:view');
  const [person] = await db.select().from(member).where(eq(member.id, memberId));
  if (!person) return [];
  const on = today();
  const schedules = (
    await db
      .select()
      .from(feeSchedule)
      .where(and(eq(feeSchedule.status, 'approved'), isNotNull(feeSchedule.renewalYear)))
      .orderBy(asc(feeSchedule.renewalYear))
  ).filter((row) => inForce(row, on));
  if (!schedules.length)
    return [{ year: null, tierName: null, holds: ['no_fees'] as InvoiceHold[] }];
  const outlook = [];
  for (const schedule of schedules) {
    const { holds, bill } = await assessDues(db, person, schedule.id, on);
    outlook.push({
      year: schedule.renewalYear,
      tierName: bill?.dues?.tierName ?? null,
      holds,
    });
  }
  return outlook;
}
export type DuesOutlook = Awaited<ReturnType<typeof getDuesOutlook>>[number];
