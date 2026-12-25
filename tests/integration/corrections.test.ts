import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cancelRefund,
  checkPayment,
  countExceptions,
  decideClosure,
  decideCorrection,
  decidePlan,
  endPlan,
  getAccount,
  getCorrection,
  getException,
  getInvoice,
  getOwnHistory,
  getRecordedPayment,
  listAccounts,
  listCorrections,
  listExceptions,
  listOwnInvoices,
  listPlans,
  listWaitingClosures,
  listWaitingCorrections,
  listWaitingPlans,
  MockPaymentGateway,
  processNotice,
  recordHeld,
  recordRefund,
  requestClosure,
  requestCorrection,
  requestPlan,
  resolveNotice,
  startPayment,
  voidInvoice,
  withdrawClosure,
  withdrawCorrection,
  withdrawPlan,
  type PracticeOutcome,
} from '@/modules/finance';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  adjustment,
  allocation,
  approvalDecision,
  approvalRequest,
  auditEvent,
  notification,
  payment,
  paymentAttempt,
  paymentBalance,
  providerEvent,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { newFile } from './applicants';
import { approvedWorkshop, memberPerson, payInvoice, workshopInvoice } from './payments';
import { createPerson } from './people';

// Every price, person, reference and payment is invented. ICF Nigeria has not decided these rules (D07).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const fee = 150_050n;
const reason = 'A good reason';
const evidence = 'Seen on an invented statement';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );
const outside = () => `RF-${randomUUID()}`;
/** 150050n becomes "1500.50", as a person types it. */
const typed = (minor: bigint) => `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`;

let root: string;
let gateway: MockPaymentGateway;
let finance: Actor;
let president: Actor;
let rule: string;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'icf-corrections-'));
  gateway = new MockPaymentGateway(root);
  await owner.connect();
  finance = await as('finance_director');
  president = await as('president');
  rule = await approvedWorkshop(finance, president);
});
beforeEach(() => {
  settings.current = { INVOICES_MODE: 'open', PAYMENTS_MODE: 'mock', CORRECTIONS_MODE: 'open' };
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
  await rm(root, { recursive: true, force: true });
});

type Person = Awaited<ReturnType<typeof memberPerson>>;
async function owes() {
  const who = await memberPerson();
  return { who, bill: await workshopInvoice(finance, rule, who.id) };
}
const attemptOf = async (reference: string) =>
  (
    await db.select().from(paymentAttempt).where(eq(paymentAttempt.providerReference, reference))
  )[0]!;
const paymentBy = async (reference: string) =>
  (await db.select().from(payment).where(eq(payment.reference, reference)))[0]!;
/** Pays online, as far as the provider answers. */
async function online(who: Person, billId: string, outcome: PracticeOutcome, more = {}) {
  const reference = await startPayment(db, gateway, who.actor, { invoice: billId, ...more });
  await gateway.settle(reference, outcome);
  await checkPayment(db, gateway, (await attemptOf(reference)).id);
  return reference;
}
async function paidOnline() {
  const { who, bill } = await owes();
  const reference = await online(who, bill.id, 'succeeded');
  return { who, bill, reference, paid: await paymentBy(reference) };
}
/** Two confirmed payments for one invoice: the first counts, and the second is held. */
async function paidTwice() {
  const { who, bill } = await owes();
  const first = await online(who, bill.id, 'failed');
  await online(who, bill.id, 'succeeded');
  await gateway.settle(first, 'succeeded');
  const attempt = await attemptOf(first);
  await checkPayment(db, gateway, attempt.id);
  expect((await attemptOf(first)).holdReason).toBe('over_balance');
  return { who, bill, reference: first, attempt };
}
const ask = (paymentId: string, kind: string, more: object = {}, actor = finance) =>
  requestCorrection(db, actor, { payment: paymentId, kind, reason, evidence, ...more });
const correctionBy = async (reference: string) => (await getCorrection(db, finance, reference))!;
const decide = async (reference: string, decision = 'approved', actor = president) =>
  decideCorrection(db, actor, {
    correction: (await correctionBy(reference)).id,
    decision,
    reason,
  });
const madeRefund = async (reference: string, more: object = {}, actor = finance) =>
  recordRefund(db, actor, {
    correction: (await correctionBy(reference)).id,
    reference: outside(),
    happenedOn: today,
    evidence,
    ...more,
  });
async function refund(paymentId: string, amount: bigint) {
  const reference = await ask(paymentId, 'refund', { amount: typed(amount) });
  await decide(reference);
  await madeRefund(reference);
  return reference;
}
const moneyOf = async (paymentId: string) => {
  const [row] = await db
    .select()
    .from(paymentBalance)
    .where(eq(paymentBalance.paymentId, paymentId));
  const { allocatedMinor, returnedMinor, creditMinor, amountMinor } = row!;
  expect(allocatedMinor + returnedMinor + creditMinor).toBe(amountMinor);
  return [allocatedMinor, returnedMinor, creditMinor];
};
const billOf = async (reference: string) => (await getInvoice(db, finance, reference))!;
const actionsOn = async (id: string) =>
  (
    await db.select().from(auditEvent).where(eq(auditEvent.targetId, id)).orderBy(auditEvent.id)
  ).map((row) => row.action);
const parts = (...amounts: bigint[]) =>
  amounts.map((amount, index) => ({ amount: typed(amount), dueOn: day(index * 10) }));
