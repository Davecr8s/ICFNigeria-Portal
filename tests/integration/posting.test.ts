import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/webhooks/payments/route';
import {
  checkPayment,
  checkPayments,
  countNoticesToCheck,
  getAttempt,
  getInvoice,
  getNotice,
  largestNotice,
  listNotices,
  listOwnInvoices,
  MockPaymentGateway,
  postPayment,
  practiceNotice,
  processNotice,
  processWaitingNotices,
  recheckNotice,
  recheckPayment,
  refusedNotices,
  signNotice,
  startPayment,
  voidInvoice,
  type PaymentGateway,
  type PracticeOutcome,
} from '@/modules/finance';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  allocation,
  auditEvent,
  notification,
  payment,
  paymentAttempt,
  providerEvent,
  receipt,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import {
  approvedWorkshop,
  memberPerson,
  moveBack,
  payInvoice,
  pretend,
  silent,
  workshopInvoice,
} from './payments';
import { createPerson } from './people';

// Every price, person, secret and payment here is invented. No provider is contacted and no money moves.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env>, failOn: '' }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});
/** Lets a test break the last step of a transaction, as a crash would. */
vi.mock('@/platform/jobs/client', async (original) => {
  const actual = await original<typeof import('@/platform/jobs/client')>();
  const enqueue: typeof actual.enqueue = async (...args) => {
    if (args[1] === settings.failOn) throw new Error('interrupted');
    return actual.enqueue(...args);
  };
  return { ...actual, enqueue };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const secret = 'whsec_invented_for_tests_only_0001';
const fee = 150_050n;
const reason = 'A good reason';
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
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
  root = await mkdtemp(path.join(tmpdir(), 'icf-post-'));
  gateway = new MockPaymentGateway(root);
  await owner.connect();
  finance = await as('finance_director');
  rule = await approvedWorkshop(finance, await as('president'));
});
beforeEach(() => {
  settings.failOn = '';
  settings.current = {
    INVOICES_MODE: 'open',
    PAYMENTS_MODE: 'mock',
    PAYMENTS_WEBHOOK_SECRET: secret,
  };
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
  await rm(root, { recursive: true, force: true });
});

/** A member with an invoice and an open checkout, which then ends as the test wants. */
async function begun(outcome?: PracticeOutcome) {
  const who = await memberPerson();
  const bill = await workshopInvoice(finance, rule, who.id);
  const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
  if (outcome) await gateway.settle(reference, outcome);
  return { who, bill, reference };
}
const attemptOf = async (reference: string) =>
  (
    await db.select().from(paymentAttempt).where(eq(paymentAttempt.providerReference, reference))
  )[0]!;
/** An invented sender of its own. */
const networkAddress = () => `10.${randomBytes(3).join('.')}`;

const send = (
  body: string,
  signature: string | null = signNotice(Buffer.from(body), secret),
  address: string = networkAddress(),
) =>
  POST(
    new Request('http://localhost/api/webhooks/payments', {
      method: 'POST',
      headers: {
        'X-Forwarded-For': address,
        ...(signature !== null && { 'Paystack-Signature': signature }),
      },
      body,
    }),
  );
const about = (reference: string) => practiceNotice(reference, secret).body;
const noticesOn = (reference: string) =>
  db.select().from(providerEvent).where(eq(providerEvent.providerReference, reference));
