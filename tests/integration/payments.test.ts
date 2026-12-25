import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addFee,
  attemptFilters,
  attemptPageSize,
  checkOwnPayment,
  checkPayment,
  checkPayments,
  countAttemptsToCheck,
  createSchedule,
  decideSchedule,
  getAttempt,
  getInvoice,
  getOwnPayment,
  getSchedule,
  issueInvoice,
  listAttempts,
  listOwnInvoices,
  listOwnPayments,
  MockPaymentGateway,
  previewInvoice,
  startPayment,
  submitSchedule,
  voidInvoice,
  type CheckoutRequest,
  type PaymentGateway,
  type VerifiedTransaction,
} from '@/modules/finance';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  allocation,
  auditEvent,
  chapterStatusChange,
  feeRule,
  invoice,
  member,
  membershipTerm,
  payer,
  payment,
  paymentAttempt,
  user,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { payInvoice } from './payments';
import { createPerson } from './people';

// Every price, person and payment here is invented. No provider is contacted and no money moves.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const reason = 'A good reason';
const tag = () => randomUUID().slice(0, 8).toUpperCase();
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );

let root: string;
let gateway: MockPaymentGateway;
let finance: Actor;
let rule: string;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'icf-pay-'));
  gateway = new MockPaymentGateway(root);
  await owner.connect();
  finance = await as('finance_director');
  const president = await as('president');
  const schedule = await createSchedule(db, finance, {
    name: `Invented ${tag()}`,
    effectiveFrom: day(0),
    dueDays: '14',
  });
  await addFee(db, finance, {
    schedule,
    code: tag(),
    purpose: 'other',
    description: 'Invented workshop',
    amount: '1500.50',
  });
  await submitSchedule(db, finance, { schedule, reason });
  await decideSchedule(db, president, {
    schedule,
    request: (await getSchedule(db, president, schedule))!.requestId,
    decision: 'approved',
    reason,
  });
  rule = (await db.select().from(feeRule).where(eq(feeRule.scheduleId, schedule)))[0]!.id;
});
beforeEach(() => {
  settings.current = { INVOICES_MODE: 'open', PAYMENTS_MODE: 'mock' };
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
  await rm(root, { recursive: true, force: true });
});

async function person(status: 'active' | 'lapsed' | 'suspended' = 'active') {
  const actor = await as('member');
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()} Example`, chapterId: `T-${tag()}`, userId: actor.userId })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  return { actor, id: row!.id, name: row!.fullName };
}
type Person = Awaited<ReturnType<typeof person>>;
async function billFor(who: Person, more: object = {}) {
  const input = { member: who.id, kind: 'other', lines: [{ rule, quantity: 1 }], ...more };
  const { token } = await previewInvoice(db, finance, input);
  const reference = await issueInvoice(db, finance, { ...input, token });
  return (await db.select().from(invoice).where(eq(invoice.reference, reference)))[0]!;
}
async function setUp(more: object = {}) {
  const who = await person();
  return { who, bill: await billFor(who, more) };
}
const start = (who: Person, bill: { id: string }, more: object = {}, using = gateway) =>
  startPayment(db, using as PaymentGateway, who.actor, { invoice: bill.id, ...more });
const attemptOf = async (reference: string) =>
  (
    await db.select().from(paymentAttempt).where(eq(paymentAttempt.providerReference, reference))
  )[0]!;
const attemptsOn = (bill: { id: string }) =>
  db.select().from(paymentAttempt).where(eq(paymentAttempt.invoiceId, bill.id));
const check = async (reference: string, using: PaymentGateway = gateway) =>
  checkPayment(db, using, (await attemptOf(reference)).id);
const actionsOn = async (reference: string) =>
  (
    await db
      .select()
      .from(auditEvent)
      .where(eq(auditEvent.targetId, (await attemptOf(reference)).id))
      .orderBy(auditEvent.id)
  ).map((row) => row.action);
/** Only the owner of the test database can move the times of an attempt. */
async function timePasses(reference: string, hours: number) {
  await owner.query('begin');
  await owner.query('alter table payment_attempt disable trigger user');
  await owner.query(
    `update payment_attempt set created_at = created_at - $2 * interval '1 hour',
       expires_at = expires_at - $2 * interval '1 hour', checked_at = checked_at - $2 * interval '1 hour'
     where provider_reference = $1`,
    [reference, hours],
  );
  await owner.query('alter table payment_attempt enable trigger user');
  await owner.query('commit');
}
/** A provider whose behaviour a test chooses. */
function pretend(more: Partial<PaymentGateway>) {
  const asked: CheckoutRequest[] = [];
  return {
    asked,
    name: 'mock',
    startCheckout: async (request: CheckoutRequest) => {
      asked.push(request);
      return { checkoutUrl: `https://pay.example.test/${request.reference}` };
    },
    verify: async () => null,
    ...more,
  };
}
const untouched = async (who: Person, bill: { id: string; reference: string }) => {
  const view = (await getInvoice(db, finance, bill.reference))!;
  expect(view).toMatchObject({ billing: 'due', allocatedMinor: 0n });
  expect(await db.$count(allocation, eq(allocation.invoiceId, bill.id))).toBe(0);
  expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, who.id))).toBe(0);
};