async function arrange(billId: string, ...amounts: bigint[]) {
  await requestPlan(db, finance, { invoice: billId, reason, parts: parts(...amounts) });
  const plan = (await listPlans(db, finance, billId)).find((one) => one.state === 'waiting');
  await decidePlan(db, president, { plan: plan!.id, decision: 'approved', reason });
  return plan!.id;
}

describe('paying in parts (FIN-07)', () => {
  it('is refused without an approved arrangement, by the portal and by the database', async () => {
    const { who, bill } = await owes();
    const next = { invoice: bill.id, part: 'next' };
    expect(await refusal(startPayment(db, gateway, who.actor, next))).toBe('not_open');
    const direct = (amountMinor: bigint) =>
      db.insert(paymentAttempt).values({
        invoiceId: bill.id,
        provider: 'invented',
        providerReference: `PAY-${randomUUID()}`,
        amountMinor,
        currency: 'NGN',
        startedBy: who.actor.userId,
        payerName: who.name,
        beneficiaryName: who.name,
        purpose: 'Invented',
        expiresAt: new Date(),
      });
    expect(await refusal(direct(fee - 1n))).toContain('needs approved instalments');
    // Asked for is not approved.
    await requestPlan(db, finance, { invoice: bill.id, reason, parts: parts(50_000n, 100_050n) });
    expect(await refusal(startPayment(db, gateway, who.actor, next))).toBe('not_open');
    expect(await refusal(direct(50_000n))).toContain('needs approved instalments');
  });

  it('takes the approved parts in order and shows the exact balance after each', async () => {
    const { who, bill } = await owes();
    await arrange(bill.id, 50_000n, 100_000n, 50n);
    const own = async () => (await listOwnInvoices(db, who.actor))![0]!;
    for (const [part, left, billing] of [
      [50_000n, 100_050n, 'part_paid'],
      [100_000n, 50n, 'part_paid'],
      [50n, 0n, 'paid'],
    ] as const) {
      expect((await own()).plan!.next!.amountMinor).toBe(part);
      // An amount from the browser is ignored: there is no such field.
      const reference = await online(who, bill.id, 'succeeded', { part: 'next', amount: '1' });
      expect((await paymentBy(reference)).amountMinor).toBe(part);
      expect(await billOf(bill.reference)).toMatchObject({ balanceMinor: left, billing });
    }
    const last = await own();
    expect(last.plan!.next).toBeNull();
    expect(last.receipts).toHaveLength(3);
    // Staff reasons do not reach the member.
    expect(JSON.stringify(last, (_, v) => (typeof v === 'bigint' ? `${v}` : v))).not.toContain(
      reason,
    );
  });

  it('can always be ended by paying the rest at once, and a refund opens a part again', async () => {
    const { who, bill } = await owes();
    await arrange(bill.id, 50_000n, 100_050n);
    const first = await online(who, bill.id, 'succeeded', { part: 'next' });
    const rest = await online(who, bill.id, 'succeeded');
    expect((await paymentBy(rest)).amountMinor).toBe(100_050n);
    await refund((await paymentBy(first)).id, 20_000n);
    const [own] = (await listOwnInvoices(db, who.actor))!;
    expect(own).toMatchObject({ balanceMinor: 20_000n, plan: { next: { amountMinor: 20_000n } } });
  });

  it('needs parts that add up, a second person, and an unchanged balance', async () => {
    const { bill, who } = await owes();
    const tell = (list: object[], actor = finance) =>
      refusal(requestPlan(db, actor, { invoice: bill.id, reason, parts: list }));
    expect(await tell(parts(50_000n, 100_049n))).toBe('invalid_parts');
    expect(await tell(parts(50_000n, 100_051n))).toBe('invalid_parts');
    expect(await tell(parts(50_000n, 100_050n).reverse())).toBe('invalid_parts');
    expect(await tell([{ amount: '500', dueOn: day(-1) }, parts(100_050n)[0]!])).toBe(
      'invalid_parts',
    );
    expect(await tell(parts(fee))).toBe('invalid_input');
    expect(await tell([{ amount: '0', dueOn: today }, ...parts(fee)])).toBe('invalid_amount');
    const both = await as('finance_director', 'president');
    expect(await tell(parts(50_000n, 100_050n), both)).toBe('accepted');
    expect(await tell(parts(50_000n, 100_050n))).toBe('not_open');
    const [plan] = await listPlans(db, finance, bill.id);
    const choose = (actor: Actor) =>
      refusal(decidePlan(db, actor, { plan: plan!.id, decision: 'approved', reason }));
    expect(await choose(both)).toBe('own_request');
    expect(await choose(finance)).toBe('not_allowed');
    // A transfer arrives in between.
    await payInvoice(finance.userId, bill.id, 50n);
    expect(await choose(president)).toBe('changed');
    expect(await refusal(withdrawPlan(db, finance, { plan: plan!.id }))).toBe('not_allowed');
    await withdrawPlan(db, both, { plan: plan!.id });
    expect(await choose(president)).toBe('not_open');
    // Ended by Finance: from then on only the whole balance can be paid.
    const later = await arrange(bill.id, 50_000n, 100_000n);
    await endPlan(db, finance, { plan: later, reason });
    expect(
      await refusal(startPayment(db, gateway, who.actor, { invoice: bill.id, part: 'next' })),
    ).toBe('not_open');
    expect((await listPlans(db, finance, bill.id)).map((one) => one.state).sort()).toEqual([
      'ended',
      'withdrawn',
    ]);
  });
});