/** What the worker does with every notice about this payment. */
const work = async (reference: string, using: PaymentGateway = gateway) => {
  const results = [];
  for (const { id } of await noticesOn(reference))
    results.push(await processNotice(db, using, id).catch((error: { code: string }) => error.code));
  return results;
};
const noticeAfter = async (reference: string) => (await noticesOn(reference))[0]!;
/** Everything one payment leaves behind, found from the invoice. */
async function ledger(invoiceId: string) {
  const allocations = await db.select().from(allocation).where(eq(allocation.invoiceId, invoiceId));
  const ids = allocations.map((row) => row.id);
  const receipts = ids.length
    ? await db.select().from(receipt).where(inArray(receipt.allocationId, ids))
    : [];
  const attempts = await db
    .select({ id: paymentAttempt.id })
    .from(paymentAttempt)
    .where(eq(paymentAttempt.invoiceId, invoiceId));
  const payments = await db
    .select()
    .from(payment)
    .where(
      inArray(
        payment.attemptId,
        attempts.map((row) => row.id),
      ),
    );
  return { allocations, receipts, payments };
}
async function postedOnce(who: { actor: Actor }, bill: { id: string; reference: string }) {
  const { allocations, receipts, payments } = await ledger(bill.id);
  expect([payments.length, allocations.length, receipts.length]).toEqual([1, 1, 1]);
  expect(payments[0]!.amountMinor).toBe(fee);
  expect(allocations[0]!.amountMinor).toBe(fee);
  expect(await getInvoice(db, finance, bill.reference)).toMatchObject({
    billing: 'paid',
    totalMinor: fee,
    allocatedMinor: fee,
    balanceMinor: 0n,
    receipts: [{ reference: receipts[0]!.reference, amountMinor: fee }],
  });
  const messages = await db
    .select()
    .from(notification)
    .where(
      and(
        eq(notification.recipientUserId, who.actor.userId),
        eq(notification.kind, 'payment.received'),
      ),
    );
  expect(messages.map((row) => row.targetId)).toEqual([receipts[0]!.id]);
  const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, payments[0]!.id));
  expect(events.map((row) => row.action)).toEqual(['payment.posted']);
  return receipts[0]!.reference;
}
async function nothingPosted(bill: { id: string }) {
  const { allocations, payments } = await ledger(bill.id);
  expect([payments.length, allocations.length]).toEqual([0, 0]);
}
const jobsFor = async (field: string, id: string) =>
  Number(
    (await owner.query('select count(*) from pgboss.job where data->>$1 = $2', [field, id])).rows[0]
      .count,
  );

