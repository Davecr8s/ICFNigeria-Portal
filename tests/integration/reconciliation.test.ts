import { createHash, randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addEvidence,
  agreePayout,
  checkPayment,
  countOpenDifferences,
  decideCorrection,
  decideExplanation,
  decideMatch,
  decidePlan,
  discardPayoutFile,
  explainDifference,
  exportReport,
  getAccount,
  getBankSummary,
  getCorrection,
  getDifference,
  getPayout,
  getReceipt,
  getTransfer,
  importPayout,
  importStatement,
  listDifferences,
  listOwnInvoices,
  listOwnReceipts,
  listPayments,
  listPayoutFiles,
  listPayouts,
  listPlans,
  listProviders,
  listWaitingExplanations,
  markPayout,
  previewStatement,
  proposeMatch,
  readPeriod,
  recordRefund,
  requestCorrection,
  requestPlan,
  saveLayout,
  startPayment,
  withdrawExplanation,
  type DifferenceKind,
} from '@/modules/finance';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  bankEntry,
  bankStatement,
  payment,
  paymentAttempt,
  paymentSettlement,
  receipt,
  settlement,
  settlementLine,
  storedFile,
} from '@/platform/database/schema';
import { readCsv } from '@/platform/files/csv';
import { decideFile } from '@/platform/files/access';
import { stopSender } from '@/platform/jobs/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { newFile } from './applicants';
import { approvedWorkshop, memberPerson, pretend, workshopInvoice } from './payments';
import { createPerson } from './people';

// Every payout, bank line, price, person and company is invented. No real payout report or bank statement was seen yet
// (D09), and who agrees to a difference is a draft (D30).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const fee = 150_050n;
const charge = 2_251n;
const reason = 'A good reason';
const newSha = () => createHash('sha256').update(randomUUID()).digest('hex');
const letters = () => randomUUID().replace(/[\d-]/g, (one) => 'ghijklmnop'[Number(one)] ?? '');
const code = () => randomUUID().slice(0, 13).toUpperCase();
const typed = (minor: bigint) => {
  const size = minor < 0n ? -minor : minor;
  return `${minor < 0n ? '-' : ''}${size / 100n}.${String(size % 100n).padStart(2, '0')}`;
};
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );

let finance: Actor;
let support: Actor;
let president: Actor;
let rule: string;
/** Each test works in a month of its own, long ago, so that no other payment is in its reports. */
let month = 0;
let on: (day: number) => string;
beforeAll(async () => {
  await owner.connect();
  finance = await as('finance_director');
  support = await as('finance_support');
  president = await as('president');
  rule = await approvedWorkshop(finance, president);
});
beforeEach(() => {
  settings.current = {
    INVOICES_MODE: 'open',
    PAYMENTS_MODE: 'mock',
    CORRECTIONS_MODE: 'open',
    TRANSFERS_MODE: 'open',
    RECONCILIATION_MODE: 'open',
  };
  month += 1;
  const start = `${2010 + Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`;
  on = (day) => `${start}-${String(day).padStart(2, '0')}`;
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
});

// Helpers ---------------------------------------------------------------------------------------

const kept = new Map<string, Uint8Array>();
const storage = {
  put: async () => {},
  get: async (key: string) => kept.get(key) ?? null,
  delete: async () => {},
};
async function fileWith(
  text: string,
  kind: 'bank_statement' | 'payout_report',
  by = finance,
  state: 'clean' | 'pending' = 'clean',
) {
  const bytes = new TextEncoder().encode(text);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const id = randomUUID();
  const storageKey = `files/test/${id}`;
  kept.set(storageKey, bytes);
  await db.insert(storedFile).values({
    id,
    kind,
    storageKey,
    originalName: 'report.csv',
    contentType: 'text/csv',
    byteSize: bytes.length,
    sha256,
    uploadedBy: by.userId,
    scanStatus: state,
    ...(state === 'clean' && {
      checkedAt: new Date(),
      releasedType: 'text/csv',
      releasedSize: bytes.length,
      releasedSha256: sha256,
    }),
  });
  return id;
}
type Person = Awaited<ReturnType<typeof memberPerson>>;
async function owes(more = {}) {
  const who = await memberPerson();
  return { who, bill: await workshopInvoice(finance, rule, who.id, more) };
}
/** An online payment that the provider confirmed for that day, at ten in the morning in Lagos. */
async function online(who: Person, billId: string, day: string, amountMinor = fee, more = {}) {
  const gateway = pretend({
    verify: async (reference: string) => ({
      reference,
      status: 'succeeded' as const,
      amount: { amountMinor, currency: 'NGN' },
      paidAt: new Date(`${day}T10:00:00+01:00`),
    }),
  });
  const reference = await startPayment(db, gateway, who.actor, { invoice: billId, ...more });
  const [attempt] = await db
    .select()
    .from(paymentAttempt)
    .where(eq(paymentAttempt.providerReference, reference));
  await checkPayment(db, gateway, attempt!.id);
  return reference;
}
async function paid(day: string) {
  const { who, bill } = await owes();
  return { who, bill, reference: await online(who, bill.id, day) };
}
const paymentBy = async (reference: string) =>
  (await db.select().from(payment).where(eq(payment.reference, reference)))[0]!;
const receiptOf = async (person: Person) => (await listOwnReceipts(db, person.actor))[0]!.reference;

type Line = {
  reference: string;
  on: string;
  kind?: string;
  currency?: string;
  gross?: bigint;
  fee?: bigint;
  net?: bigint;
};
const heads = 'Reference,Paid on,Kind,Currency,Gross,Fees,Net';
const reportOf = (lines: Line[]) =>
  [
    heads,
    ...lines.map((line) => {
      const gross = line.gross ?? fee;
      const taken = line.fee ?? charge;
      return [
        line.reference,
        line.on,
        line.kind ?? 'Payment',
        line.currency ?? 'NGN',
        typed(gross),
        typed(taken),
        typed(line.net ?? gross - taken),
      ].join(',');
    }),
  ].join('\n');
const sumsOf = (lines: Line[]) => {
  const gross = lines.reduce((sum, line) => sum + (line.gross ?? fee), 0n);
  const fees = lines.reduce((sum, line) => sum + (line.fee ?? charge), 0n);
  return { gross, fees, net: gross - fees };
};
async function payout(lines: Line[], settledOn: string, more: Record<string, unknown> = {}) {
  const { gross, fees, net } = sumsOf(lines);
  const reference = `PO-${code()}`;
  const result = await importPayout(
    db,
    finance,
    {
      file: await fileWith(reportOf(lines), 'payout_report'),
      provider: 'mock',
      reference,
      settledOn,
      gross: typed(gross),
      fees: typed(fees),
      net: typed(net),
      ...more,
    },
    storage,
  );
  return { ...result, reference, net, fees, gross };
}
/** Bank lines on a statement of an account of their own. */
async function bank(
  lines: { on: string; amount: bigint; words?: string; reference?: string }[],
  more: Record<string, unknown> = {},
) {
  const days = lines.map((line) => line.on).sort();
  const rows = lines.map((line) => ({ ...line, reference: line.reference ?? code() }));
  const text = [
    'Date,Description,Reference,Money in,Money out',
    ...rows.map((line) =>
      [
        line.on,
        line.words ?? 'Invented line',
        line.reference,
        line.amount > 0n ? typed(line.amount) : '',
        line.amount < 0n ? typed(-line.amount) : '',
      ].join(','),
    ),
  ].join('\n');
  await importStatement(
    db,
    finance,
    {
      file: await fileWith(text, 'bank_statement'),
      account: `Invented ${letters()}`,
      startsOn: days[0],
      endsOn: days.at(-1),
      opening: '0',
      closing: typed(lines.reduce((sum, line) => sum + line.amount, 0n)),
      ...more,
    },
    storage,
  );
  const ids = [];
  for (const row of rows)
    ids.push(
      (await db.select().from(bankEntry).where(eq(bankEntry.bankReference, row.reference)))[0]!.id,
    );
  return ids;
}
const agree = (id: string, entry: string, more = {}, by = finance) =>
  agreePayout(db, by, { payout: id, entry, ...more });