describe('extra money', () => {
  it('is held with its difference until Finance records it, and then shows as credit', async () => {
    const { who, bill, reference, attempt } = await paidTwice();
    const seen = await getException(db, finance, attempt.id);
    expect(seen).toMatchObject({ why: 'over_balance', actualMinor: fee, expectedMinor: fee });
    const before = await countExceptions(db, finance);
    const stale = { ...finance, confirmedAt: null };
    expect(await refusal(recordHeld(db, stale, { attempt: attempt.id, reason }))).toBe(
      'confirmation_needed',
    );
    await recordHeld(db, finance, { attempt: attempt.id, reason });
    const paid = await paymentBy(reference);
    expect(await moneyOf(paid.id)).toEqual([0n, 0n, fee]);
    // Nothing is forced onto the invoice, and no receipt says so.
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid', allocatedMinor: fee });
    expect((await billOf(bill.reference)).receipts).toHaveLength(1);
    // Still one question for a person: now it is credit.
    expect(await countExceptions(db, finance)).toBe(before);
    expect(await getException(db, finance, paid.id)).toMatchObject({
      why: 'credit',
      actualMinor: fee,
    });
    expect(await getOwnHistory(db, who.actor)).toMatchObject({ creditMinor: fee });
    expect(await refusal(recordHeld(db, finance, { attempt: attempt.id, reason }))).toBe(
      'not_open',
    );

    await refund(paid.id, fee);
    expect(await moneyOf(paid.id)).toEqual([0n, fee, 0n]);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid', balanceMinor: 0n });
    expect(await getException(db, finance, paid.id)).toBeNull();
  });

  it('settles what the invoice still owes, and only the rest is credit', async () => {
    const { bill, reference, attempt, who } = await paidTwice();
    const [counted] = await db
      .select({ id: payment.id })
      .from(payment)
      .innerJoin(allocation, eq(allocation.paymentId, payment.id))
      .where(eq(allocation.invoiceId, bill.id));
    await refund(counted!.id, 40_000n);
    await recordHeld(db, finance, { attempt: attempt.id, reason });
    const paid = await paymentBy(reference);
    expect(await moneyOf(paid.id)).toEqual([40_000n, 0n, fee - 40_000n]);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid', balanceMinor: 0n });
    // Going back over the credit takes the rest from the invoice.
    await refund(paid.id, fee - 40_000n + 1n);
    expect(await moneyOf(paid.id)).toEqual([39_999n, fee - 40_000n + 1n, 0n]);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'part_paid', balanceMinor: 1n });
    const account = (await getAccount(db, finance, who.id))!;
    expect(account.sums).toEqual([
      {
        currency: 'NGN',
        invoicedMinor: fee,
        settledMinor: fee - 1n,
        exemptedMinor: 0n,
        balanceMinor: 1n,
        receivedMinor: 2n * fee,
        appliedMinor: fee - 1n,
        creditMinor: 0n,
        returnedMinor: fee + 1n,
      },
    ]);
  });

  it('for a cancelled invoice is all credit, and the invoice stays cancelled', async () => {
    const { who, bill } = await owes();
    const reference = await online(who, bill.id, 'failed');
    await voidInvoice(db, finance, { invoice: bill.id, reason });
    await gateway.settle(reference, 'succeeded');
    const attempt = await attemptOf(reference);
    await checkPayment(db, gateway, attempt.id);
    expect(await getException(db, finance, attempt.id)).toMatchObject({ why: 'not_issued' });
    await recordHeld(db, finance, { attempt: attempt.id, reason });
    const paid = await paymentBy(reference);
    expect(await moneyOf(paid.id)).toEqual([0n, 0n, fee]);
    expect(await billOf(bill.reference)).toMatchObject({ status: 'void', receipts: [] });
    await refund(paid.id, fee);
    expect(await moneyOf(paid.id)).toEqual([0n, fee, 0n]);
  });

  it('is recorded once when two people press at the same moment', async () => {
    const { attempt } = await paidTwice();
    const other = await as('finance_director');
    const results = await Promise.all(
      [finance, other, finance].map((actor) =>
        refusal(recordHeld(db, actor, { attempt: attempt.id, reason })),
      ),
    );
    expect(results).toContain('accepted');
    expect(await db.$count(payment, eq(payment.attemptId, attempt.id))).toBe(1);
  });
});