describe('starting a payment', () => {
  it('fixes the amount, purpose and people on the server, and tells the provider little', async () => {
    const { who, bill } = await setUp();
    const using = pretend({});
    const reference = await startPayment(db, using, who.actor, {
      invoice: bill.id,
      amount: '1',
      amountMinor: 1,
      currency: 'USD',
      reference: 'PAY-CHOSEN-BY-BROWSER',
      purpose: 'Mine',
    });
    const [account] = await db.select().from(user).where(eq(user.id, who.actor.userId));
    expect(using.asked).toEqual([
      {
        reference,
        amount: { amountMinor: 150_050n, currency: 'NGN' },
        payerEmail: account!.email,
        returnUrl: `${new URL(process.env.APP_URL!).origin}/payment?attempt=${reference}&returned=1`,
      },
    ]);
    expect(reference).toMatch(/^PAY-[0-9A-F]{24}$/);
    expect(await attemptOf(reference)).toMatchObject({
      invoiceId: bill.id,
      status: 'pending',
      amountMinor: 150_050n,
      currency: 'NGN',
      startedBy: who.actor.userId,
      payerId: null,
      payerName: who.name,
      beneficiaryName: who.name,
      purpose: 'Invented workshop',
      checkoutUrl: `https://pay.example.test/${reference}`,
      reportedMinor: null,
    });
    expect(await actionsOn(reference)).toEqual(['payment.started']);
    await untouched(who, bill);
  });

  it('keeps the payer apart from the beneficiary', async () => {
    const { who, bill } = await setUp();
    const using = pretend({});
    const company = { payerKind: 'organisation', payerName: 'Example Ltd' };
    for (const wrong of [
      company,
      { ...company, payerEmail: 'not an email' },
      { payerKind: 'person', payerName: 'A', payerEmail: 'a@example.test' },
      { payerKind: 'someone' },
    ])
      expect(
        await refusal(startPayment(db, using, who.actor, { invoice: bill.id, ...wrong })),
      ).toBe('invalid_input');
    expect(using.asked).toEqual([]);

    const payerEmail = `${tag()}@example.test`;
    const reference = await startPayment(db, using, who.actor, {
      invoice: bill.id,
      ...company,
      payerEmail,
    });
    expect(using.asked[0]!.payerEmail).toBe(payerEmail);
    const row = await attemptOf(reference);
    expect(row).toMatchObject({ payerName: 'Example Ltd', beneficiaryName: who.name });
    const [paidBy] = await db.select().from(payer).where(eq(payer.id, row.payerId!));
    expect(paidBy).toMatchObject({ kind: 'organisation', name: 'Example Ltd', memberId: null });
    // The invoice still belongs to the member, and it still names the payer it was issued to.
    expect((await getInvoice(db, finance, bill.reference))!).toMatchObject({
      beneficiary: who.name,
      payer: who.name,
    });
  });

  it('gives one attempt and one checkout for many presses at once', async () => {
    const { who, bill } = await setUp();
    const using = pretend({});
    const references = await Promise.all(
      Array.from({ length: 8 }, () => startPayment(db, using, who.actor, { invoice: bill.id })),
    );
    expect(new Set(references).size).toBe(1);
    expect(using.asked).toHaveLength(1);
    expect(await attemptsOn(bill)).toHaveLength(1);
    expect(await start(who, bill)).toBe(references[0]);
  });

  it('gives every attempt its own reference', async () => {
    const { who, bill } = await setUp();
    const references = new Set<string>();
    for (let count = 0; count < 3; count += 1) {
      const reference = await start(who, bill);
      references.add(reference);
      await gateway.settle(reference, 'failed');
      expect(await check(reference)).toBe('failed');
    }
    expect(references.size).toBe(3);
  });

  it('is only for the person the invoice is for, and only for what is still owed', async () => {
    const { who, bill } = await setUp();
    const other = await person();
    expect(await refusal(start(other, bill))).toBe('not_found');
    expect(await refusal(start(who, { id: randomUUID() }))).toBe('not_found');
    expect(await refusal(start(who, { id: 'x' }))).toBe('invalid_input');
    for (const role of roles) {
      const result = await refusal(
        startPayment(db, gateway, actorWith([role], { userId: 'nobody' }), { invoice: bill.id }),
      );
      expect(result, role).toBe('not_allowed');
    }
    const ended = await person('suspended');
    expect(await refusal(start(ended, bill))).toBe('not_allowed');

    await payInvoice(finance.userId, bill.id, 50n);
    const reference = await start(who, bill);
    expect((await attemptOf(reference)).amountMinor).toBe(150_000n);
    const paid = await billFor(who);
    await payInvoice(finance.userId, paid.id, paid.totalMinor);
    expect(await refusal(start(who, paid))).toBe('not_open');
    const gone = await billFor(who);
    await voidInvoice(db, finance, { invoice: gone.id, reason });
    expect(await refusal(start(who, gone))).toBe('not_open');
  });

  it.each<[string, Partial<Env>]>([
    ['switched off', { PAYMENTS_MODE: 'disabled' }],
    ['set to test keys', { PAYMENTS_MODE: 'test' }],
    ['set to live', { PAYMENTS_MODE: 'live' }],
    ['open while invoices are closed', { INVOICES_MODE: 'closed' }],
  ])('is refused while payments are %s', async (_what, mode) => {
    const { who, bill } = await setUp();
    settings.current = { ...settings.current, ...mode };
    expect(await refusal(start(who, bill))).toBe('payments_closed');
    expect(await attemptsOn(bill)).toEqual([]);
  });
});

