import { asc, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { exportRows } from '@/platform/audit/export';
import type { Database, Executor } from '@/platform/database/client';
import {
  adjustment,
  allocation,
  bankEntry,
  bankStatement,
  invoice,
  invoiceBalance,
  member,
  payment,
  paymentAttempt,
  paymentBalance,
  paymentMatch,
  paymentSettlement,
  receipt,
  settlement,
  settlementLine,
} from '@/platform/database/schema';
import { writeCsv, type CsvCell } from '@/platform/files/csv';
import { recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { BankState, DifferenceKind } from './differences';
import { differenceCount, explained } from './differences';
import { FinanceError } from './errors';
import { exceptionCount } from './exceptions';
import { invoicesToPay } from './invoices';
import { transfersIn, transfersToAllocate } from './transfers';
import { authorise, parse, reason, today } from './shared';
import { beneficiaryName, payerName, purposeOf } from './receipts';

export type Period = { from: string; to: string };
/** A technical limit, so that one report stays small enough to read and to send. */
const longest = 366;

/** The days asked for, or this month. Null when they make no sense. */
export function readPeriod(from: string, to: string): Period | null {
  if (!from && !to) {
    const now = today();
    return { from: `${now.slice(0, 8)}01`, to: now };
  }
  const day = z.iso.date();
  if (!day.safeParse(from).success || !day.safeParse(to).success || from > to) return null;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  return days <= longest ? { from, to } : null;
}

const paidDay = sql`(${payment.paidAt} at time zone 'Africa/Lagos')::date`;
const unique = <T>(rows: readonly T[]) => [...new Set(rows)];

/**
 * Every payment of a period, by the day it was paid, with what became of it up to now. The screen, its totals and the
 * export all come from here, so they cannot disagree. A payment has one share for each invoice it was put on.
 */
async function paymentsBetween(db: Executor, { from, to }: Period) {
  const rows = await db
    .select({
      id: payment.id,
      reference: payment.reference,
      channel: payment.channel,
      provider: payment.provider,
      outside: sql<
        string | null
      >`case when ${payment.channel} = 'gateway' then ${payment.externalReference} end`,
      paidOn: sql<string>`${paidDay}::text`,
      recordedAt: payment.createdAt,
      currency: payment.currency,
      amountMinor: payment.amountMinor,
      allocatedMinor: paymentBalance.allocatedMinor,
      returnedMinor: paymentBalance.returnedMinor,
      creditMinor: paymentBalance.creditMinor,
      state: sql<BankState>`${paymentSettlement.state}`,
      bankReference: bankEntry.bankReference,
      bankDay: bankEntry.bookedOn,
      payout: settlement.providerReference,
      payoutDay: settlement.settledOn,
      feeMinor: settlementLine.deductionMinor,
      startedPayer: paymentAttempt.payerName,
      startedFor: paymentAttempt.beneficiaryName,
      startedInvoice: sql<
        string | null
      >`(select i.reference from invoice i where i.id = ${paymentAttempt.invoiceId})`,
      matchedPayer: paymentMatch.payerName,
      acceptedBy: sql<
        string | null
      >`(select u.name from "user" u where u.id = ${payment.recordedBy})`,
      approvals: sql<
        string[]
      >`array(select u.name || ' (' || replace(d.acting_role, '_', ' ') || '), '
          || to_char(d.decided_at at time zone 'Africa/Lagos', 'YYYY-MM-DD')
        from approval_decision d join "user" u on u.id = d.decided_by
        where d.request_id = ${paymentMatch.approvalRequestId} and d.decision = 'approved' order by d.decided_at)`,
      agreedBy: sql<
        string | null
      >`(select u.name || ', ' || to_char(${settlement.reconciledAt} at time zone 'Africa/Lagos', 'YYYY-MM-DD')
        from "user" u where u.id = ${settlement.reconciledBy})`,
    })
    .from(payment)
    .innerJoin(paymentBalance, sql`${paymentBalance.paymentId} = ${payment.id}`)
    .innerJoin(paymentSettlement, sql`${paymentSettlement.paymentId} = ${payment.id}`)
    .leftJoin(bankEntry, sql`${bankEntry.id} = ${paymentSettlement.bankEntryId}`)
    .leftJoin(settlementLine, sql`${settlementLine.id} = ${paymentSettlement.lineId}`)
    .leftJoin(settlement, sql`${settlement.id} = ${paymentSettlement.settlementId}`)
    .leftJoin(paymentAttempt, sql`${paymentAttempt.id} = ${payment.attemptId}`)
    .leftJoin(paymentMatch, sql`${paymentMatch.id} = ${payment.matchId}`)
    .where(sql`${paidDay} between ${from} and ${to}`)
    .orderBy(asc(payment.paidAt), asc(payment.reference));
  const ids = rows.map((row) => row.id);
  const shares = ids.length ? await sharesOf(db, ids) : [];
  const corrections = ids.length
    ? await db
        .select({
          paymentId: adjustment.paymentId,
          reference: adjustment.reference,
          kind: adjustment.kind,
          amountMinor: adjustment.amountMinor,
          approvedBy: sql<string | null>`(select string_agg(u.name, ', ' order by d.decided_at)
            from approval_decision d join "user" u on u.id = d.decided_by
            where d.request_id = ${adjustment.approvalRequestId} and d.decision = 'approved')`,
        })
        .from(adjustment)
        .where(sql`${adjustment.postedAt} is not null and ${inArray(adjustment.paymentId, ids)}`)
        .orderBy(asc(adjustment.postedAt))
    : [];
  return rows.map((row) => ({
    ...row,
    shares: shares.filter((share) => share.paymentId === row.id),
    corrections: corrections.filter((one) => one.paymentId === row.id),
  }));
}
export type PaymentRow = Awaited<ReturnType<typeof paymentsBetween>>[number];

/** What each payment did for each invoice, with the receipt and what the invoice owes now. */
const sharesOf = (db: Executor, paymentIds: string[]) =>
  db
    .select({
      paymentId: allocation.paymentId,
      invoice: invoice.reference,
      beneficiary: beneficiaryName,
      chapterId: invoice.beneficiaryChapterId,
      payer: payerName,
      purpose: purposeOf,
      status: invoice.status,
      invoiceMinor: invoice.totalMinor,
      balanceMinor: invoiceBalance.balanceMinor,
      billing: invoiceBalance.billingStatus,
      appliedMinor: sql<string>`sum(${allocation.amountMinor})`,
      receipt: sql<string | null>`min(${receipt.reference})`,
      receiptMinor: sql<
        string | null
      >`sum(${allocation.amountMinor}) filter (where ${receipt.id} is not null)`,
      receiptBalance: sql<string | null>`min(${receipt.balanceMinor})`,
    })
    .from(allocation)
    .innerJoin(payment, sql`${payment.id} = ${allocation.paymentId}`)
    .innerJoin(invoice, sql`${invoice.id} = ${allocation.invoiceId}`)
    .innerJoin(member, sql`${member.id} = ${invoice.memberId}`)
    .leftJoin(invoiceBalance, sql`${invoiceBalance.invoiceId} = ${invoice.id}`)
    .leftJoin(receipt, sql`${receipt.allocationId} = ${allocation.id}`)
    .leftJoin(paymentAttempt, sql`${paymentAttempt.id} = ${payment.attemptId}`)
    .leftJoin(paymentMatch, sql`${paymentMatch.id} = ${payment.matchId}`)
    .where(inArray(allocation.paymentId, paymentIds))
    .groupBy(
      allocation.paymentId,
      invoice.id,
      member.id,
      payment.id,
      paymentAttempt.id,
      paymentMatch.id,
      invoiceBalance.balanceMinor,
      invoiceBalance.billingStatus,
    )
    .orderBy(asc(invoice.reference));

/** What one payment paid for: the whole balance of an invoice, a part of it, or nothing. */
export const shareStatus = (share: PaymentRow['shares'][number]) =>
  share.status === 'void'
    ? 'Invoice cancelled'
    : BigInt(share.appliedMinor) === 0n
      ? 'Taken off again'
      : share.balanceMinor === null || share.balanceMinor <= 0n
        ? 'Full, nothing left to pay'
        : 'Part payment';

const sum = (rows: readonly bigint[]) => rows.reduce((total, one) => total + one, 0n);
/** For each currency: received = applied + returned + credit. */
export const totalsOf = (rows: readonly PaymentRow[]) =>
  unique(rows.map((row) => row.currency)).map((currency) => {
    const own = rows.filter((row) => row.currency === currency);
    return {
      currency,
      count: own.length,
      receivedMinor: sum(own.map((row) => row.amountMinor)),
      appliedMinor: sum(own.map((row) => row.allocatedMinor)),
      returnedMinor: sum(own.map((row) => row.returnedMinor)),
      creditMinor: sum(own.map((row) => row.creditMinor)),
      inBankMinor: sum(own.filter((row) => row.state === 'in_bank').map((row) => row.amountMinor)),
      feesMinor: sum(own.map((row) => row.feeMinor ?? 0n)),
    };
  });

export const bankStateNames: Record<BankState, string> = {
  in_bank: 'Reached the bank',
  paid_out: 'In a payout, not agreed with the bank yet',
  differs: 'The payout gives another amount',
  not_paid_out: 'Not in a payout yet',
};
export const reportFilters = [
  'Reached the bank',
  'Not in the bank yet',
  'Credit not applied',
  'Corrected',
] as const;
const kept: Record<string, (row: PaymentRow) => boolean> = {
  'Reached the bank': (row) => row.state === 'in_bank',
  'Not in the bank yet': (row) => row.state !== 'in_bank',
  'Credit not applied': (row) => row.creditMinor > 0n,
  Corrected: (row) => row.corrections.length > 0,
};
export const reportPageSize = 25;

/** Payments of a period with totals over everything that was found, not only over the page. */
export async function listPayments(
  db: Database,
  actor: Actor,
  period: Period,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'ledger:view');
  const text = q.toLowerCase();
  const found = (await paymentsBetween(db, period)).filter(
    (row) =>
      (kept[status]?.(row) ?? true) &&
      (!text ||
        [
          row.reference,
          row.outside,
          row.bankReference,
          row.payout,
          row.startedPayer,
          row.startedFor,
          row.matchedPayer,
          ...row.shares.flatMap((one) => [one.invoice, one.beneficiary, one.payer, one.receipt]),
        ].some((value) => value?.toLowerCase().includes(text))),
  );
  return {
    rows: found.slice((page - 1) * reportPageSize, page * reportPageSize),
    total: found.length,
    totals: totalsOf(found),
  };
}

const channelNames = { gateway: 'Online', bank_transfer: 'Bank transfer' } as const;
const paymentHeadings = [
  'Payment reference',
  'Row of this payment',
  'Paid on',
  'Recorded on',
  'Way',
  'Payer',
  'Beneficiary',
  'Chapter ID',
  'Invoice',
  'Purpose',
  'Status',
  'Currency',
  'Received (once for each payment)',
  'Applied to this invoice',
  'Returned (once for each payment)',
  'Credit not applied (once for each payment)',
  'Invoice total',
  'Invoice balance now',
  'Receipt',
  'Amount on the receipt',
  'Balance on the receipt',
  'Provider',
  'Provider reference',
  'Bank reference',
  'Settlement',
  'Payout',
  'Payout day',
  'Provider fee (once for each payment)',
  'Bank day',
  'Approvals',
  'Corrections',
];
const minor = (value: string | null): CsvCell => (value === null ? '' : BigInt(value));

/** One row for each invoice a payment was put on. Sums that belong to the whole payment stand only in its first row. */
export function paymentTable(rows: readonly PaymentRow[]): CsvCell[][] {
  return rows.flatMap((row) => {
    const approvals = [
      ...row.approvals,
      ...(row.channel === 'gateway' ? ['Confirmed by the provider'] : []),
      ...(row.channel === 'gateway' && row.acceptedBy ? [`Accepted by ${row.acceptedBy}`] : []),
      ...(row.agreedBy ? [`Payout agreed by ${row.agreedBy}`] : []),
    ].join('; ');
    const corrections = row.corrections
      .map((one) => `${one.reference} (${one.kind}), approved by ${one.approvedBy ?? 'nobody'}`)
      .join('; ');
    const shares = row.shares.length ? row.shares : [null];
    return shares.map((share, index): CsvCell[] => {
      const once = (value: bigint | null): CsvCell => (index === 0 && value !== null ? value : '');
      return [
        row.reference,
        `${index + 1} of ${shares.length}`,
        row.paidOn,
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(row.recordedAt),
        channelNames[row.channel],
        share?.payer ?? row.startedPayer ?? row.matchedPayer ?? '',
        share?.beneficiary ?? row.startedFor ?? '',
        share?.chapterId ?? '',
        share?.invoice ?? row.startedInvoice ?? '',
        share?.purpose ?? '',
        share ? shareStatus(share) : 'Not on an invoice',
        row.currency,
        once(row.amountMinor),
        share ? BigInt(share.appliedMinor) : '',
        once(row.returnedMinor),
        once(row.creditMinor),
        share?.invoiceMinor ?? '',
        share?.balanceMinor ?? '',
        share?.receipt ?? '',
        minor(share?.receiptMinor ?? null),
        minor(share?.receiptBalance ?? null),
        row.provider,
        row.outside ?? '',
        row.bankReference ?? '',
        bankStateNames[row.state],
        row.payout ?? '',
        row.payoutDay ?? '',
        once(row.feeMinor),
        row.bankDay ?? '',
        approvals,
        corrections,
      ];
    });
  });
}

export type BankRow = {
  bookedOn: string;
  account: string;
  description: string;
  bankReference: string | null;
  what:
    'Member transfer' | 'Provider payout' | 'Payout without a report' | 'Not matched' | 'Money out';
  currency: string;
  /** What this row is of the bank line. The rows of a line add up to the line. */
  netMinor: bigint;
  /** The whole bank line, only in its first row. */
  lineMinor: bigint | null;
  grossMinor: bigint | null;
  feeMinor: bigint | null;
  beneficiary: string;
  payer: string;
  invoice: string;
  purpose: string;
  status: string;
  payment: string;
  receipt: string;
  payout: string;
  difference: string;
};
export const differenceNames: Record<DifferenceKind, string> = {
  payment_unknown: 'The portal has no such payment',
  payment_amount: 'Another amount or currency than recorded',
  payment_day: 'Another day than recorded',
  return_unknown: 'Money taken back that is not recorded',
  return_amount: 'Another refund or dispute amount than recorded',
  other_line: 'Something other than a payment',
  payment_missing: 'Not in any payout',
  payout_missing: 'Payout not in the bank',
  bank_unknown: 'Payout in the bank without a report',
};

/**
 * Each bank line of a period beside the people, purposes and amounts it holds (D25). The bank itself does not carry
 * those details: they come from the portal's own records. A payout is opened up into its payments and fees.
 */
export async function bankLinesBetween(db: Executor, { from, to }: Period): Promise<BankRow[]> {
  const lines = await db
    .select({
      id: bankEntry.id,
      bookedOn: bankEntry.bookedOn,
      account: bankStatement.accountLabel,
      description: bankEntry.narration,
      bankReference: bankEntry.bankReference,
      currency: bankEntry.currency,
      amountMinor: bankEntry.amountMinor,
      paymentId: sql<
        string | null
      >`(select p.id from payment p where p.bank_entry_id = ${bankEntry.id})`,
      creditMinor: sql<
        string | null
      >`(select p.amount_minor - coalesce((select sum(l.amount_minor) from allocation l
        where l.payment_id = p.id and l.amount_minor > 0 and exists (select 1 from receipt r where r.allocation_id = l.id)), 0)
        from payment p where p.bank_entry_id = ${bankEntry.id})`,
      payoutId: settlement.id,
      payout: settlement.providerReference,
      marked: sql<boolean>`exists (select 1 from bank_entry_mark k where k.bank_entry_id = ${bankEntry.id} and k.ended_at is null)`,
    })
    .from(bankEntry)
    .innerJoin(bankStatement, sql`${bankStatement.id} = ${bankEntry.statementId}`)
    .leftJoin(settlement, sql`${settlement.bankEntryId} = ${bankEntry.id}`)
    .where(sql`${bankEntry.bookedOn} between ${from} and ${to}`)
    .orderBy(asc(bankEntry.bookedOn), asc(bankStatement.accountLabel), asc(bankEntry.lineNumber));
  const payoutIds = lines.flatMap((line) => line.payoutId ?? []);
  const parts = payoutIds.length
    ? (
        await db.execute<{
          settlement_id: string;
          payment_id: string | null;
          reference: string;
          kind: string;
          gross: string;
          fee: string;
          net: string;
          finding: DifferenceKind | null;
          explained: boolean;
        }>(sql`select l.settlement_id, c.payment_id, l.provider_reference as reference, l.kind, l.gross_minor as gross,
            l.deduction_minor as fee, l.net_minor as net, c.finding, ${explained('c.finding', 'l.id')} as explained
          from settlement_line l join payout_line_check c on c.line_id = l.id
          where ${inArray(sql`l.settlement_id`, payoutIds)} order by l.line_number, l.provider_reference`)
      ).rows
    : [];
  const paid = unique([
    ...lines.flatMap((line) => line.paymentId ?? []),
    ...parts.flatMap((part) => part.payment_id ?? []),
  ]);
  const shares = paid.length ? await sharesOf(db, paid) : [];
  const references = paid.length
    ? await db
        .select({ id: payment.id, reference: payment.reference })
        .from(payment)
        .where(inArray(payment.id, paid))
    : [];
  const nameOf = (id: string | null) => references.find((one) => one.id === id)?.reference ?? '';
  const factsOf = (all: typeof shares) => {
    const join = (values: (string | null)[]) =>
      unique(values.filter((value): value is string => Boolean(value))).join('; ');
    return {
      beneficiary: join(all.map((one) => one.beneficiary)),
      payer: join(all.map((one) => one.payer)),
      invoice: join(all.map((one) => one.invoice)),
      purpose: join(all.map((one) => one.purpose)),
      status: join(all.map(shareStatus)),
      receipt: join(all.map((one) => one.receipt)),
    };
  };
  const nobody = { ...factsOf([]), payment: '', payout: '', difference: '' };
  const kinds: Record<string, string> = {
    refund: 'Refund, taken from the payout',
    dispute: 'Dispute, taken from the payout',
    other: 'Something else in the payout',
  };
  return lines.flatMap((line): BankRow[] => {
    const same = {
      bookedOn: line.bookedOn,
      account: line.account,
      description: line.description,
      bankReference: line.bankReference,
      currency: line.currency,
    };
    let rows: Omit<BankRow, 'lineMinor'>[];
    if (line.paymentId) {
      const own = shares.filter((share) => share.paymentId === line.paymentId);
      const plain = { ...same, what: 'Member transfer', grossMinor: null, feeMinor: null } as const;
      rows = own
        .filter((share) => share.receiptMinor !== null)
        .map((share) => ({
          ...plain,
          ...nobody,
          ...factsOf([share]),
          payment: nameOf(line.paymentId),
          netMinor: BigInt(share.receiptMinor!),
        }));
      if (BigInt(line.creditMinor!) !== 0n || !rows.length)
        rows.push({
          ...plain,
          ...nobody,
          status: 'Credit, not on an invoice',
          payment: nameOf(line.paymentId),
          netMinor: BigInt(line.creditMinor!),
        });
    } else if (line.payoutId)
      rows = parts
        .filter((part) => part.settlement_id === line.payoutId)
        .map((part) => ({
          ...same,
          what: 'Provider payout',
          ...nobody,
          ...(part.payment_id
            ? factsOf(shares.filter((share) => share.paymentId === part.payment_id))
            : { ...factsOf([]), status: kinds[part.kind] ?? 'Not known in the portal' }),
          payment: nameOf(part.payment_id) || part.reference,
          payout: line.payout!,
          netMinor: BigInt(part.net),
          grossMinor: BigInt(part.gross),
          feeMinor: BigInt(part.fee),
          difference: part.finding
            ? `${differenceNames[part.finding]}${part.explained ? ' (explained)' : ' (NOT explained)'}`
            : '',
        }));
    else {
      const what =
        line.amountMinor < 0n
          ? 'Money out'
          : line.marked
            ? 'Payout without a report'
            : 'Not matched';
      rows = [
        { ...same, what, ...nobody, netMinor: line.amountMinor, grossMinor: null, feeMinor: null },
      ];
    }
    return rows.map((row, index) => ({ ...row, lineMinor: index === 0 ? line.amountMinor : null }));
  });
}

/** For each currency, what the bank received and where it belongs. Unmatched money is never hidden in a total. */
export const bankTotals = (rows: readonly BankRow[]) =>
  unique(rows.map((row) => row.currency)).map((currency) => {
    const own = rows.filter((row) => row.currency === currency);
    const of = (...what: BankRow['what'][]) =>
      sum(own.filter((row) => what.includes(row.what)).map((row) => row.netMinor));
    return {
      currency,
      receivedMinor: sum(
        own.flatMap((row) => (row.lineMinor && row.lineMinor > 0n ? row.lineMinor : [])),
      ),
      transfersMinor: of('Member transfer'),
      payoutsMinor: of('Provider payout'),
      grossMinor: sum(own.map((row) => row.grossMinor ?? 0n)),
      feesMinor: sum(own.map((row) => row.feeMinor ?? 0n)),
      unmatchedMinor: of('Not matched', 'Payout without a report'),
      outMinor: of('Money out'),
      unexplained: own.filter((row) => row.difference.endsWith('(NOT explained)')).length,
    };
  });
export async function getBankSummary(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'settlement:view');
  return bankTotals(await bankLinesBetween(db, period));
}