describe('refunds (FIN-09)', () => {
  it('change nothing until the money has left, and never touch the original', async () => {
    const { who, bill, reference, paid } = await paidOnline();
    const original = async () => [
      await paymentBy(reference),
      ...(await db
        .select()
        .from(allocation)
        .where(and(eq(allocation.paymentId, paid.id), sql`${allocation.amountMinor} = ${fee}`))),
      ...(await billOf(bill.reference)).receipts.map((one) => one.reference),
    ];
    const before = await original();
    const correction = await ask(paid.id, 'refund', { amount: '500.25' });
    expect(correction).toMatch(/^REF-\d{6}$/);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
    await decide(correction);
    // Approved, but no money moved, so the balance stays.
    expect(await correctionBy(correction)).toMatchObject({ state: 'approved', postedAt: null });
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid', balanceMinor: 0n });
    expect(await moneyOf(paid.id)).toEqual([fee, 0n, 0n]);

    await madeRefund(correction);
    expect(await correctionBy(correction)).toMatchObject({ state: 'posted', executedOn: today });
    expect(await moneyOf(paid.id)).toEqual([fee - 50_025n, 50_025n, 0n]);
    const now = await billOf(bill.reference);
    expect(now).toMatchObject({ billing: 'part_paid', balanceMinor: 50_025n });
    expect(now.receipts).toMatchObject([{ amountMinor: fee, corrected: true }]);
    expect(await original()).toEqual(before);

    const detail = (await getRecordedPayment(db, finance, reference))!;
    expect(detail.shares.map((one) => one.amountMinor).sort()).toEqual(
      [fee, -fee, fee - 50_025n].sort(),
    );
    expect(detail.corrections).toMatchObject([{ reference: correction, state: 'posted' }]);
    expect(await actionsOn(paid.id)).toEqual([
      'payment.posted',
      'correction.requested',
      'correction.approved',
      'correction.posted',
    ]);
    const { entries } = (await getOwnHistory(db, who.actor))!;
    expect(entries.map((one) => [one.kind, one.invoice])).toEqual(
      ['refund', 'receipt', 'payment', 'invoice_issued'].map((kind) => [kind, bill.reference]),
    );
    expect(JSON.stringify(entries.map((one) => ({ ...one, amountMinor: '' })))).not.toContain(
      reason,
    );
    expect(
      await db.$count(
        notification,
        and(
          eq(notification.recipientUserId, who.actor.userId),
          eq(notification.kind, 'account.updated'),
        ),
      ),
    ).toBe(1);
    // The rest can be paid again.
    const again = await online(who, bill.id, 'succeeded');
    expect((await paymentBy(again)).amountMinor).toBe(50_025n);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
  });

  it('need another person, a recent sign-in check, and a role', async () => {
    const both = await as('finance_director', 'president');
    const { who, paid } = await paidOnline();
    const correction = await ask(paid.id, 'refund', { amount: '1' }, both);
    expect(await refusal(decide(correction, 'approved', both))).toBe('own_request');
    const stale = { ...president, confirmedAt: new Date(Date.now() - 3_600_000) };
    expect(await refusal(decide(correction, 'approved', stale))).toBe('confirmation_needed');
    expect(await refusal(madeRefund(correction))).toBe('not_open');
    await decide(correction);
    expect(await refusal(madeRefund(correction, {}, { ...finance, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    // The person who gets the money has no part in it, whatever roles they hold.
    const self = {
      ...who.actor,
      roles: roles as readonly Role[],
      mfaEnabled: true,
      mfaVerified: true,
    };
    expect(await refusal(madeRefund(correction, {}, self))).toBe('own_record');
    // Nor does the database let them ask.
    const other = await paidOnline();
    const direct = db.transaction(async (tx) => {
      const [request] = await tx
        .insert(approvalRequest)
        .values({
          kind: 'adjustment',
          requiredApprovals: 1,
          requestedBy: other.who.actor.userId,
          reason,
        })
        .returning();
      await tx.insert(adjustment).values({
        reference: randomUUID(),
        kind: 'refund',
        paymentId: other.paid.id,
        amountMinor: 1n,
        currency: 'NGN',
        reason,
        evidence,
        approvalRequestId: request!.id,
      });
    });
    expect(await refusal(direct)).toContain('correct their own payment');
  });

  it('are refused twice: one at a time, one use of each reference, never more than was paid', async () => {
    const { paid } = await paidOnline();
    expect(await refusal(ask(paid.id, 'refund', { amount: typed(fee + 1n) }))).toBe('too_much');
    const tries = await Promise.all(
      Array.from({ length: 5 }, () => refusal(ask(paid.id, 'refund', { amount: '100' }))),
    );
    expect(tries.sort()).toEqual(['accepted', ...Array(4).fill('correction_open')]);
    const { rows } = await listCorrections(db, finance, { q: paid.reference, status: '', page: 1 });
    expect(rows).toHaveLength(1);
    const first = rows[0]!.reference;
    await decide(first);
    expect(await refusal(ask(paid.id, 'chargeback', { amount: '1' }))).toBe('correction_open');
    // Recorded once, also when pressed five times.
    const reference = outside();
    const records = await Promise.all(
      Array.from({ length: 5 }, () => refusal(madeRefund(first, { reference }))),
    );
    expect(records.sort()).toEqual(['accepted', ...Array(4).fill('not_open')]);
    expect(await moneyOf(paid.id)).toEqual([fee - 10_000n, 10_000n, 0n]);
    // The same outside reference again is a duplicate, for any payment and any kind.
    const next = await ask(paid.id, 'refund', { amount: '100' });
    await decide(next);
    expect(await refusal(madeRefund(next, { reference }))).toBe('reference_used');
    expect(await moneyOf(paid.id)).toEqual([fee - 10_000n, 10_000n, 0n]);
    const elsewhere = await paidOnline();
    const dispute = { amount: '1', reference, happenedOn: today };
    expect(await refusal(ask(elsewhere.paid.id, 'chargeback', dispute))).toBe('reference_used');
    await cancelRefund(db, finance, { correction: (await correctionBy(next)).id, reason });
    expect(await refusal(ask(paid.id, 'refund', { amount: typed(fee - 10_000n + 1n) }))).toBe(
      'too_much',
    );
    expect(await refusal(ask(paid.id, 'refund', { amount: typed(fee - 10_000n) }))).toBe(
      'accepted',
    );
  });

  it('need a real day, a reference and evidence', async () => {
    const { paid } = await paidOnline();
    for (const [more, problem] of [
      [{ amount: '' }, 'invalid_amount'],
      [{ amount: '1.001' }, 'invalid_amount'],
      [{ amount: '1', evidence: '' }, 'invalid_input'],
      [{ amount: '1', reason: 'no' }, 'invalid_input'],
      [{ amount: '1', file: randomUUID() }, 'invalid_file'],
    ] as const)
      expect(await refusal(ask(paid.id, 'refund', more)), JSON.stringify(more)).toBe(problem);
    const correction = await ask(paid.id, 'refund', { amount: '1' });
    await decide(correction);
    for (const [more, problem] of [
      [{ reference: '' }, 'invalid_input'],
      [{ evidence: '' }, 'invalid_input'],
      [{ happenedOn: day(1) }, 'invalid_day'],
      [{ happenedOn: day(-1) }, 'invalid_day'],
      [{ happenedOn: 'soon' }, 'invalid_day'],
    ] as const)
      expect(await refusal(madeRefund(correction, more)), JSON.stringify(more)).toBe(problem);
    expect((await correctionBy(correction)).state).toBe('approved');
  });

  it('that are refused, withdrawn or never made leave the money as it was', async () => {
    const { bill, paid } = await paidOnline();
    const refused = await ask(paid.id, 'refund', { amount: '1' });
    await decide(refused, 'returned');
    const withdrawn = await ask(paid.id, 'refund', { amount: '1' });
    const other = await as('finance_director');
    const id = { correction: (await correctionBy(withdrawn)).id };
    expect(await refusal(withdrawCorrection(db, other, id))).toBe('not_allowed');
    expect(await refusal(cancelRefund(db, finance, { ...id, reason }))).toBe('not_open');
    await withdrawCorrection(db, finance, id);
    const stopped = await ask(paid.id, 'refund', { amount: '1' });
    await decide(stopped);
    await cancelRefund(db, finance, { correction: (await correctionBy(stopped)).id, reason });
    expect(await refusal(madeRefund(stopped))).toBe('not_open');
    const { rows } = await listCorrections(db, finance, {
      q: paid.reference,
      status: 'Refused or stopped',
      page: 1,
    });
    expect(rows.map((row) => row.state)).toEqual(['cancelled', 'withdrawn', 'refused']);
    expect(await moneyOf(paid.id)).toEqual([fee, 0n, 0n]);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
  });

  it('of everything let the invoice be voided, and its history stays', async () => {
    const { who, bill, paid } = await paidOnline();
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe('has_money');
    await refund(paid.id, fee);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'due', balanceMinor: fee });
    await voidInvoice(db, finance, { invoice: bill.id, reason });
    const { entries } = (await getOwnHistory(db, who.actor))!;
    expect(entries.map((one) => one.kind)).toEqual([
      'invoice_voided',
      'refund',
      'receipt',
      'payment',
      'invoice_issued',
    ]);
  });
});

describe('chargebacks and reversals', () => {
  it('count once a second person approves: the bank has the money already', async () => {
    const { bill, paid } = await paidOnline();
    expect(await refusal(ask(paid.id, 'chargeback', { amount: '100' }))).toBe('invalid_input');
    const correction = await ask(paid.id, 'chargeback', {
      amount: typed(fee),
      reference: outside(),
      happenedOn: today,
    });
    expect(correction).toMatch(/^CHB-/);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
    await decide(correction);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'due', balanceMinor: fee });
    expect(await moneyOf(paid.id)).toEqual([0n, fee, 0n]);
  });

  it('take a wrongly applied payment off the invoice and keep all of it as credit', async () => {
    const { bill, paid } = await paidOnline();
    // Any amount given is ignored: a reversal is always the whole of it.
    const correction = await ask(paid.id, 'reversal', { amount: '1' });
    expect(await correctionBy(correction)).toMatchObject({ amountMinor: fee, state: 'waiting' });
    await decide(correction);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'due', balanceMinor: fee });
    expect(await moneyOf(paid.id)).toEqual([0n, 0n, fee]);
    expect(await refusal(ask(paid.id, 'reversal'))).toBe('not_open');
    // A check that runs again does not put it back.
    await checkPayment(db, gateway, paid.attemptId!);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'due' });
  });

  it('work for a bank transfer, and a transfer for two invoices waits for a rule', async () => {
    const { who, bill } = await owes();
    const paid = await payInvoice(finance.userId, bill.id, 100_000n);
    await refund(paid.id, 30_000n);
    expect(await billOf(bill.reference)).toMatchObject({ balanceMinor: 80_050n });
    const second = await workshopInvoice(finance, rule, who.id);
    // Put back as credit, and then shared between two invoices, as an approved match will do (P20).
    const shared = await payInvoice(finance.userId, bill.id, 60_000n);
    await decide(await ask(shared.id, 'reversal'));
    await db.insert(allocation).values([
      { paymentId: shared.id, invoiceId: bill.id, amountMinor: 20_000n, currency: 'NGN' },
      { paymentId: shared.id, invoiceId: second.id, amountMinor: 30_000n, currency: 'NGN' },
    ]);
    expect(await refusal(ask(shared.id, 'refund', { amount: '100.01' }))).toBe('several_invoices');
    await refund(shared.id, 10_000n);
    expect(await moneyOf(shared.id)).toEqual([50_000n, 10_000n, 0n]);
    await decide(await ask(shared.id, 'reversal'));
    expect(await moneyOf(shared.id)).toEqual([0n, 10_000n, 50_000n]);
    expect(await billOf(second.reference)).toMatchObject({ balanceMinor: fee });
  });
});