const stateOf = async (reference: string) =>
  (
    await db
      .select({ state: paymentSettlement.state })
      .from(paymentSettlement)
      .innerJoin(payment, eq(payment.id, paymentSettlement.paymentId))
      .where(eq(payment.reference, reference))
  )[0]!.state;
const find = async (q: string) =>
  (await listDifferences(db, finance, { q, status: '', page: 1 })).rows;
const explain = (id: string, by = finance, more = {}) =>
  explainDifference(db, by, { id, reason, evidence: 'Seen on an invented page', ...more });
const waitingFor = async (id: string) =>
  (await getDifference(db, finance, id))!.explanations.find((one) => one.state === 'waiting')!;
const answer = async (id: string, by = president, decision = 'approved') =>
  decideExplanation(db, by, { explanation: (await waitingFor(id)).id, decision, reason });
const settle = async (id: string) => {
  await explain(id);
  await answer(id);
};
/** A file as a program reads it: one object for each row, under the headings. */
async function exported(report: 'payments' | 'reconciliation', from = on(1), to = on(28)) {
  const { body } = await exportReport(db, finance, { report, from, to, reason });
  const file = readCsv(body);
  if (!file.ok) return [];
  return file.rows.map(({ cells }) =>
    Object.fromEntries(file.headings.map((heading, at) => [heading, cells[at] ?? ''])),
  );
}
const minor = (text: string) => BigInt(text.replace('.', ''));
const add = (rows: Record<string, string>[], heading: string) =>
  rows.reduce((sum, row) => (row[heading] ? sum + minor(row[heading]) : sum), 0n);

// Receipts --------------------------------------------------------------------------------------

describe('receipts (FIN-10)', () => {
  it('exist only for confirmed money on an invoice, and say what was paid', async () => {
    const { who, bill } = await owes({ payerKind: 'organisation', payerName: 'Example Payer Ltd' });
    expect(await listOwnReceipts(db, who.actor)).toEqual([]);
    const reference = await online(who, bill.id, on(3));
    const number = await receiptOf(who);
    expect(await getReceipt(db, who.actor, number)).toMatchObject({
      reference: number,
      beneficiary: who.name,
      amountMinor: fee,
      balanceMinor: 0n,
      invoice: bill.reference,
      payment: reference,
      purpose: 'Invented workshop',
      channel: 'gateway',
      isOwn: true,
      corrections: [],
      remainsMinor: fee,
    });
    const paidAt = (await getReceipt(db, who.actor, number))!.paidAt;
    expect(paidAt.toISOString().slice(0, 10)).toBe(on(3));
    // A held payment has no receipt.
    const other = await owes();
    await online(other.who, other.bill.id, on(3), fee + 1n);
    expect(await listOwnReceipts(db, other.who.actor)).toEqual([]);
  });

  it('open for the beneficiary and the Finance Director only, and each opening is recorded', async () => {
    const { who } = await paid(on(3));
    const number = await receiptOf(who);
    const stranger = await memberPerson();
    expect(await getReceipt(db, stranger.actor, number)).toBeNull();
    expect(await listOwnReceipts(db, stranger.actor)).toEqual([]);
    for (const role of roles) {
      const actor = await as(role);
      const opened = await getReceipt(db, actor, number);
      expect(opened !== null, role).toBe(role === 'finance_director');
    }
    expect(await getReceipt(db, actorWith([], { userId: 'nobody' }), number)).toBeNull();
    expect(
      await getReceipt(db, { ...finance, mfaVerified: false }, number),
      'without a second step',
    ).toBeNull();
    await getReceipt(db, who.actor, number);
    const [{ id } = { id: '' }] = await db
      .select({ id: receipt.id })
      .from(receipt)
      .where(eq(receipt.reference, number));
    const seen = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'receipt.opened')));
    expect(seen.map((row) => (row.metadata as { as: string }).as).sort()).toEqual([
      'beneficiary',
      'staff',
    ]);
  });

  it('stay open to someone whose membership ended', async () => {
    const { who } = await paid(on(3));
    const number = await receiptOf(who);
    // Closing a membership needs two people in the portal. Here only the result matters.
    await owner.query('begin');
    await owner.query('alter table member disable trigger user');
    await owner.query("update member set chapter_status = 'closed' where id = $1", [who.id]);
    await owner.query('alter table member enable trigger user');
    await owner.query('commit');
    expect(await listOwnInvoices(db, who.actor)).toBeNull();
    expect(await listOwnReceipts(db, who.actor)).toHaveLength(1);
    expect(await getReceipt(db, who.actor, number)).not.toBeNull();
  });

  it('never change when money goes back: the correction is shown beside them', async () => {
    const { who, reference } = await paid(on(3));
    const number = await receiptOf(who);
    const correction = await requestCorrection(db, finance, {
      payment: (await paymentBy(reference)).id,
      kind: 'refund',
      amount: '500.50',
      reason,
      evidence: reason,
    });
    const { id } = (await getCorrection(db, finance, correction))!;
    await decideCorrection(db, president, { correction: id, decision: 'approved', reason });
    await recordRefund(db, finance, {
      correction: id,
      reference: `RF-${code()}`,
      happenedOn: new Date().toISOString().slice(0, 10),
      evidence: reason,
    });
    expect(await getReceipt(db, who.actor, number)).toMatchObject({
      amountMinor: fee,
      balanceMinor: 0n,
      remainsMinor: 100_000n,
      corrections: [{ reference: correction, kind: 'refund' }],
    });
    // The part that stayed has no second receipt.
    expect(await listOwnReceipts(db, who.actor)).toHaveLength(1);
  });

  it('are refused by the database with a balance that is not the balance of the invoice', async () => {
    const { bill, reference } = await paid(on(3));
    const id = (await paymentBy(reference)).id;
    expect(
      await refusal(
        db.execute(sql`with share as (select id from allocation where payment_id = ${id})
          insert into receipt (reference, allocation_id, balance_minor, currency)
            select ${code()}, id, 5, 'NGN' from share`),
      ),
    ).toMatch(/balance of its invoice/);
    expect(
      await refusal(
        db.execute(sql`update receipt set balance_minor = 1 where allocation_id in
          (select id from allocation where invoice_id = ${bill.id})`),
      ),
    ).toMatch(/cannot be changed/);
  });
});