describe('the address for notices', () => {
  it('posts a correct payment once for ten copies at the same time, and for later ones', async () => {
    const { who, bill, reference } = await begun('succeeded');
    const body = about(reference);
    const answers = await Promise.all(Array.from({ length: 10 }, () => send(body)));
    expect(answers.map((answer) => answer.status)).toEqual(Array(10).fill(200));
    const [notice, ...more] = await noticesOn(reference);
    expect(more).toEqual([]);
    expect(notice).toMatchObject({ provider: 'mock', outcome: 'received', attemptId: null });
    expect(await jobsFor('noticeId', notice!.id)).toBe(1);
    // Taking a notice in posts nothing. Only the answer of the provider does.
    await nothingPosted(bill);

    const results = await Promise.all(
      Array.from({ length: 10 }, () => processNotice(db, gateway, notice!.id)),
    );
    expect(new Set(results)).toEqual(new Set(['posted']));
    const number = await postedOnce(who, bill);
    expect(number).toMatch(/^RCT-\d{6}$/);
    expect(await jobsFor('memberId', who.id)).toBe(1);

    // Sent again later, it has a new time and a new signature, but it is the same notice.
    expect(
      (await send(body, signNotice(Buffer.from(body), secret, Date.now() + 60_000))).status,
    ).toBe(200);
    expect(await work(reference)).toEqual(['posted']);
    await postedOnce(who, bill);
    expect((await listOwnInvoices(db, who.actor))![0]!.receipts).toMatchObject([
      { reference: number },
    ]);
  });

  it('refuses what is forged, changed, old or too long, and keeps nothing of it', async () => {
    const { bill, reference } = await begun('succeeded');
    const body = about(reference);
    const good = signNotice(Buffer.from(body), secret);
    const minutes = (count: number) => Date.now() + count * 60_000;
    const refused: [string, Response, number][] = [
      ['no signature', await send(body, null), 401],
      ['another secret', await send(body, signNotice(Buffer.from(body), `${secret}x`)), 401],
      ['a changed body', await send(body.replace('charge.success', 'charge.Success'), good), 401],
      ['an old notice', await send(body, signNotice(Buffer.from(body), secret, minutes(-6))), 401],
      ['a future notice', await send(body, signNotice(Buffer.from(body), secret, minutes(6))), 401],
      ['too much', await send(body + ' '.repeat(largestNotice)), 413],
    ];
    for (const [what, answer, status] of refused) {
      expect(answer.status, what).toBe(status);
      expect(await answer.text(), what).toBe('');
    }
    expect(await noticesOn(reference)).toEqual([]);
    await nothingPosted(bill);
    expect((await attemptOf(reference)).status).toBe('pending');
  });

  it('makes an address wait after many forged notices, and never a busy provider', async () => {
    const forged = (address: string) => send('{}', null, address);
    const statuses = async (sent: Promise<Response>[]) =>
      (await Promise.all(sent)).map((answer) => answer.status);
    const times = <T>(count: number, make: () => T) => Array.from({ length: count }, make);

    // Ten times the limit, all signed, from one address.
    const provider = networkAddress();
    const busy = times(refusedNotices.max * 10, () =>
      send(about(`PAY-${randomUUID()}`), undefined, provider),
    );
    expect(new Set(await statuses(busy))).toEqual(new Set([200]));

    const { who, bill, reference } = await begun('succeeded');
    const attacker = networkAddress();
    expect(new Set(await statuses(times(refusedNotices.max, () => forged(attacker))))).toEqual(
      new Set([401]),
    );
    const late = await send(about(reference), undefined, attacker);
    expect([late.status, late.headers.get('Retry-After'), await late.text()]).toEqual([
      429,
      String(refusedNotices.seconds),
      '',
    ]);
    // Everybody else is still heard.
    expect((await send(about(`PAY-${randomUUID()}`), undefined, provider)).status).toBe(200);

    // The real notice that was turned away is not lost: the worker asks the provider by itself.
    expect(await noticesOn(reference)).toEqual([]);
    for (let round = 0; round < 5 && !(await ledger(bill.id)).payments.length; round += 1)
      await checkPayments(db, gateway);
    await postedOnce(who, bill);
    // Sent again once the wait is over, it changes nothing more.
    expect((await send(about(reference))).status).toBe(200);
    expect(await work(reference)).toEqual(['posted']);
    await postedOnce(who, bill);
  });

  it.each<[string, Partial<Env>]>([
    ['there is no secret', { PAYMENTS_WEBHOOK_SECRET: undefined }],
    ['payments are off', { PAYMENTS_MODE: 'disabled' }],
    ['payments are set to test', { PAYMENTS_MODE: 'test' }],
    ['payments are set to live', { PAYMENTS_MODE: 'live' }],
    ['invoices are closed', { INVOICES_MODE: 'closed' }],
  ])('is closed while %s', async (_what, mode) => {
    const reference = `PAY-${randomUUID()}`;
    settings.current = { ...settings.current, ...mode };
    expect((await send(about(reference))).status).toBe(503);
    expect(await noticesOn(reference)).toEqual([]);
  });

  it('saves the notice and its job together, so that an interruption loses neither', async () => {
    const { who, bill, reference } = await begun('succeeded');
    settings.failOn = 'payment.notice';
    expect((await send(about(reference))).status).toBe(503);
    expect(await noticesOn(reference)).toEqual([]);
    settings.failOn = '';
    expect((await send(about(reference))).status).toBe(200);
    expect(await work(reference)).toEqual(['posted']);
    await postedOnce(who, bill);
  });
});