describe('the answer of the provider', () => {
  it('is the only thing that confirms an attempt, and it still changes no balance', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    // Coming back proves nothing: the provider still says that it is waiting.
    expect(await checkOwnPayment(db, gateway, who.actor, reference)).toBe('pending');
    await gateway.settle(reference, 'succeeded');
    expect(await check(reference)).toBe('verified');
    expect(await attemptOf(reference)).toMatchObject({
      reportedMinor: 150_050n,
      reportedCurrency: 'NGN',
      late: false,
    });
    await untouched(who, bill);
    expect(await db.$count(payment, eq(payment.externalReference, reference))).toBe(0);
    // Nobody can pay a second time while the first is not recorded.
    expect(await refusal(start(who, bill))).toBe('payment_waiting');
    expect((await listOwnPayments(db, who.actor)).map((row) => row.reference)).toEqual([reference]);
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe(
      'payment_waiting',
    );
  });

  it.each([
    ['wrong_amount', 150_051n, 'NGN'],
    ['wrong_currency', 150_050n, 'USD'],
  ] as const)('holds a payment with %s for Finance', async (outcome, reported, currency) => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    await gateway.settle(reference, outcome);
    const before = await countAttemptsToCheck(db, finance);
    expect(await check(reference)).toBe('mismatched');
    expect(await countAttemptsToCheck(db, finance)).toBe(before + 1);
    expect(await getAttempt(db, finance, reference)).toMatchObject({
      status: 'mismatched',
      amountMinor: 150_050n,
      reportedMinor: reported,
      reportedCurrency: currency,
    });
    expect(await refusal(start(who, bill))).toBe('payment_waiting');
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe(
      'payment_waiting',
    );
    // A later, better answer does not undo the hold.
    await gateway.settle(reference, 'succeeded');
    expect(await check(reference)).toBe('mismatched');
    await untouched(who, bill);
  });

  it('is recorded once when many checks run together', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    await gateway.settle(reference, 'succeeded');
    const answers = await Promise.all(Array.from({ length: 8 }, () => check(reference)));
    expect(new Set(answers)).toEqual(new Set(['verified']));
    expect(await actionsOn(reference)).toEqual(['payment.started', 'payment.verified']);
  });

  it('lets a person try again after a failure, and flags a failure that turns out paid', async () => {
    const { who, bill } = await setUp();
    const first = await start(who, bill);
    await gateway.settle(first, 'failed');
    expect(await check(first)).toBe('failed');
    const second = await start(who, bill);
    expect(second).not.toBe(first);
    await gateway.settle(first, 'succeeded');
    expect(await check(first)).toBe('verified');
    expect(await getAttempt(db, finance, first)).toMatchObject({ late: true });
    const list = await listAttempts(db, finance, { q: first, status: 'Needs checking', page: 1 });
    expect(list.rows.map((row) => row.reference)).toEqual([first]);
  });

  it('about another reference counts as no answer', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    const other: VerifiedTransaction = {
      reference: 'PAY-SOMETHING-ELSE',
      status: 'succeeded',
      amount: { amountMinor: 150_050n, currency: 'NGN' },
    };
    expect(await check(reference, pretend({ verify: async () => other }))).toBeNull();
    expect((await attemptOf(reference)).status).toBe('pending');
    expect(await check(reference, pretend({ name: 'another_provider' }))).toBeNull();
  });
});