describe('money that does not agree', () => {
  it('is never matched, and closes only when two people agree on what became of it', async () => {
    const { who, bill } = await owes();
    const reference = await online(who, bill.id, 'wrong_amount');
    const { id } = await attemptOf(reference);
    expect(await getException(db, finance, id)).toMatchObject({
      why: 'mismatched',
      expectedMinor: fee,
      actualMinor: fee + 1n,
      waiting: false,
    });
    expect(await refusal(recordHeld(db, finance, { attempt: id, reason }))).toBe('not_open');
    const close = (more: object = {}, actor = finance) =>
      requestClosure(db, actor, { id, finding: 'returned', reason, evidence, ...more });
    expect(await refusal(close())).toBe('invalid_input'); // no reference
    await close({ reference: outside() });
    expect(await refusal(close({ reference: outside() }))).toBe('not_open');
    const waiting = async () =>
      (await listWaitingClosures(db, president)).find((one) => one.attemptId === id);
    const choose = async (decision: string, actor = president) =>
      decideClosure(db, actor, { closure: (await waiting())!.id, decision, reason });
    expect(await refusal(choose('approved', finance))).toBe('not_allowed');
    await choose('returned');
    expect(await getException(db, finance, id)).toMatchObject({ waiting: false });
    await close({ reference: outside() });
    await withdrawClosure(db, finance, { closure: (await waiting())!.id });
    // The invoice stays blocked while nobody has decided.
    expect(await refusal(startPayment(db, gateway, who.actor, { invoice: bill.id }))).toBe(
      'payment_waiting',
    );
    await close({ reference: outside() });
    await choose('approved');
    expect(await getException(db, finance, id)).toBeNull();
    expect(await db.$count(payment, eq(payment.attemptId, id))).toBe(0);
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'due', balanceMinor: fee });
    // The member can pay again.
    await online(who, bill.id, 'succeeded');
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
  });

  const notice = async (kind: string, reference: string) => {
    const [row] = await db
      .insert(providerEvent)
      .values({ provider: 'mock', eventKey: randomUUID(), kind, providerReference: reference })
      .returning();
    return row!.id;
  };
  const outcomeOf = async (id: string) =>
    (await db.select().from(providerEvent).where(eq(providerEvent.id, id)))[0]!;

  it('as a notice about an unknown reference closes in the same way', async () => {
    const id = await notice('charge.success', `PAY-${randomUUID()}`);
    expect(await processNotice(db, gateway, id)).toBe('held');
    await requestClosure(db, finance, { id, finding: 'not_ours', reason, evidence });
    const one = (await listWaitingClosures(db, president)).find((row) => row.noticeId === id)!;
    expect(one).toMatchObject({ mayDecide: true, about: { why: 'unknown_reference' } });
    await decideClosure(db, president, { closure: one.id, decision: 'approved', reason });
    expect(await outcomeOf(id)).toMatchObject({
      outcome: 'resolved',
      holdReason: 'unknown_reference',
    });
    expect(await processNotice(db, gateway, id)).toBe('resolved');
  });

  it('as a refund notice waits for the correction it announces, and posts nothing itself', async () => {
    const { bill, reference, paid } = await paidOnline();
    const early = await notice('refund.pending', reference);
    expect(await processNotice(db, gateway, early)).toBe('held');
    expect(await billOf(bill.reference)).toMatchObject({ billing: 'paid' });
    expect(await refusal(resolveNotice(db, finance, { id: early, reason }))).toBe('not_open');
    await refund(paid.id, 100n);
    expect(await outcomeOf(early)).toMatchObject({ outcome: 'resolved', holdReason: 'correction' });
    // One that comes afterwards still needs a look, but no second person.
    const late = await notice('refund.processed', reference);
    expect(await processNotice(db, gateway, late)).toBe('held');
    expect(await getException(db, finance, late)).toMatchObject({ answered: true });
    await resolveNotice(db, finance, { id: late, reason });
    expect(await outcomeOf(late)).toMatchObject({ outcome: 'resolved' });
    expect(await moneyOf(paid.id)).toEqual([fee - 100n, 100n, 0n]);
  });

  it('cannot be marked as dealt with directly in the database', async () => {
    const id = await notice('charge.success', `PAY-${randomUUID()}`);
    await processNotice(db, gateway, id);
    const direct = db
      .update(providerEvent)
      .set({ outcome: 'resolved' })
      .where(eq(providerEvent.id, id));
    expect(await refusal(direct)).toContain('only by an approved correction or closure');
  });
});