describe('what a notice leads to', () => {
  it('never comes from the notice itself', async () => {
    const { bill, reference } = await begun();
    // Signed, and full of claims. The provider itself says that the payment is still open.
    const data = {
      id: 1,
      reference,
      status: 'success',
      amount: Number(fee),
      currency: 'NGN',
      metadata: { invoice: bill.id, paid: true, member: 'someone' },
      customer: { email: 'hidden@example.test' },
    };
    expect((await send(JSON.stringify({ event: 'charge.success', data }))).status).toBe(200);
    expect(await work(reference)).toEqual(['not_final']);
    const stored = await noticeAfter(reference);
    expect(stored).toMatchObject({ outcome: 'received', processedAt: null });
    expect(JSON.stringify(stored)).not.toMatch(/hidden|metadata|customer|150050/);
    await nothingPosted(bill);
  });

  it.each([
    ['wrong_amount', 'mismatched'],
    ['wrong_currency', 'mismatched'],
    ['failed', 'not_confirmed'],
  ] as const)('is a hold when the provider answers %s', async (outcome, hold) => {
    const { bill, reference } = await begun(outcome);
    await send(about(reference));
    expect(await work(reference)).toEqual(['held']);
    const notice = await noticeAfter(reference);
    expect(notice).toMatchObject({ holdReason: hold, attemptId: (await attemptOf(reference)).id });
    await nothingPosted(bill);
    expect(await getInvoice(db, finance, bill.reference)).toMatchObject({ billing: 'due' });
    const { rows } = await listNotices(db, finance, {
      q: reference,
      status: 'Needs checking',
      page: 1,
    });
    expect(rows).toMatchObject([{ id: notice.id, hold, invoice: bill.reference }]);
  });

  it('is a hold for a reference that the portal never made', async () => {
    const reference = `PAY-${randomUUID()}`;
    const before = await countNoticesToCheck(db, finance);
    await send(about(reference));
    expect(await work(reference)).toEqual(['held']);
    const { id, holdReason, attemptId } = await noticeAfter(reference);
    expect([holdReason, attemptId]).toEqual(['unknown_reference', null]);
    expect(await countNoticesToCheck(db, finance)).toBe(before + 1);
    expect(await getNotice(db, finance, id)).toMatchObject({ mayRecheck: false, payment: null });
  });

  it('is a hold for a refund or a dispute, and nothing for what does not matter', async () => {
    const { who, bill, reference } = await begun('succeeded');
    await send(about(reference));
    await work(reference);
    const other = async (event: string, data: object) => {
      const body = JSON.stringify({ event, data });
      expect((await send(body)).status).toBe(200);
      const [row] = await db.select().from(providerEvent).where(eq(providerEvent.kind, event));
      await processNotice(db, gateway, row!.id);
      const [after] = await db.select().from(providerEvent).where(eq(providerEvent.id, row!.id));
      return after!;
    };
    const mark = randomUUID().slice(0, 8);
    expect(
      await other(`refund.processed-${mark}`, { id: 1, transaction_reference: reference }),
    ).toMatchObject({ outcome: 'held', holdReason: 'correction' });
    expect(
      await other(`charge.dispute.create-${mark}`, { id: 2, transaction: { reference } }),
    ).toMatchObject({ outcome: 'held', holdReason: 'correction' });
    expect(await other(`transfer.success-${mark}`, { id: 3, reference: 'TRF-1' })).toMatchObject({
      outcome: 'ignored',
      holdReason: null,
    });
    // The posted payment is untouched: its correction waits for the rules (D07).
    await postedOnce(who, bill);
  });
});