// Payouts ---------------------------------------------------------------------------------------

describe('adding a payout report (FIN-11)', () => {
  it('agrees with the bank to the kobo, with the fees named and nothing left over', async () => {
    const people = [await paid(on(3)), await paid(on(4)), await paid(on(4))];
    const lines = people.map(({ reference }, at) => ({
      reference,
      on: on(at ? 4 : 3),
      fee: charge + BigInt(at),
    }));
    for (const { reference } of people) expect(await stateOf(reference)).toBe('not_paid_out');
    const added = await payout(lines, on(5));
    expect(added).toMatchObject({ lines: 3, differences: 0 });
    // Confirmed by the provider, reported as paid out, and still not money in the bank.
    for (const { reference } of people) expect(await stateOf(reference)).toBe('paid_out');
    const [entry] = await bank([{ on: on(6), amount: added.net, words: `PSP ${added.reference}` }]);
    const view = (await getPayout(db, finance, added.id))!;
    expect(view.suggestions).toMatchObject([{ id: entry, names: true }]);
    expect(await refusal(agree(added.id, entry!, {}, { ...finance, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    await agree(added.id, entry!);
    for (const { reference } of people) expect(await stateOf(reference)).toBe('in_bank');
    expect(await find(added.reference)).toEqual([]);

    const period = { from: on(1), to: on(28) };
    const fees = 3n * charge + 3n;
    expect(await getBankSummary(db, finance, period)).toEqual([
      {
        currency: 'NGN',
        receivedMinor: added.net,
        transfersMinor: 0n,
        payoutsMinor: added.net,
        grossMinor: 3n * fee,
        feesMinor: fees,
        unmatchedMinor: 0n,
        outMinor: 0n,
        unexplained: 0,
      },
    ]);
    const rows = await exported('reconciliation');
    expect(rows).toHaveLength(3);
    expect(add(rows, 'Gross') - add(rows, 'Provider fee')).toBe(add(rows, 'Amount in the bank'));
    expect(add(rows, 'Whole bank line (once for each line)')).toBe(added.net);
    expect(rows.map((row) => row.Beneficiary).sort()).toEqual(
      people.map(({ who }) => who.name).sort(),
    );
    expect(rows.every((row) => row.Difference === '' && row.Purpose === 'Invented workshop')).toBe(
      true,
    );
  });

  it('adds nothing when a row, a total or a day is wrong', async () => {
    const { reference } = await paid(on(3));
    const good: Line = { reference, on: on(3) };
    const before = await db.$count(settlement);
    for (const [lines, expected] of [
      [[{ ...good, net: fee }], 'payout_row'], // A wrong fee
      [[good, { ...good }], 'payout_row'], // The same payment twice
      [[good, { reference: code(), on: on(3), currency: 'USD' }], 'payout_row'],
      [[{ ...good, gross: -fee }], 'payout_row'],
      [[good, { reference: code(), on: on(3), kind: 'Refund' }], 'payout_row'],
      [[{ ...good, kind: 'Gift' }], 'payout_row'],
      [[{ ...good, reference: '=1+1' }], 'payout_row'],
      [[{ ...good, on: '03/13/2020' }], 'payout_row'],
      [[{ ...good, on: on(9) }], 'payout_days'],
    ] as [Line[], string][])
      expect(await refusal(payout(lines, on(5))), JSON.stringify(expected)).toBe(expected);
    for (const [more, expected] of [
      [{ gross: typed(fee + 1n) }, 'payout_totals'],
      [{ fees: '0' }, 'payout_totals'],
      [{ net: '1' }, 'payout_totals'],
      [{ net: '' }, 'invalid_input'],
      [{ provider: 'unknown' }, 'invalid_input'],
      [{ settledOn: '2999-01-01' }, 'payout_days'],
      [{ file: randomUUID() }, 'invalid_file'],
      [{ file: await fileWith(reportOf([good]), 'payout_report', support) }, 'invalid_file'],
      [
        { file: await fileWith(reportOf([good]), 'payout_report', finance, 'pending') },
        'file_not_ready',
      ],
      [{ file: await fileWith('Reference,Amount\nx,1', 'payout_report') }, 'payout_headings'],
    ] as const)
      expect(await refusal(payout([good], on(5), more)), expected).toBe(expected);
    expect(await db.$count(settlement)).toBe(before);
    expect(await stateOf(reference)).toBe('not_paid_out');
  });

  it('counts the same file, payout and payment once, also when two people add it together', async () => {
    const { reference } = await paid(on(3));
    const lines = [{ reference, on: on(3) }];
    const file = await fileWith(reportOf(lines), 'payout_report');
    const copy = await fileWith(reportOf(lines), 'payout_report');
    const results = await Promise.all([
      refusal(payout(lines, on(5), { file })),
      refusal(payout(lines, on(5), { file: copy })),
    ]);
    expect(results.sort()).toEqual(['accepted', 'same_payout_file']);
    const more = [{ reference: code(), on: on(3) }];
    expect(await refusal(payout([...lines, ...more], on(5)))).toBe('payout_line_known');
    const first = await payout(more, on(5));
    expect(
      await refusal(
        payout([{ reference: code(), on: on(3) }], on(5), {
          reference: first.reference.toLowerCase(),
        }),
      ),
    ).toBe('payout_known');
  });

  it('is held to the same rules by the database', async () => {
    const { reference } = await paid(on(3));
    const other = await paid(on(3));
    const added = await payout([{ reference, on: on(3) }], on(5));
    const [line] = await db
      .select()
      .from(settlementLine)
      .where(eq(settlementLine.settlementId, added.id));
    expect(line!.paymentId).toBe((await paymentBy(reference)).id);
    const { id: _, ...copy } = line!;
    void _;
    expect(
      await refusal(
        db.insert(settlementLine).values({ ...copy, paymentId: null, providerReference: code() }),
      ),
    ).toMatch(/do not add up/);
    expect(await refusal(db.insert(settlementLine).values({ ...copy, paymentId: null }))).toMatch(
      /already counted/,
    );
    const second = await payout([{ reference: code(), on: on(3) }], on(5));
    expect(
      await refusal(
        db
          .update(settlementLine)
          .set({ paymentId: (await paymentBy(other.reference)).id })
          .where(eq(settlementLine.settlementId, second.id)),
      ),
    ).toMatch(/only to the payment it names/);
    expect(
      await refusal(
        db.update(settlement).set({ netMinor: 1n }).where(eq(settlement.id, second.id)),
      ),
    ).toMatch(/cannot be changed/);
    expect(await refusal(db.delete(settlement).where(eq(settlement.id, second.id)))).toMatch(
      /permission denied|append-only/,
    );
  });

  it('lists a waiting file only for the person who added it, and can throw it away', async () => {
    const file = await fileWith(reportOf([{ reference: code(), on: on(3) }]), 'payout_report');
    const second = await as('finance_director');
    expect((await listPayoutFiles(db, finance)).some((one) => one.id === file)).toBe(true);
    expect((await listPayoutFiles(db, second)).some((one) => one.id === file)).toBe(false);
    expect(await refusal(discardPayoutFile(db, second, { file }))).toBe('invalid_file');
    await discardPayoutFile(db, finance, { file });
    expect((await listPayoutFiles(db, finance)).some((one) => one.id === file)).toBe(false);
  });
});

describe('agreeing a payout with the bank (FIN-11)', () => {
  it('needs the same net and currency, a day that fits, and a free bank line', async () => {
    const { reference } = await paid(on(3));
    const added = await payout([{ reference, on: on(3) }], on(5));
    const [early, wrong, right] = await bank([
      { on: on(4), amount: added.net },
      { on: on(6), amount: added.net + 1n },
      { on: on(6), amount: added.net },
    ]);
    const view = (await getPayout(db, finance, added.id))!;
    expect(view.suggestions.map((one) => one.id)).toEqual([right]);
    for (const entry of [early!, wrong!])
      expect(await refusal(agree(added.id, entry, { note: reason }))).toBe('payout_bank');
    // The bank does not name the payout, so a person has to say why it is this one.
    expect(await refusal(agree(added.id, right!))).toBe('payout_note');
    const twice = await Promise.all([
      refusal(agree(added.id, right!, { note: reason })),
      refusal(agree(added.id, right!, { note: reason })),
    ]);
    expect(twice.sort()).toEqual(['accepted', 'not_open']);
    // The same line cannot be another payout, and it is no transfer to allocate.
    const next = await payout([{ reference: code(), on: on(3) }], on(5));
    expect(await refusal(agree(next.id, right!, { note: reason }))).toBe('payout_bank');
    expect((await getTransfer(db, finance, right!))!.state).toBe('payout');
    expect(
      await refusal(
        db.update(settlement).set({ bankEntryId: null }).where(eq(settlement.id, added.id)),
      ),
    ).toMatch(/cannot be changed|settlement_reconciled/);
  });

  it('refuses a line that a member transfer uses or waits for, and takes one that was sent back', async () => {
    // The net amount is exactly what somebody owes, so the bank line looks like a member's transfer.
    const added = await payout([{ reference: code(), on: on(3), gross: fee + charge }], on(5));
    expect(added.net).toBe(fee);
    const [entry] = await bank([{ on: on(6), amount: added.net }]);
    const { bill } = await owes();
    const evidence = await addEvidence(db, support, {
      file: await newFile(support.userId, 'clean', 'finance_evidence', newSha()),
      kind: 'payer_letter',
      payerName: 'Example Payer Ltd',
      amount: typed(added.net),
      paidOn: on(6),
    });
    const [{ id } = { id: '' }] = (
      await db.execute<{ id: string }>(
        sql`select id from transfer_evidence where reference = ${evidence}`,
      )
    ).rows;
    await proposeMatch(db, support, {
      transfer: entry,
      version: 0,
      payerKind: 'organisation',
      payerName: 'Example Payer Ltd',
      shares: [{ invoice: bill.reference, amount: typed(added.net) }],
      evidence: [id],
      explanation: 'The letter names the payer and the invoice',
      reason,
    });
    const version = (await getTransfer(db, finance, entry!))!.versions[0]!;
    const { suggestions } = (await getPayout(db, finance, added.id))!;
    expect(suggestions.some((one) => one.id === entry)).toBe(false);
    expect(await refusal(agree(added.id, entry!, { note: reason }))).toBe('payout_bank');
    await decideMatch(db, finance, { match: version.id, decision: 'returned', reason });
    await agree(added.id, entry!, { note: reason });
    expect((await getPayout(db, finance, added.id))!).toMatchObject({
      inBank: true,
      bankMinor: fee,
    });
  });
});

// Differences -----------------------------------------------------------------------------------

describe('differences (FIN-11, FIN-13)', () => {
  it('names each kind, and never changes an amount to make it fit', async () => {
    const [good, less, late, missing] = [
      await paid(on(3)),
      await paid(on(3)),
      await paid(on(3)),
      await paid(on(3)),
    ];
    const [unknown, refund, other] = [code(), code(), code()];
    const added = await payout(
      [
        { reference: good.reference, on: on(3) },
        { reference: less.reference, on: on(3), gross: fee - 100n },
        { reference: late.reference, on: on(5) },
        { reference: unknown, on: on(5) },
        { reference: refund, on: on(5), kind: 'refund', gross: -1000n, fee: 0n },
        { reference: other, on: on(5), kind: 'other', gross: 0n, fee: 500n },
      ],
      on(6),
    );
    expect(added.differences).toBe(5);
    const [entry] = await bank([
      { on: on(7), amount: added.net, words: added.reference },
      { on: on(9), amount: 77n },
    ]);
    const kinds = async () =>
      Object.fromEntries((await find(added.reference)).map((row) => [row.reference, row.kind]));
    expect(await kinds()).toEqual({
      [less.reference]: 'payment_amount',
      [late.reference]: 'payment_day',
      [unknown]: 'payment_unknown',
      [refund]: 'return_unknown',
      [other]: 'other_line',
      [added.reference]: 'payout_missing',
    } satisfies Record<string, DifferenceKind>);
    expect(await find(missing.reference)).toMatchObject([
      { kind: 'payment_missing', expectedMinor: fee, actualMinor: null, state: 'open' },
    ]);
    expect(await find(less.reference)).toMatchObject([
      { expectedMinor: fee, actualMinor: fee - 100n, beneficiary: less.who.name },
    ]);
    // A line that is only a fee shows what it took from the payout.
    expect(await find(other)).toMatchObject([{ expectedMinor: null, actualMinor: -500n }]);
    // The money reached the bank as a whole, and the lines that differ still differ.
    await agree(added.id, entry!);
    expect((await kinds())[added.reference]).toBeUndefined();
    expect(Object.keys(await kinds())).toHaveLength(5);
    expect(await stateOf(good.reference)).toBe('in_bank');
    expect(await stateOf(less.reference)).toBe('differs');
    expect((await paymentBy(less.reference)).amountMinor).toBe(fee);
    const [total] = await getBankSummary(db, finance, { from: on(1), to: on(28) });
    expect(total).toMatchObject({
      receivedMinor: added.net + 77n,
      payoutsMinor: added.net,
      unmatchedMinor: 77n,
      unexplained: 5,
    });
  });

  it('recognises a refund that was recorded, and one with another amount', async () => {
    const { reference } = await paid(on(3));
    const outside = `RF-${code()}`;
    const correction = await requestCorrection(db, finance, {
      payment: (await paymentBy(reference)).id,
      kind: 'refund',
      amount: '500.50',
      reason,
      evidence: reason,
    });
    const { id } = (await getCorrection(db, finance, correction))!;
    await decideCorrection(db, president, { correction: id, decision: 'approved', reason });
    await recordRefund(db, finance, {
      correction: id,
      reference: outside,
      happenedOn: new Date().toISOString().slice(0, 10),
      evidence: reason,
    });
    const back = { reference: outside, on: on(4), kind: 'Refund', fee: 0n };
    const added = await payout(
      [
        { reference, on: on(3) },
        { ...back, gross: -50_050n },
      ],
      on(5),
    );
    expect(added.differences).toBe(0);
    expect(added.net).toBe(fee - charge - 50_050n);
  });

  it('clears by itself when the payment is recorded late', async () => {
    const { who, bill } = await owes();
    // Started and paid, but the portal has not asked the provider yet.
    const reference = await startPayment(db, pretend({}), who.actor, { invoice: bill.id });
    const added = await payout([{ reference, on: on(3) }], on(5));
    const [row] = await find(reference);
    expect(row).toMatchObject({ kind: 'payment_unknown' });
    expect(row!.attempt).toMatch(/started|pending/);
    const [attempt] = await db
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.providerReference, reference));
    await checkPayment(
      db,
      pretend({
        verify: async () => ({
          reference,
          status: 'succeeded' as const,
          amount: { amountMinor: fee, currency: 'NGN' },
          paidAt: new Date(`${on(3)}T10:00:00+01:00`),
        }),
      }),
      attempt!.id,
    );
    expect(await find(reference)).toEqual([]);
    expect(await stateOf(reference)).toBe('paid_out');
    const [entry] = await bank([{ on: on(6), amount: added.net }]);
    await agree(added.id, entry!, { note: reason });
    const [line] = await db
      .select()
      .from(settlementLine)
      .where(eq(settlementLine.providerReference, reference));
    expect(line!.paymentId).toBe((await paymentBy(reference)).id);
  });

  it('shows a payout in the bank for which no report was added', async () => {
    const words = `Provider ${code()}`;
    const [entry] = await bank([{ on: on(6), amount: 9_900n, words, reference: words }]);
    await markPayout(db, finance, { transfer: entry, reason });
    expect(await find(words)).toMatchObject([
      { id: entry, kind: 'bank_unknown', actualMinor: 9_900n },
    ]);
  });

  it('is explained by Finance and agreed by another person, and stays readable', async () => {
    const { who, reference } = await paid(on(3));
    const added = await payout([{ reference, on: on(3), gross: fee + 5n }], on(5));
    const [row] = await find(reference);
    const open = await countOpenDifferences(db, finance);
    const file = await newFile(finance.userId, 'clean', 'finance_evidence', newSha());
    expect(await refusal(explain(row!.id, finance, { reason: 'x' }))).toBe('invalid_input');
    await explain(row!.id, finance, { file });
    expect(await refusal(explain(row!.id))).toBe('not_open');
    expect(await countOpenDifferences(db, finance)).toBe(open);
    const both = { ...finance, roles: ['finance_director', 'president'] as Role[] };
    expect(await refusal(answer(row!.id, both))).toMatch(/not_allowed|own_request/);
    expect(await refusal(answer(row!.id, { ...president, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    const waiting = (await listWaitingExplanations(db, president)).find(
      (one) => one.targetId === row!.id,
    )!;
    expect(waiting).toMatchObject({
      mayDecide: true,
      about: { expectedMinor: fee, actualMinor: fee + 5n },
    });
    expect((await decideFile(db, president, file)).decision).toBe('allowed');
    expect((await decideFile(db, who.actor, file)).decision).toBe('denied');
    const agreeing = () =>
      refusal(
        decideExplanation(db, president, { explanation: waiting.id, decision: 'approved', reason }),
      );
    const twice = await Promise.all([agreeing(), agreeing()]);
    expect(twice.sort()).toEqual(['accepted', 'not_open']);
    expect(await countOpenDifferences(db, finance)).toBe(open - 1);
    expect(await find(reference)).toMatchObject([
      { state: 'explained', expectedMinor: fee, actualMinor: fee + 5n },
    ]);
    expect((await getPayout(db, finance, added.id))!.lines).toMatchObject([
      { finding: 'payment_amount', explained: true, recordedMinor: fee },
    ]);
    expect(await stateOf(reference)).toBe('differs');
  });

  it('can be withdrawn or sent back, and explained again', async () => {
    const unknown = code();
    await payout([{ reference: unknown, on: on(3) }], on(5));
    const [row] = await find(unknown);
    await explain(row!.id);
    const { id } = await waitingFor(row!.id);
    expect(
      await refusal(withdrawExplanation(db, await as('finance_director'), { explanation: id })),
    ).toBe('not_allowed');
    await withdrawExplanation(db, finance, { explanation: id });
    expect(await find(unknown)).toMatchObject([{ state: 'open' }]);
    await explain(row!.id);
    await answer(row!.id, president, 'returned');
    expect(await find(unknown)).toMatchObject([{ state: 'open' }]);
    await settle(row!.id);
    expect(await find(unknown)).toMatchObject([{ state: 'explained' }]);
  });

  it('is closed to the person whose payment it is about, in the portal and in the database', async () => {
    const { who, reference } = await paid(on(3));
    await payout([{ reference, on: on(3), gross: fee + 5n }], on(5));
    const [row] = await find(reference);
    const self = { ...who.actor, roles: ['member', 'finance_director'] as Role[] };
    expect((await getDifference(db, self, row!.id))!.isOwn).toBe(true);
    expect(await refusal(explain(row!.id, self))).toBe('own_record');
    await explain(row!.id);
    const chosen = { ...who.actor, roles: ['member', 'president'] as Role[] };
    expect(await refusal(answer(row!.id, chosen))).toBe('own_record');
    const request = randomUUID();
    expect(
      await refusal(
        db.transaction(async (tx) => {
          await tx.execute(sql`insert into approval_request (id, kind, required_approvals, requested_by, reason)
            values (${request}, 'finance_difference', 1, ${who.actor.userId}, ${reason})`);
          await tx.execute(sql`insert into difference_explanation (kind, line_id, evidence, approval_request_id)
            values ('payment_amount', ${row!.id}, 'x', ${request})`);
        }),
      ),
    ).toMatch(/about their own payment/);
  });

  it('cannot be agreed in the database without the second person', async () => {
    const unknown = code();
    await payout([{ reference: unknown, on: on(3) }], on(5));
    const [row] = await find(unknown);
    await explain(row!.id);
    const { id } = await waitingFor(row!.id);
    expect(
      await refusal(
        db.execute(sql`update difference_explanation set agreed_at = now() where id = ${id}`),
      ),
    ).toMatch(/approval is not complete/);
    expect(
      await refusal(
        db.execute(sql`update difference_explanation set evidence = 'x' where id = ${id}`),
      ),
    ).toMatch(/cannot be changed/);
  });

  it('does not take an explanation for a difference that is gone', async () => {
    const { who, bill } = await owes();
    const reference = await startPayment(db, pretend({}), who.actor, { invoice: bill.id });
    await payout([{ reference, on: on(3) }], on(5));
    const [row] = await find(reference);
    await explain(row!.id);
    const { id } = await waitingFor(row!.id);
    const [attempt] = await db
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.providerReference, reference));
    const gateway = pretend({
      verify: async () => ({
        reference,
        status: 'succeeded' as const,
        amount: { amountMinor: fee, currency: 'NGN' },
        paidAt: new Date(`${on(3)}T10:00:00+01:00`),
      }),
    });
    await checkPayment(db, gateway, attempt!.id);
    const say = (decision: string) =>
      refusal(decideExplanation(db, president, { explanation: id, decision, reason }));
    expect(await say('approved')).toBe('no_difference');
    const waiting = await listWaitingExplanations(db, president);
    expect(waiting.find((one) => one.id === id)).toMatchObject({ about: null, mayDecide: true });
    expect(await say('returned')).toBe('accepted');
  });
});

// Bank columns ----------------------------------------------------------------------------------

describe('the columns of a bank file (FIN-11)', () => {
  const text = (day: string, reference: string) =>
    [
      'Trans Date,Value Date,Narration,Ref No,Debit,Credit,Balance',
      `${day},${day},Invented one,${reference},,"1,500.50",1500.50`,
      `${day},${day},Bank charge,,50.00,0.00,1450.50`,
    ].join('\n');
  const columns = {
    date: 'Value Date',
    description: 'Narration',
    reference: 'Ref No',
    moneyIn: 'Credit',
    moneyOut: 'Debit',
  };

  it('are chosen by Finance, shown first, and kept for that account', async () => {
    const [account, reference] = [`Invented ${letters()}`, code()];
    const [year, number] = on(3).split('-');
    const named = new Date(`${on(3)}T12:00Z`)
      .toLocaleString('en-GB', { month: 'short' })
      .slice(0, 3);
    void [year, number];
    const file = await fileWith(text(`03-${named}-${year}`, reference), 'bank_statement');
    const input = {
      file,
      account,
      startsOn: on(1),
      endsOn: on(5),
      opening: '0',
      closing: '1450.50',
    };
    expect(await refusal(importStatement(db, finance, input, storage))).toBe('statement_headings');
    const see = (more: object) =>
      previewStatement(db, finance, { file, account, ...columns, ...more }, storage);
    expect((await previewStatement(db, finance, { file }, storage)).headings).toHaveLength(7);
    expect((await see({ moneyIn: '' })).lines).toBeNull();
    expect((await see({ amount: 'Balance' })).lines).toBeNull();
    expect((await see({ moneyIn: 'Debit' })).lines).toBeNull();
    // The wrong column is found out before anything is saved.
    expect((await see({ date: 'Ref No', reference: '' })).problem?.code).toBe('statement_row');
    expect((await see({ moneyIn: 'No such' })).problem?.code).toBe('statement_columns');
    expect((await see({})).lines).toMatchObject([
      { bookedOn: on(3), amountMinor: fee, narration: 'Invented one', bankReference: reference },
      { bookedOn: on(3), amountMinor: -5_000n },
    ]);
    const save = (more: object) =>
      refusal(saveLayout(db, finance, { file, account, ...columns, ...more }, storage));
    expect(await save({ date: 'Ref No', reference: '' })).toBe('statement_row');
    expect(await save({ moneyOut: '' })).toBe('statement_columns');
    expect(await save({ account: '0123456789' })).toBe('invalid_input');
    expect(await save({})).toBe('accepted');
    expect(await importStatement(db, finance, input, storage)).toMatchObject({ added: 2 });
    const [saved] = await db
      .select()
      .from(bankStatement)
      .where(eq(bankStatement.accountLabel, account));
    expect(saved!.layoutId).not.toBeNull();
    // Another person cannot look into the file.
    expect(await refusal(previewStatement(db, support, { file }, storage))).toBe('invalid_file');
  });

  it('may be one column with a minus sign for money out', async () => {
    const lines = `When,What,Amount\n${on(3)},Invented one,"1,500.50"\n${on(3)},Bank charge,-50`;
    const file = await fileWith(lines, 'bank_statement');
    const chosen = { file, date: 'When', description: 'What', amount: 'Amount' };
    const seen = await previewStatement(
      db,
      finance,
      { ...chosen, account: 'Invented single' },
      storage,
    );
    expect(seen.lines).toMatchObject([
      { amountMinor: fee, bankReference: null },
      { amountMinor: -5_000n },
    ]);
  });
});

// Reports ---------------------------------------------------------------------------------------

describe('the payment list and its exports (FIN-12, FIN-13, SEC-05)', () => {
  it('gives the same sums on the screen, in the file, on the receipts and in the accounts', async () => {
    const people = [await paid(on(3)), await paid(on(4))];
    const { who, bill } = await owes();
    const [entry] = await bank([{ on: on(6), amount: fee + 1_000n, reference: `TR-${code()}` }]);
    const letter = await addEvidence(db, support, {
      file: await newFile(support.userId, 'clean', 'finance_evidence', newSha()),
      kind: 'payer_letter',
      payerName: 'Example Payer Ltd',
      amount: typed(fee + 1_000n),
      paidOn: on(6),
    });
    const [{ id } = { id: '' }] = (
      await db.execute<{ id: string }>(
        sql`select id from transfer_evidence where reference = ${letter}`,
      )
    ).rows;
    await proposeMatch(db, support, {
      transfer: entry,
      version: 0,
      payerKind: 'organisation',
      payerName: 'Example Payer Ltd',
      shares: [{ invoice: bill.reference, amount: typed(fee) }],
      credit: '10.00',
      evidence: [id],
      explanation: 'The letter names the payer and the invoice',
      reason,
    });
    const match = (await getTransfer(db, finance, entry!))!.versions[0]!.id;
    for (const by of [finance, president])
      await decideMatch(db, by, { match, decision: 'approved', reason });
    const added = await payout(
      people.map(({ reference }, at) => ({ reference, on: on(3 + at) })),
      on(5),
    );
    const [paidOut] = await bank([{ on: on(6), amount: added.net, words: added.reference }]);
    await agree(added.id, paidOut!);

    const period = { from: on(1), to: on(28) };
    const screen = await listPayments(db, finance, period, { q: '', status: '', page: 1 });
    expect(screen.total).toBe(3);
    expect(screen.totals).toEqual([
      {
        currency: 'NGN',
        count: 3,
        receivedMinor: 3n * fee + 1_000n,
        appliedMinor: 3n * fee,
        returnedMinor: 0n,
        creditMinor: 1_000n,
        inBankMinor: 3n * fee + 1_000n,
        feesMinor: 2n * charge,
      },
    ]);
    const rows = await exported('payments');
    expect(rows).toHaveLength(3);
    expect(add(rows, 'Received (once for each payment)')).toBe(3n * fee + 1_000n);
    expect(add(rows, 'Applied to this invoice')).toBe(3n * fee);
    expect(add(rows, 'Credit not applied (once for each payment)')).toBe(1_000n);
    expect(add(rows, 'Provider fee (once for each payment)')).toBe(2n * charge);
    for (const row of rows) {
      const proof = (await getReceipt(db, finance, row.Receipt!))!;
      expect({
        payer: row.Payer,
        beneficiary: row.Beneficiary,
        invoice: row.Invoice,
        purpose: row.Purpose,
        payment: row['Payment reference'],
        amountMinor: minor(row['Amount on the receipt']!),
        balanceMinor: minor(row['Balance on the receipt']!),
      }).toEqual({
        payer: proof.payer,
        beneficiary: proof.beneficiary,
        invoice: proof.invoice,
        purpose: proof.purpose,
        payment: proof.payment,
        amountMinor: proof.amountMinor,
        balanceMinor: proof.balanceMinor,
      });
      expect(row.Settlement).toBe('Reached the bank');
    }
    const transfer = rows.find((row) => row.Way === 'Bank transfer')!;
    expect(transfer.Payer).toBe('Example Payer Ltd');
    expect(transfer.Approvals).toMatch(/finance director.*president/);
    expect(rows.find((row) => row.Way === 'Online')!.Approvals).toMatch(
      /Confirmed by the provider; Payout agreed by/,
    );
    const account = (await getAccount(db, finance, who.id))!;
    expect(account.sums[0]).toMatchObject({ settledMinor: fee, creditMinor: 1_000n });

    const lines = await exported('reconciliation');
    expect(add(lines, 'Amount in the bank')).toBe(fee + 1_000n + added.net);
    expect(add(lines, 'Whole bank line (once for each line)')).toBe(fee + 1_000n + added.net);
    expect(lines.map((row) => row['What it is']).sort()).toEqual([
      'Member transfer',
      'Member transfer',
      'Provider payout',
      'Provider payout',
    ]);
  });

  /**
   * One invented month, added up on paper first. Every figure below is typed, never calculated.
   *
   *   Five invoices of 1,500.50                                     7,502.50
   *   Online from Ada and Bola, 1,500.50 each                       3,001.00
   *   One company transfer for Chidi and Dayo                       3,001.00
   *   A part payment by transfer from Efe                           1,000.00
   *   Received                                                      7,002.00
   *   Refunded to Bola                                                500.50
   *   Provider fees, 22.51 for each online payment                     45.02
   *   A transfer that nobody recognises                               700.00
   *   In the bank: 7,002.00 - 500.50 - 45.02 + 700.00               7,156.48
   *   Still owed: Bola 500.50 and Efe 500.50                        1,001.00
   */
  it('agrees with a sample month worked out by hand', async () => {
    const planDay = (offset: number) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
        new Date(Date.now() + offset * 86_400_000),
      );
    const [ada, bola] = [await paid(on(3)), await paid(on(4))];
    const [chidi, dayo, efe] = [await owes(), await owes(), await owes()];
    const [company, part, unknown] = await bank([
      { on: on(6), amount: 300_100n },
      { on: on(7), amount: 100_000n },
      { on: on(8), amount: 70_000n },
    ]);
    async function match(entry: string, payerName: string, amount: string, bills: string[]) {
      const letter = await addEvidence(db, support, {
        file: await newFile(support.userId, 'clean', 'finance_evidence', newSha()),
        kind: 'payer_letter',
        payerName,
        amount,
        paidOn: on(6),
      });
      const { rows } = await db.execute<{ id: string }>(
        sql`select id from transfer_evidence where reference = ${letter}`,
      );
      await proposeMatch(db, support, {
        transfer: entry,
        version: 0,
        payerKind: 'organisation',
        payerName,
        shares: bills.map((invoice) => ({
          invoice,
          amount: bills.length === 1 ? amount : '1500.50',
        })),
        evidence: [rows[0]!.id],
        explanation: 'The letter names the payer and the invoices',
        reason,
      });
      const proposal = (await getTransfer(db, finance, entry))!.versions[0]!.id;
      await decideMatch(db, finance, { match: proposal, decision: 'approved', reason });
      // One approval counts for nobody.
      expect((await getTransfer(db, finance, entry))!.state).not.toBe('matched');
      await decideMatch(db, president, { match: proposal, decision: 'approved', reason });
    }
    await match(company!, 'Example Employer Ltd', '3001.00', [
      chidi.bill.reference,
      dayo.bill.reference,
    ]);
    // A part payment counts only under a plan that was agreed.
    await requestPlan(db, finance, {
      invoice: efe.bill.id,
      reason,
      parts: [
        { amount: '1000.00', dueOn: planDay(0) },
        { amount: '500.50', dueOn: planDay(10) },
      ],
    });
    const [plan] = await listPlans(db, finance, efe.bill.id);
    await decidePlan(db, president, { plan: plan!.id, decision: 'approved', reason });
    await match(part!, 'Efe Example', '1000.00', [efe.bill.reference]);

    const refund = `RF-${code()}`;
    const asked = await requestCorrection(db, finance, {
      payment: (await paymentBy(bola.reference)).id,
      kind: 'refund',
      amount: '500.50',
      reason,
      evidence: reason,
    });
    const { id: correction } = (await getCorrection(db, finance, asked))!;
    await decideCorrection(db, president, { correction, decision: 'approved', reason });
    await recordRefund(db, finance, {
      correction,
      reference: refund,
      happenedOn: new Date().toISOString().slice(0, 10),
      evidence: reason,
    });
    const added = await payout(
      [
        { reference: ada.reference, on: on(3) },
        { reference: bola.reference, on: on(4) },
        { reference: refund, on: on(5), kind: 'Refund', gross: -50_050n, fee: 0n },
      ],
      on(6),
    );
    expect(added).toMatchObject({ gross: 250_050n, fees: 4_502n, net: 245_548n, differences: 0 });
    const [paidOut] = await bank([{ on: on(6), amount: 245_548n, words: added.reference }]);
    await agree(added.id, paidOut!);

    // The list on the screen.
    const period = { from: on(1), to: on(28) };
    const { totals } = await listPayments(db, finance, period, { q: '', status: '', page: 1 });
    expect(totals).toEqual([
      {
        currency: 'NGN',
        count: 4,
        receivedMinor: 700_200n,
        appliedMinor: 650_150n,
        returnedMinor: 50_050n,
        creditMinor: 0n,
        inBankMinor: 700_200n,
        feesMinor: 4_502n,
      },
    ]);
    // The bank.
    const [summary] = await getBankSummary(db, finance, period);
    expect(summary).toMatchObject({
      receivedMinor: 715_648n,
      payoutsMinor: 245_548n,
      unmatchedMinor: 70_000n,
      unexplained: 0,
    });
    expect((await getTransfer(db, finance, unknown!))!.versions).toEqual([]);
    // The two files.
    const rows = await exported('payments');
    expect(rows).toHaveLength(5);
    expect(add(rows, 'Received (once for each payment)')).toBe(700_200n);
    expect(add(rows, 'Provider fee (once for each payment)')).toBe(4_502n);
    expect(add(rows, 'Amount on the receipt')).toBe(700_200n);
    const lines = await exported('reconciliation');
    expect(add(lines, 'Whole bank line (once for each line)')).toBe(715_648n);
    // Every person's account and receipt.
    const people: [Person, bigint, bigint, string][] = [
      [ada.who, 150_050n, 0n, ada.who.name],
      [bola.who, 100_000n, 50_050n, bola.who.name],
      [chidi.who, 150_050n, 0n, 'Example Employer Ltd'],
      [dayo.who, 150_050n, 0n, 'Example Employer Ltd'],
      [efe.who, 100_000n, 50_050n, 'Efe Example'],
    ];
    for (const [person, settledMinor, balanceMinor, payer] of people) {
      const { sums } = (await getAccount(db, finance, person.id))!;
      expect(sums).toHaveLength(1);
      expect(sums[0]).toMatchObject({ settledMinor, balanceMinor, creditMinor: 0n });
      const receipts = await listOwnReceipts(db, person.actor);
      expect(receipts).toHaveLength(1);
      expect(await getReceipt(db, finance, receipts[0]!.reference)).toMatchObject({
        payer,
        beneficiary: person.name,
      });
    }
  });

  it('finds, filters and limits by day', async () => {
    const { who, reference } = await paid(on(3));
    await paid(on(20));
    const list = (from: string, to: string, more = {}) =>
      listPayments(db, finance, { from, to }, { q: '', status: '', page: 1, ...more });
    expect((await list(on(1), on(10))).total).toBe(1);
    expect((await list(on(3), on(3))).total).toBe(1);
    expect((await list(on(4), on(19))).total).toBe(0);
    for (const q of [reference.toLowerCase(), who.name, await receiptOf(who)])
      expect((await list(on(1), on(28), { q })).rows.map((row) => row.reference)).toEqual([
        reference,
      ]);
    expect((await list(on(1), on(28), { status: 'Reached the bank' })).total).toBe(0);
    expect((await list(on(1), on(28), { status: 'Not in the bank yet' })).total).toBe(2);
    expect(readPeriod('2025-01-01', '2026-01-01')).not.toBeNull();
    expect(readPeriod('2025-01-01', '2026-01-02')).toBeNull();
    expect(readPeriod('2025-02-01', '2025-01-01')).toBeNull();
    expect(readPeriod('nonsense', '')).toBeNull();
    expect(readPeriod('', '')?.from).toMatch(/-01$/);
  });

  it('cannot carry a formula, and still holds real negative amounts', async () => {
    const who = await memberPerson();
    const bill = await workshopInvoice(finance, rule, who.id, {
      payerKind: 'organisation',
      payerName: '=HYPERLINK("https://evil.example.test")',
    });
    await online(who, bill.id, on(3), fee, {
      payerKind: 'organisation',
      payerName: '=HYPERLINK("https://evil.example.test")',
      payerEmail: 'payer@example.test',
    });
    await bank([
      { on: on(4), amount: -7_700n, words: '=cmd|calc!A1', reference: '+441' },
      { on: on(4), amount: 100n, words: '@SUM(A1)', reference: '-5' },
    ]);
    const read = async (report: 'payments' | 'reconciliation') =>
      (await exportReport(db, finance, { report, from: on(1), to: on(28), reason })).body;
    for (const body of [await read('payments'), await read('reconciliation')])
      for (const cell of body.replace('\uFEFF', '').split(/[,\r\n]+/))
        expect(cell).not.toMatch(/^"?[=+@]|^"?-(?!\d+\.\d\d$)/);
    expect(await read('payments')).toContain(`"'=HYPERLINK(""https://evil.example.test"")"`);
    expect(await read('reconciliation')).toContain(',-77.00,-77.00,');
    expect(await read('reconciliation')).toContain("'-5");
  });

  it('needs a reason and a recent confirmation, and each file is recorded', async () => {
    await paid(on(3));
    const ask = { report: 'payments', from: on(1), to: on(28), reason: `Month ${code()}` };
    const run = (more: object, by = finance) => refusal(exportReport(db, by, { ...ask, ...more }));
    expect(await run({ reason: '' })).toBe('invalid_input');
    expect(await run({ to: '2999-01-01' })).toBe('long_period');
    expect(await run({}, { ...finance, confirmedAt: null })).toBe('confirmation_needed');
    expect(await run({}, { ...finance, confirmedAt: new Date(Date.now() - 11 * 60_000) })).toBe(
      'confirmation_needed',
    );
    expect(await db.$count(auditEvent, eq(auditEvent.reason, ask.reason))).toBe(0);
    expect(await run({})).toBe('accepted');
    const [entry] = await db.select().from(auditEvent).where(eq(auditEvent.reason, ask.reason));
    expect(entry).toMatchObject({
      action: 'export.created',
      targetId: 'finance_payments',
      actorId: finance.userId,
      metadata: { from: on(1), to: on(28), rows: 1 },
    });
    const { body } = await exportReport(db, finance, ask);
    expect(body).not.toMatch(/@example\.test/);
  });
});

// Access ----------------------------------------------------------------------------------------

describe('who may do what', () => {
  it('refuses every command and list to every other role', async () => {
    const unknown = code();
    const added = await payout([{ reference: unknown, on: on(3) }], on(5));
    const [row] = await find(unknown);
    await explain(row!.id);
    const { id } = await waitingFor(row!.id);
    const period = { from: on(1), to: on(28) };
    const page = { q: '', status: '', page: 1 };
    const director: [string, (actor: Actor) => Promise<unknown>][] = [
      ['list payouts', (actor) => listPayouts(db, actor, page)],
      ['open a payout', (actor) => getPayout(db, actor, added.id)],
      ['list providers', (actor) => listProviders(db, actor)],
      ['list files', (actor) => listPayoutFiles(db, actor)],
      ['list differences', (actor) => listDifferences(db, actor, page)],
      ['count differences', (actor) => countOpenDifferences(db, actor)],
      ['open a difference', (actor) => getDifference(db, actor, row!.id)],
      ['list payments', (actor) => listPayments(db, actor, period, page)],
      ['bank summary', (actor) => getBankSummary(db, actor, period)],
      ['add a payout', (actor) => importPayout(db, actor, {}, storage)],
      ['throw a file away', (actor) => discardPayoutFile(db, actor, {})],
      ['agree a payout', (actor) => agreePayout(db, actor, {})],
      ['explain', (actor) => explainDifference(db, actor, {})],
      ['withdraw', (actor) => withdrawExplanation(db, actor, {})],
      ['export', (actor) => exportReport(db, actor, {})],
    ];
    for (const role of roles)
      for (const [name, work] of director) {
        const answered = await refusal(work(actorWith([role])));
        if (role === 'finance_director')
          expect(answered, `${role}: ${name}`).not.toBe('not_allowed');
        else expect(answered, `${role}: ${name}`).toBe('not_allowed');
      }
    for (const role of roles) {
      const may = role === 'president';
      const actor = actorWith([role]);
      expect(decide(actor, 'difference:approve') === 'allowed', role).toBe(may);
      const answered = await refusal(
        decideExplanation(db, actor, { explanation: id, decision: 'approved', reason: '' }),
      );
      expect(answered, role).toBe(may ? 'invalid_input' : 'not_allowed');
      expect((await refusal(listWaitingExplanations(db, actor))) === 'accepted', role).toBe(may);
    }
    const [file] = await db
      .select({ id: settlement.fileId })
      .from(settlement)
      .where(eq(settlement.id, added.id));
    for (const role of roles)
      expect(
        (await decideFile(db, actorWith([role]), file!.id!)).decision === 'allowed',
        role,
      ).toBe(role === 'finance_director');
  });

  it('changes nothing while it is closed, and still shows what is there', async () => {
    const unknown = code();
    const added = await payout([{ reference: unknown, on: on(3) }], on(5));
    const [row] = await find(unknown);
    const [entry] = await bank([{ on: on(6), amount: added.net }]);
    settings.current = { ...settings.current, RECONCILIATION_MODE: 'closed' };
    expect(await refusal(payout([{ reference: code(), on: on(3) }], on(5)))).toBe(
      'reconciliation_closed',
    );
    expect(await refusal(agree(added.id, entry!, { note: reason }))).toBe('reconciliation_closed');
    expect(await refusal(explain(row!.id))).toBe('reconciliation_closed');
    expect(await find(unknown)).toHaveLength(1);
    expect(await getPayout(db, finance, added.id)).not.toBeNull();
  });
});