describe('when time runs out or the provider is silent', () => {
  const silent = pretend({
    startCheckout: async () => {
      throw new Error('socket closed');
    },
    verify: async () => {
      throw new Error('socket closed');
    },
  });

  it('expires only after a last check, and still notices a late payment', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    await timePasses(reference, 1);
    // No answer: it may have been paid, so it stays open and no second one can start.
    expect(await check(reference, silent)).toBeNull();
    expect((await attemptOf(reference)).status).toBe('pending');
    expect(await startPayment(db, silent, who.actor, { invoice: bill.id })).toBe(reference);

    const next = await start(who, bill);
    expect(next).not.toBe(reference);
    expect((await attemptOf(reference)).status).toBe('expired');
    await gateway.settle(reference, 'succeeded');
    await timePasses(reference, 2);
    await checkPayments(db, gateway);
    expect(await attemptOf(reference)).toMatchObject({ status: 'verified', late: true });
    expect(await actionsOn(reference)).toEqual([
      'payment.started',
      'payment.expired',
      'payment.verified',
    ]);
  });

  it('counts a payment made just before the end, not as expired', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    await gateway.settle(reference, 'succeeded');
    await timePasses(reference, 1);
    expect(await refusal(start(who, bill))).toBe('payment_waiting');
    expect(await attemptOf(reference)).toMatchObject({ status: 'verified', late: false });
  });

  it('checks a reference before giving up on a checkout that never answered', async () => {
    const { who, bill } = await setUp();
    const reference = await startPayment(db, silent, who.actor, { invoice: bill.id });
    expect(await attemptOf(reference)).toMatchObject({ status: 'started', checkoutUrl: null });
    expect(await start(who, bill)).toBe(reference);
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe(
      'payment_waiting',
    );
    // The provider never heard of it, but our own call may still be on its way.
    expect(await check(reference)).toBe('started');
    await timePasses(reference, 0.05);
    expect(await check(reference)).toBe('failed');
    expect(await start(who, bill)).not.toBe(reference);
  });

  it('notices a payment even when the checkout address was lost', async () => {
    const { who, bill } = await setUp();
    const lost = pretend({
      startCheckout: async (request) => {
        await gateway.startCheckout(request);
        throw new Error('socket closed');
      },
    });
    const reference = await startPayment(db, lost, who.actor, { invoice: bill.id });
    await gateway.settle(reference, 'succeeded');
    expect(await check(reference)).toBe('verified');
  });

  it('ends an attempt that the provider refused, and never sends anyone to an unsafe page', async () => {
    const { who, bill } = await setUp();
    // A path is not a valid email, so the shared check refuses before anything is opened.
    await db
      .update(user)
      .set({ email: `${tag()} not an address` })
      .where(eq(user.id, who.actor.userId));
    expect((await attemptOf(await start(who, bill))).status).toBe('failed');

    const unsafe = pretend({ startCheckout: async () => ({ checkoutUrl: 'http://evil.example' }) });
    const reference = await startPayment(db, unsafe, who.actor, { invoice: bill.id });
    expect(await attemptOf(reference)).toMatchObject({ status: 'started', checkoutUrl: null });
  });

  it('leaves the worker after three silent answers', async () => {
    for (let count = 0; count < 4; count += 1) {
      const { who, bill } = await setUp();
      await start(who, bill);
    }
    let asked = 0;
    const quiet = pretend({
      verify: async () => {
        asked += 1;
        throw new Error('socket closed');
      },
    });
    expect(await checkPayments(db, quiet)).toBe(0);
    expect(asked).toBe(3);
  });

  it('stops watching after three days', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    await timePasses(reference, 1);
    expect(await check(reference)).toBe('expired');
    await gateway.settle(reference, 'succeeded');
    await timePasses(reference, 73);
    await checkPayments(db, gateway);
    expect((await attemptOf(reference)).status).toBe('expired');
  });
});