describe('the same result in any order', () => {
  it('when the person comes back first, and the notice follows', async () => {
    const { who, bill, reference } = await begun('succeeded');
    expect(await checkPayment(db, gateway, (await attemptOf(reference)).id)).toBe('verified');
    const number = await postedOnce(who, bill);
    await send(about(reference));
    expect(await work(reference)).toEqual(['posted']);
    expect(await postedOnce(who, bill)).toBe(number);
  });

  it('when notice, page and worker all come at once', async () => {
    const { who, bill, reference } = await begun('succeeded');
    await send(about(reference));
    const [{ id }, notice] = [await attemptOf(reference), await noticeAfter(reference)];
    await Promise.all([
      ...Array.from({ length: 4 }, () => processNotice(db, gateway, notice.id)),
      ...Array.from({ length: 4 }, () => checkPayment(db, gateway, id)),
      ...Array.from({ length: 4 }, () => postPayment(db, id)),
      checkPayments(db, gateway),
    ]);
    await postedOnce(who, bill);
  });

  it('when a success comes after a failure, and the held notice closes by itself', async () => {
    const { who, bill, reference } = await begun('failed');
    await send(about(reference));
    expect(await work(reference)).toEqual(['held']);
    await gateway.settle(reference, 'succeeded');
    await checkPayment(db, gateway, (await attemptOf(reference)).id);
    await postedOnce(who, bill);
    expect(await getAttempt(db, finance, reference)).toMatchObject({ late: true, hold: null });
    await processWaitingNotices(db, gateway);
    expect(await noticeAfter(reference)).toMatchObject({ outcome: 'posted', holdReason: null });
  });

  it('uses the time of the provider, unless it lies in the future', async () => {
    for (const [paidAt, believed] of [
      [new Date(Date.now() - 3_600_000), true],
      [new Date(Date.now() + 3_600_000), false],
    ] as const) {
      const { bill, reference } = await begun();
      const amount = { amountMinor: fee, currency: 'NGN' };
      const using = pretend({
        verify: async () => ({ reference, status: 'succeeded', amount, paidAt }),
      });
      await checkPayment(db, using, (await attemptOf(reference)).id);
      const [row] = (await ledger(bill.id)).payments;
      expect(row!.paidAt.getTime() === paidAt.getTime()).toBe(believed);
      expect(row!.paidAt.getTime()).toBeLessThanOrEqual(Date.now());
    }
  });
});

describe('interruptions', () => {
  it('between the answer and the payment leave nothing half done, and are made good', async () => {
    const { who, bill, reference } = await begun('succeeded');
    await send(about(reference));
    // The very last step of posting breaks, so the whole of it is undone.
    settings.failOn = 'membership.update';
    const { id } = await noticeAfter(reference);
    await expect(processNotice(db, gateway, id)).rejects.toThrow('interrupted');
    expect((await attemptOf(reference)).status).toBe('verified');
    await nothingPosted(bill);
    expect(await db.$count(notification, eq(notification.recipientUserId, who.actor.userId))).toBe(
      1, // the invoice
    );
    // Nobody can pay twice or cancel the invoice in the meantime.
    expect(await refusal(startPayment(db, gateway, who.actor, { invoice: bill.id }))).toBe(
      'payment_waiting',
    );
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe(
      'payment_waiting',
    );
    // The answer is kept, so the provider may even be silent now.
    settings.failOn = '';
    await checkPayments(db, silent);
    await postedOnce(who, bill);
    expect(await work(reference)).toEqual(['posted']);
  });

  it('of the provider are waited out, and the worker finds a notice whose job gave up', async () => {
    const { who, bill, reference } = await begun('succeeded');
    await send(about(reference));
    expect(await work(reference, silent)).toEqual(['provider_silent']);
    expect(await noticeAfter(reference)).toMatchObject({ outcome: 'received' });
    await nothingPosted(bill);

    await owner.query('alter table provider_event disable trigger user');
    await owner.query(
      `update provider_event set received_at = received_at - interval '1 hour' where provider_reference = $1`,
      [reference],
    );
    await owner.query('alter table provider_event enable trigger user');
    expect(await processWaitingNotices(db, silent)).toBe(0);
    expect(await noticeAfter(reference)).toMatchObject({ outcome: 'received' });
    await processWaitingNotices(db, gateway);
    expect(await noticeAfter(reference)).toMatchObject({ outcome: 'posted' });
    await postedOnce(who, bill);
  });

  it('that lose every notice do not lose the payment', async () => {
    const { who, bill, reference } = await begun('succeeded');
    await checkPayments(db, silent);
    await nothingPosted(bill);
    for (let round = 0; round < 5 && !(await ledger(bill.id)).payments.length; round += 1)
      await checkPayments(db, gateway);
    expect(await noticesOn(reference)).toEqual([]);
    await postedOnce(who, bill);
  });
});