describe('the sums', () => {
  /** Repeatable pseudo-random numbers, so that a failure can be repeated. */
  const numbers = (seed: number) => (below: bigint) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return BigInt(seed) % below;
  };
  it.each([1, 2, 3, 4, 5, 6])('agree to the kobo after every step of story %i', async (seed) => {
    const random = numbers(seed * 7919);
    const { who, bill } = await owes();
    const cut = 1n + random(fee - 1n);
    await arrange(bill.id, cut, fee - cut);
    // A plain model beside the portal: for each payment what is applied, returned and left as credit.
    const model = new Map<string, { applied: bigint; back: bigint; credit: bigint }>();
    const check = async () => {
      const applied = [...model.values()].reduce((sum, one) => sum + one.applied, 0n);
      expect(await billOf(bill.reference)).toMatchObject({
        allocatedMinor: applied,
        balanceMinor: fee - applied,
      });
      for (const [id, one] of model)
        expect(await moneyOf(id)).toEqual([one.applied, one.back, one.credit]);
      const [sums] = (await getAccount(db, finance, who.id))!.sums;
      expect(sums!.receivedMinor).toBe(
        sums!.appliedMinor + sums!.creditMinor + sums!.returnedMinor,
      );
      expect(sums!.balanceMinor).toBe(sums!.invoicedMinor - sums!.settledMinor);
    };
    for (let step = 0; step < 8; step += 1) {
      const balance = (await billOf(bill.reference)).balanceMinor!;
      const known = [...model.keys()];
      const some = known[Number(random(BigInt(known.length || 1)))];
      const one = some ? model.get(some)! : undefined;
      const what = random(4n);
      if (balance > 0n && (what === 0n || !one)) {
        const paid = await paymentBy(
          await online(who, bill.id, 'succeeded', random(2n) ? { part: 'next' } : {}),
        );
        model.set(paid.id, { applied: paid.amountMinor, back: 0n, credit: 0n });
      } else if (one && what === 1n && one.applied > 0n) {
        await decide(await ask(some!, 'reversal'));
        one.credit += one.applied;
        one.applied = 0n;
      } else if (one && one.applied + one.credit > 0n) {
        const amount = 1n + random(one.applied + one.credit);
        if (what === 2n) await refund(some!, amount);
        else
          await decide(
            await ask(some!, 'chargeback', {
              amount: typed(amount),
              reference: outside(),
              happenedOn: today,
            }),
          );
        const fromCredit = amount < one.credit ? amount : one.credit;
        one.credit -= fromCredit;
        one.applied -= amount - fromCredit;
        one.back += amount;
      }
      await check();
    }
  });
});