describe('who sees an attempt', () => {
  it('is its owner, and Finance without being able to change it', async () => {
    const { who, bill } = await setUp();
    const reference = await start(who, bill);
    expect(await getOwnPayment(db, who.actor, reference)).toMatchObject({
      invoice: bill.reference,
      status: 'pending',
    });
    const other = await person();
    expect(await getOwnPayment(db, other.actor, reference)).toBeNull();
    expect(await listOwnPayments(db, other.actor)).toEqual([]);
    expect(await refusal(checkOwnPayment(db, gateway, other.actor, reference))).toBe('not_found');
    for (const role of roles) {
      const actor = actorWith([role], { userId: 'nobody' });
      const wanted = role === 'finance_director' ? 'accepted' : 'not_allowed';
      expect(await refusal(getAttempt(db, actor, reference)), role).toBe(wanted);
      expect(await refusal(listAttempts(db, actor, { q: '', status: '', page: 1 })), role).toBe(
        wanted,
      );
      expect(await refusal(countAttemptsToCheck(db, actor)), role).toBe(wanted);
    }
    for (const status of ['', ...attemptFilters]) {
      const found = await listAttempts(db, finance, { q: who.name, status, page: 1 });
      expect(found.total, status).toBe(status === '' || status === 'In progress' ? 1 : 0);
    }
    // The checkout address lets anyone pay in the person's name, so staff do not get it.
    expect(
      JSON.stringify(await getAttempt(db, finance, reference), (_, value) => String(value)),
    ).not.toContain('/payment/practice');
    expect((await listOwnInvoices(db, who.actor))!).toHaveLength(1);
  });
});

describe('the list for Finance', () => {
  it('counts every attempt, not only those on the page', async () => {
    const { who, bill } = await setUp();
    for (let count = 0; count < attemptPageSize + 1; count += 1) {
      const reference = await start(who, bill);
      await gateway.settle(reference, 'failed');
      await check(reference);
    }
    const page = (number: number) =>
      listAttempts(db, finance, { q: who.name, status: '', page: number });
    const [first, second] = [await page(1), await page(2)];
    expect([first.total, first.rows.length]).toEqual([attemptPageSize + 1, attemptPageSize]);
    expect([second.total, second.rows.length]).toEqual([attemptPageSize + 1, 1]);
  });
});