const bankHeadings = [
  'Bank day',
  'Account',
  'Bank description',
  'Bank reference',
  'What it is',
  'Beneficiary',
  'Payer',
  'Invoice',
  'Purpose',
  'Status',
  'Payment reference',
  'Receipt',
  'Payout',
  'Currency',
  'Gross',
  'Provider fee',
  'Amount in the bank',
  'Whole bank line (once for each line)',
  'Difference',
];
export const bankTable = (rows: readonly BankRow[]): CsvCell[][] =>
  rows.map((row) => [
    row.bookedOn,
    row.account,
    row.description,
    row.bankReference ?? '',
    row.what,
    row.beneficiary,
    row.payer,
    row.invoice,
    row.purpose,
    row.status,
    row.payment,
    row.receipt,
    row.payout,
    row.currency,
    row.grossMinor ?? '',
    row.feeMinor ?? '',
    row.netMinor,
    row.lineMinor ?? '',
    row.difference,
  ]);

export const reportNames = ['payments', 'reconciliation'] as const;

/** Writes one report as a file. Only with a reason and a recent confirmation, and each one is recorded. */
export async function exportReport(db: Database, actor: Actor, raw: unknown) {
  authorise(actor, 'finance_report:export');
  const data = parse(
    z.object({
      report: z.enum(reportNames),
      from: z.iso.date(),
      to: z.iso.date(),
      reason,
      status: z.preprocess((value) => value || undefined, z.enum(reportFilters).optional()),
    }),
    raw,
  );
  const period = readPeriod(data.from, data.to);
  if (!period) throw new FinanceError('long_period');
  // The bank report has no payment status. Leaving it out quietly would make the file look narrower than it is.
  if (data.status && data.report !== 'payments') throw new FinanceError('invalid_input');
  if (!recentlyConfirmed(actor)) throw new FinanceError('confirmation_needed');
  return db.transaction(
    async (tx) => {
      const rows = await exportRows(
        tx,
        actor,
        {
          name: `finance_${data.report}`,
          permission: 'finance_report:export',
          reason: data.reason,
          filter: { ...period, ...(data.status && { status: data.status }) },
        },
        async () =>
          data.report === 'payments'
            ? paymentTable(
                (await paymentsBetween(tx, period)).filter(kept[data.status ?? ''] ?? (() => true)),
              )
            : bankTable(await bankLinesBetween(tx, period)),
      );
      return {
        name: `${data.report}-${period.from}-to-${period.to}.csv`,
        body: writeCsv([data.report === 'payments' ? paymentHeadings : bankHeadings, ...rows]),
      };
    },
    // Every query of one report sees the same moment.
    { isolationLevel: 'repeatable read' },
  );
}