describe('who may see and do what', () => {
  it('is only Finance and the approver, for every function', async () => {
    const { bill, paid, reference } = await paidOnline();
    const correction = (await correctionBy(await ask(paid.id, 'refund', { amount: '1' }))).id;
    const page = { q: '', status: '', page: 1 };
    const id = randomUUID();
    const wants: [string, Role, (actor: Actor) => Promise<unknown>][] = [
      ['list accounts', 'finance_director', (a) => listAccounts(db, a, page)],
      ['an account', 'finance_director', (a) => getAccount(db, a, id)],
      ['a payment', 'finance_director', (a) => getRecordedPayment(db, a, reference)],
      ['corrections', 'finance_director', (a) => listCorrections(db, a, page)],
      ['a correction', 'finance_director', (a) => getCorrection(db, a, 'REF-000001')],
      ['exceptions', 'finance_director', (a) => listExceptions(db, a, page)],
      ['an exception', 'finance_director', (a) => getException(db, a, id)],
      ['plans', 'finance_director', (a) => listPlans(db, a, bill.id)],
      ['ask', 'finance_director', (a) => ask(id, 'refund', { amount: '1' }, a)],
      ['withdraw', 'finance_director', (a) => withdrawCorrection(db, a, { correction: id })],
      ['refund made', 'finance_director', (a) => recordRefund(db, a, { correction })],
      ['cancel', 'finance_director', (a) => cancelRefund(db, a, { correction: id, reason })],
      ['record held', 'finance_director', (a) => recordHeld(db, a, { attempt: id, reason })],
      ['close', 'finance_director', (a) => requestClosure(db, a, { id })],
      ['withdraw closing', 'finance_director', (a) => withdrawClosure(db, a, { closure: id })],
      ['resolve', 'finance_director', (a) => resolveNotice(db, a, { id, reason })],
      ['plan', 'finance_director', (a) => requestPlan(db, a, { invoice: id })],
      ['withdraw plan', 'finance_director', (a) => withdrawPlan(db, a, { plan: id })],
      ['end plan', 'finance_director', (a) => endPlan(db, a, { plan: id, reason })],
      ['waiting corrections', 'president', (a) => listWaitingCorrections(db, a)],
      ['waiting closures', 'president', (a) => listWaitingClosures(db, a)],
      ['waiting plans', 'president', (a) => listWaitingPlans(db, a)],
      ['decide', 'president', (a) => decideCorrection(db, a, { correction })],
      ['decide closing', 'president', (a) => decideClosure(db, a, { closure: id })],
      ['decide plan', 'president', (a) => decidePlan(db, a, { plan: id })],
    ];
    for (const [name, allowed, work] of wants)
      for (const role of roles) {
        const answer = await refusal(work(actorWith([role])));
        if (role === allowed) expect(answer, `${role} ${name}`).not.toBe('not_allowed');
        else expect(answer, `${role} ${name}`).toBe('not_allowed');
      }
    // Without the second step of signing in, a role does not count.
    const weak = actorWith(['finance_director'], { mfaVerified: false });
    expect(await refusal(listAccounts(db, weak, page))).toBe('not_allowed');
  });

  it('shows a person only their own history, and nothing once suspended', async () => {
    const { who, bill } = await paidOnline();
    const other = await memberPerson();
    expect((await getOwnHistory(db, other.actor))!.entries).toEqual([]);
    expect((await getOwnHistory(db, who.actor))!.entries[0]!.invoice).toBe(bill.reference);
    const suspended = await memberPerson('suspended');
    expect(await getOwnHistory(db, suspended.actor)).toBeNull();
  });

  it('is nobody while the setting is closed, and what exists stays readable', async () => {
    const { bill, who, paid } = await paidOnline();
    const correction = await ask(paid.id, 'refund', { amount: '1' });
    const { id } = await correctionBy(correction);
    await decide(correction);
    const unpaid = await owes();
    await arrange(unpaid.bill.id, 50_000n, 100_050n);
    settings.current = { ...settings.current, CORRECTIONS_MODE: 'closed' };
    for (const work of [
      () => ask(paid.id, 'refund', { amount: '1' }),
      () => madeRefund(correction),
      () => decideCorrection(db, president, { correction: id, decision: 'approved', reason }),
      () => recordHeld(db, finance, { attempt: paid.attemptId!, reason }),
      () => requestClosure(db, finance, { id: randomUUID() }),
      () => requestPlan(db, finance, { invoice: bill.id }),
    ])
      expect(await refusal(work())).toBe('corrections_closed');
    expect(
      await refusal(
        startPayment(db, gateway, unpaid.who.actor, { invoice: unpaid.bill.id, part: 'next' }),
      ),
    ).toBe('not_open');
    expect((await getOwnHistory(db, who.actor))!.entries.length).toBe(3);
    expect(await getAccount(db, finance, who.id)).not.toBeNull();
  });

  it('opens an evidence file to Finance and the approver, and to nobody else', async () => {
    const { paid, who } = await paidOnline();
    const file = { id: await newFile(finance.userId, 'clean', 'finance_evidence') };
    const other = await as('finance_director');
    expect(await refusal(ask(paid.id, 'refund', { amount: '1', file: file.id }, other))).toBe(
      'invalid_file',
    );
    const correction = await ask(paid.id, 'refund', { amount: '1', file: file.id });
    expect((await correctionBy(correction)).file).toMatchObject({ id: file.id, ready: true });
    for (const role of roles) {
      const { decision } = await decideFile(db, actorWith([role]), file.id);
      expect(decision === 'allowed', role).toBe(
        role === 'finance_director' || role === 'president',
      );
    }
    expect((await decideFile(db, who.actor, file.id)).decision).toBe('denied');
    const next = await paidOnline();
    expect(await refusal(ask(next.paid.id, 'refund', { amount: '1', file: file.id }))).toBe(
      'invalid_file',
    );
  });
});