describe('money that the invoice does not need', () => {
  it('is held when the same invoice was paid twice, also at the same moment', async () => {
    const { who, bill, reference: first } = await begun('failed');
    await checkPayment(db, gateway, (await attemptOf(first)).id);
    const second = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    await gateway.settle(first, 'succeeded');
    await gateway.settle(second, 'succeeded');
    const ids = [(await attemptOf(first)).id, (await attemptOf(second)).id];
    await Promise.all(ids.map((id) => checkPayment(db, gateway, id)));
    await postedOnce(who, bill);
    const holds = (await Promise.all([first, second].map(attemptOf))).map((row) => row.holdReason);
    expect(holds.sort()).toEqual([null, 'over_balance'].sort());

    // Looked at again and again, it is reported once.
    const held = (await attemptOf(first)).holdReason ? first : second;
    await send(about(held));
    expect(await work(held)).toEqual(['held']);
    await checkPayments(db, gateway);
    const { id } = await attemptOf(held);
    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, id));
    expect(events.filter((row) => row.action === 'payment.held')).toHaveLength(1);
  });

  it('is held when a transfer covered the invoice, or it was cancelled', async () => {
    const paid = await begun('failed');
    await checkPayment(db, gateway, (await attemptOf(paid.reference)).id);
    await payInvoice(finance.userId, paid.bill.id, 1n);
    const gone = await begun('failed');
    await checkPayment(db, gateway, (await attemptOf(gone.reference)).id);
    await voidInvoice(db, finance, { invoice: gone.bill.id, reason });
    for (const [{ bill, reference }, hold] of [
      [paid, 'over_balance'],
      [gone, 'not_issued'],
    ] as const) {
      await gateway.settle(reference, 'succeeded');
      await send(about(reference));
      expect(await work(reference)).toEqual(['held']);
      expect(await noticeAfter(reference)).toMatchObject({ holdReason: hold });
      expect((await ledger(bill.id)).payments).toEqual([]);
    }
  });
});