/** Money totals for the Board. No name, reference or reason, and nothing that leads to a record. */
export async function getFinanceTotals(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'board_overview:view');
  const [toPay, dues, received, transfers, money, differences] = await Promise.all([
    invoicesToPay(db),
    invoicesToPay(db, 'dues'),
    paymentsBetween(db, period).then(totalsOf),
    transfersToAllocate(db),
    exceptionCount(db),
    differenceCount(db),
  ]);
  return { toPay, dues, received, transfers, money, differences };
}

/** Totals for the measures of proposal section 11. A share is `part` of `whole`. */
export async function getFinanceMeasures(db: Database, actor: Actor, period: Period) {
  authorise(actor, 'measure:view');
  const payments = await paymentsBetween(db, period);
  const unknown = await transfersToAllocate(
    db,
    sql`${bankEntry.bookedOn} between ${period.from} and ${period.to}`,
  );
  const { rows } = await db.execute<{
    n: number;
    days: number | null;
  }>(sql`select count(*)::int as n,
    percentile_cont(0.5) within group (order by (p.created_at at time zone 'Africa/Lagos')::date - b.booked_on) as days
    from payment p join bank_entry b on b.id = p.bank_entry_id
    where (p.created_at at time zone 'Africa/Lagos')::date between ${period.from} and ${period.to}`);
  return {
    identified: {
      part: payments.filter((row) => row.allocatedMinor > 0n).length,
      whole: payments.length + unknown,
    },
    unmatched: { part: await transfersToAllocate(db), whole: await transfersIn(db) },
    resolution: rows[0]!,
  };
}