describe('the database itself', () => {
  it('keeps every record, and refuses a correction that is only half done', async () => {
    const { paid } = await paidOnline();
    const reference = await refund(paid.id, 100n);
    const row = (await correctionBy(reference)).id;
    for (const statement of [
      `delete from adjustment where id = '${row}'`,
      `update adjustment set amount_minor = 1 where id = '${row}'`,
      `update adjustment set posted_at = now() + interval '1 day' where id = '${row}'`,
      `update adjustment set external_reference = 'OTHER' where id = '${row}'`,
      `update payment set amount_minor = 1 where id = '${paid.id}'`,
      `delete from allocation where payment_id = '${paid.id}'`,
      `update instalment set amount_minor = 1`,
      `delete from instalment_plan`,
      `delete from exception_closure`,
      `truncate membership_review`,
    ])
      expect(await refusal(owner.query(statement)), statement).not.toBe('accepted');

    // Approved, and then posted by hand without taking the money off the invoice.
    const other = await paidOnline();
    const half = await ask(other.paid.id, 'reversal');
    const [asked] = await db.select().from(adjustment).where(eq(adjustment.reference, half));
    await db.insert(approvalDecision).values({
      requestId: asked!.approvalRequestId,
      decidedBy: president.userId,
      actingRole: 'president',
      decision: 'approved',
      reason,
    });
    const post = db
      .update(adjustment)
      .set({ postedAt: new Date(), postedBy: finance.userId })
      .where(eq(adjustment.id, asked!.id));
    expect(await refusal(post)).toContain('whole amount off the invoice');
  });
});

describe('no money leaves the portal', () => {
  it('because no provider call exists that could send any', async () => {
    const files = (await readdir('src', { recursive: true }))
      .filter((name) => /\.(ts|tsx)$/.test(name))
      .map((name) => path.join('src', name));
    expect(files.length).toBeGreaterThan(100);
    const texts = await Promise.all(files.map((file) => readFile(file, 'utf8')));
    for (const [at, file] of files.entries()) {
      const text = texts[at]!;
      expect(text, file).not.toMatch(/api\.paystack|\/refund\b['"`]|\/transfer\b['"`]|startRefund/);
    }
    // What a provider can be asked: to open a checkout, and what became of it.
    expect(Object.getOwnPropertyNames(MockPaymentGateway.prototype).sort()).toEqual([
      'constructor',
      'file',
      'read',
      'settle',
      'startCheckout',
      'verify',
    ]);
  });
});