describe('the database itself', () => {
  const insert = async (more: Partial<typeof paymentAttempt.$inferInsert> = {}) => {
    const { who, bill } = await setUp();
    return db
      .insert(paymentAttempt)
      .values({
        invoiceId: bill.id,
        provider: 'mock',
        providerReference: `PAY-${tag()}`,
        amountMinor: 100n,
        currency: 'NGN',
        startedBy: who.actor.userId,
        payerName: 'T',
        beneficiaryName: 'T',
        purpose: 'T',
        expiresAt: new Date(),
        ...more,
      })
      .returning();
  };
  it('refuses an attempt that begins confirmed, is incomplete or asks for too much', async () => {
    expect(await refusal(insert())).toBe('accepted');
    for (const more of [
      { status: 'verified', reportedMinor: 100n, reportedCurrency: 'NGN', settledAt: new Date() },
      { status: 'pending' },
      { late: true },
    ] as const)
      expect(await refusal(insert(more))).toContain('starts without an answer');
    for (const more of [
      { startedBy: null },
      { payerName: null },
      { beneficiaryName: null },
      { purpose: null },
      { expiresAt: null },
    ])
      expect(await refusal(insert(more))).toContain('needs a person');
    expect(await refusal(insert({ amountMinor: 150_051n }))).toContain('at least its amount');
  });

  it('keeps what was fixed at the start, and allows only honest answers', async () => {
    const [row] = await insert();
    const change = (set: Partial<typeof paymentAttempt.$inferInsert>) =>
      refusal(db.update(paymentAttempt).set(set).where(eq(paymentAttempt.id, row!.id)));
    for (const set of [
      { amountMinor: 1n },
      { providerReference: 'x' },
      { payerName: 'Someone' },
      { beneficiaryName: 'Someone' },
      { purpose: 'Something' },
      { expiresAt: new Date(0) },
      { invoiceId: randomUUID() },
    ])
      expect(await change(set), Object.keys(set)[0]).toContain('cannot be changed');
    const settledAt = new Date();
    const paid = { reportedMinor: 100n, reportedCurrency: 'NGN', settledAt };
    expect(await change({ status: 'verified', settledAt })).toContain('does not fit');
    expect(await change({ ...paid, status: 'verified', reportedMinor: 99n })).toContain(
      'does not fit',
    );
    expect(await change({ ...paid, status: 'mismatched' })).toContain('does not fit');
    expect(await change({ status: 'failed' })).toContain('needs a time');
    expect(await change({ status: 'expired', settledAt })).toBe('accepted');
    expect(await change({ status: 'pending', settledAt: null })).toContain('cannot go from');
    expect(await change({ late: true })).toContain('cannot be changed');
    expect(await change({ ...paid, status: 'verified' })).toBe('accepted');
    const [now] = await db.select().from(paymentAttempt).where(eq(paymentAttempt.id, row!.id));
    expect(now!.late).toBe(true);
    expect(await change({ status: 'failed' })).toContain('cannot go from');
    const remove = db.delete(paymentAttempt).where(eq(paymentAttempt.id, row!.id));
    expect(await refusal(remove)).toContain('permission denied');
    await expect(
      owner.query('delete from payment_attempt where id = $1', [row!.id]),
    ).rejects.toThrow('append-only');
  });

  it('allows one open attempt for each invoice, and no void beside it', async () => {
    const [row] = await insert();
    const again = {
      ...row!,
      id: undefined,
      providerReference: `PAY-${tag()}`,
      createdAt: undefined,
    };
    expect(await refusal(db.insert(paymentAttempt).values(again))).toContain(
      'payment_attempt_one_open',
    );
    const cancel = db
      .update(invoice)
      .set({ status: 'void', voidedAt: new Date(), voidedBy: finance.userId, voidReason: reason })
      .where(and(eq(invoice.id, row!.invoiceId)));
    expect(await refusal(cancel)).toContain('on its way');
  });
});