describe('checking again by hand', () => {
  it('only passes on what the provider says, and keeps the reason', async () => {
    const { who, bill, reference } = await begun('failed');
    await send(about(reference));
    await work(reference);
    const { id } = await noticeAfter(reference);
    const input = { notice: id, reason, outcome: 'posted', status: 'verified', amount: '1500.50' };
    expect(await recheckNotice(db, gateway, finance, input)).toBe('held');
    expect(await recheckNotice(db, silent, finance, input)).toBe('held');
    await nothingPosted(bill);
    await gateway.settle(reference, 'succeeded');
    expect(await recheckNotice(db, gateway, finance, input)).toBe('posted');
    await postedOnce(who, bill);
    expect(await refusal(recheckNotice(db, gateway, finance, input))).toBe('not_open');
    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, id));
    expect(events.filter((row) => row.action === 'payment_notice.rechecked')).toMatchObject(
      Array(3).fill({ actorId: finance.userId, reason }),
    );
  });

  it('finds a payment after the worker stopped watching it', async () => {
    const { who, bill, reference } = await begun();
    await moveBack(owner, reference, 1);
    await checkPayment(db, gateway, (await attemptOf(reference)).id);
    await gateway.settle(reference, 'succeeded');
    await moveBack(owner, reference, 100);
    const input = { payment: reference, reason };
    expect(await recheckPayment(db, silent, finance, input)).toBeNull();
    expect(await recheckPayment(db, gateway, finance, input)).toBe('verified');
    await postedOnce(who, bill);
    expect(await refusal(recheckPayment(db, gateway, finance, input))).toBe('not_open');
  });

  it('is only for the Finance Director, with a reason, and never for a held amount', async () => {
    const { reference } = await begun('wrong_amount');
    await send(about(reference));
    await work(reference);
    const { id } = await noticeAfter(reference);
    const payments = { payment: reference, reason };
    const notices = { notice: id, reason };
    for (const role of roles) {
      const actor = actorWith([role], { userId: 'nobody' });
      const answers = await Promise.all([
        refusal(recheckPayment(db, gateway, actor, payments)),
        refusal(recheckNotice(db, gateway, actor, notices)),
        refusal(getNotice(db, actor, id)),
        refusal(listNotices(db, actor, { q: '', status: '', page: 1 })),
        refusal(countNoticesToCheck(db, actor)),
      ]);
      expect(new Set(answers), role).toEqual(
        role === 'finance_director' ? new Set(['not_open', 'accepted']) : new Set(['not_allowed']),
      );
    }
    const open = (await begun()).reference;
    for (const wrong of [{ reason: '' }, { reason: 'abc' }])
      expect(await refusal(recheckPayment(db, gateway, finance, { payment: open, ...wrong }))).toBe(
        'invalid_input',
      );
    expect(
      await refusal(recheckPayment(db, gateway, finance, { payment: 'PAY-NOTHING', reason })),
    ).toBe('not_found');
    settings.current = { ...settings.current, PAYMENTS_MODE: 'disabled' };
    expect(await refusal(recheckPayment(db, gateway, finance, payments))).toBe('payments_closed');
  });
});

describe('the database', () => {
  it('refuses a notice that claims a payment, or changes afterwards', async () => {
    const insert = (more: object = {}) =>
      db
        .insert(providerEvent)
        .values({ provider: 'mock', eventKey: randomUUID(), kind: 'charge.success', ...more })
        .returning();
    const processedAt = new Date();
    expect(await refusal(insert({ outcome: 'posted', processedAt }))).toContain('without a result');
    const { reference } = await begun('succeeded');
    const attempt = await attemptOf(reference);
    const [row] = await insert({ providerReference: reference });
    const change = (set: Partial<typeof providerEvent.$inferInsert>) =>
      refusal(db.update(providerEvent).set(set).where(eq(providerEvent.id, row!.id)));
    const posted = { outcome: 'posted', processedAt, attemptId: attempt.id } as const;
    expect(await change(posted)).toContain('needs its payment');
    expect(await change({ outcome: 'held', processedAt })).toContain('provider_event_held');
    expect(await change({ outcome: 'ignored' })).toContain('needs a time');
    expect(await change({ providerReference: 'x' })).toContain('cannot be changed');
    await checkPayment(db, gateway, attempt.id);
    expect(await change(posted)).toBe('accepted');
    expect(await change({ outcome: 'held', holdReason: 'correction' })).toContain(
      'cannot go from posted',
    );
  });

  it('refuses a second payment for one attempt, and a hold without a confirmation', async () => {
    const { reference } = await begun('succeeded');
    const { id } = await attemptOf(reference);
    const hold = () =>
      refusal(
        db
          .update(paymentAttempt)
          .set({ holdReason: 'over_balance' })
          .where(eq(paymentAttempt.id, id)),
      );
    expect(await hold()).toContain('payment_attempt_held');
    await checkPayment(db, gateway, id);
    const [row] = await db.select().from(payment).where(eq(payment.attemptId, id));
    const again = { ...row!, id: undefined, reference: randomUUID() };
    expect(await refusal(db.insert(payment).values(again))).toMatch(/payment_(external|attempt)/);
  });
});
