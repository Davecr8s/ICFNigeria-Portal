import { randomUUID } from 'node:crypto';
import { and, eq, gte, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addFee,
  confirmDues,
  createSchedule,
  decideCorrection,
  decideCycle,
  decideExemption,
  decidePlan,
  decideSchedule,
  endPlan,
  getCorrection,
  getOwnRenewal,
  getSchedule,
  issueRenewals,
  listCycles,
  listExemptions,
  listPlans,
  listRenewalsToIssue,
  listWaitingExemptions,
  postPayment,
  readEvidence,
  recordRefund,
  renewalGroupSize,
  requestCorrection,
  requestExemption,
  requestPlan,
  saveCycle,
  stopCycle,
  submitCycle,
  submitSchedule,
  voidInvoice,
  withdrawCycle,
  withdrawExemption,
} from '@/modules/finance';
import {
  closeReview,
  countReviews,
  decideMemberRequest,
  exportUnpaid,
  getMember,
  getRenewalHolds,
  lapseOverdue,
  listRenewals,
  listReviews,
  renewIfReady,
  renewWaiting,
  requestMemberChange,
} from '@/modules/identity';
import { queueReminders, reminderStillNeeded } from '@/modules/notifications';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  affiliationClaim,
  approvalDecision,
  approvalRequest,
  auditEvent,
  chapterStatusChange,
  globalStatusCheck,
  invoice,
  invoiceLine,
  member,
  membershipRenewal,
  membershipReview,
  membershipTerm,
  notification,
  paymentAttempt,
  renewalCycle,
  renewalStatus,
  roleAssignment,
  verifiedGlobalId,
} from '@/platform/database/schema';
import type { EmailMessage } from '@/platform/email/email';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { payInvoice } from './payments';
import { createPerson } from './people';

// Every fee, tier, date and person here is invented. ICF Nigeria has decided none of them (D02, D03, D07, D24).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
let finance: Actor;
let president: Actor;
let director: Actor;
beforeAll(async () => {
  await owner.connect();
  finance = await as('finance_director');
  president = await as('president');
  director = await as('membership_director');
});
const firstYear = 2040;
let year = firstYear;
beforeEach(async () => {
  settings.current = { INVOICES_MODE: 'open', RENEWALS_MODE: 'open' };
  // Each test has one open year of its own.
  const open = await db
    .select()
    .from(renewalCycle)
    .where(and(eq(renewalCycle.status, 'approved'), gte(renewalCycle.renewalYear, firstYear)));
  for (const { id } of open) await stopCycle(db, president, { cycle: id, reason });
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
});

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

/** Two tiers with invented prices: 100 for a valid ICF Global status, 200 for an expired one or none. */
async function approvedFees(more: Record<string, string> = {}, purpose = 'renewal') {
  year += 1;
  const schedule = await createSchedule(db, finance, {
    name: `Invented ${tag()}`,
    effectiveFrom: day(0),
    dueDays: '14',
    renewalYear: String(year),
    termStartsOn: day(-20),
    termEndsOn: day(300),
    ...more,
  });
  for (const [code, amount, globalStatuses] of [
    ['LOW', '100', ['valid']],
    ['HIGH', '200', ['expired', 'not_claimed']],
  ] as const)
    await addFee(db, finance, {
      schedule,
      code,
      purpose,
      description: `Invented ${code}`,
      amount,
      tierCode: code,
      tierName: `Tier ${code}`,
      globalStatuses,
    });
  await submitSchedule(db, finance, { schedule, reason });
  await decideSchedule(db, president, {
    schedule,
    request: (await getSchedule(db, president, schedule))!.requestId,
    decision: 'approved',
    reason,
  });
  return schedule;
}
const dates = { opensOn: day(-10), graceEndsOn: day(20), remindOn: day(-1) };
const draftCycle = (schedule: string, more: object = {}) =>
  saveCycle(db, director, { schedule, ...dates, ...more });
const cycleById = async (id: string) =>
  (await listCycles(db, president)).find((row) => row.id === id)!;
const decideDates = async (cycle: string, decision = 'approved', actor = president) =>
  decideCycle(db, actor, {
    cycle,
    request: (await cycleById(cycle)).approvalRequestId,
    decision,
    reason,
  });
async function openYear(more: object = {}, fees: Record<string, string> = {}) {
  const schedule = await approvedFees(fees);
  const cycle = await draftCycle(schedule, more);
  await submitCycle(db, director, { cycle, reason });
  await decideDates(cycle);
  return { schedule, cycle, year };
}

type GlobalStatus = (typeof globalStatusCheck.$inferInsert)['status'];
const finding = (memberId: string, status: GlobalStatus, validUntil: string | null = null) =>
  db.insert(globalStatusCheck).values({
    memberId,
    status,
    validUntil,
    source: 'Invented report',
    recordedBy: director.userId,
    recordedAt: new Date(),
  });
async function person(
  status: 'active' | 'lapsed' | 'suspended' | 'closed' | 'pending' = 'active',
  global: GlobalStatus | null = 'expired',
) {
  const actor = await as('member');
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()} Example`, chapterId: `T-${tag()}`, userId: actor.userId })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  if (global) await finding(row!.id, global, global === 'valid' ? day(30) : null);
  return { actor, id: row!.id, name: row!.fullName, chapterId: row!.chapterId! };
}
type Person = Awaited<ReturnType<typeof person>>;
async function confirm(who: Person) {
  const offer = await getOwnRenewal(db, who.actor);
  if (offer.step !== 'confirm') throw new Error(`Not ready: ${offer.step}`);
  const reference = await confirmDues(db, who.actor, { token: offer.token });
  const [bill] = await db.select().from(invoice).where(eq(invoice.reference, reference));
  return bill!;
}
const pay = (bill: { id: string }, amount: bigint) => payInvoice(finance.userId, bill.id, amount);
const recordOf = async (id: string) =>
  (await db.select().from(member).where(eq(member.id, id)))[0]!;
const termsOf = (id: string) =>
  db.select().from(membershipTerm).where(eq(membershipTerm.memberId, id));
const invoicesOf = (id: string) => db.select().from(invoice).where(eq(invoice.memberId, id));
const stateOf = async (id: string) =>
  (
    await db
      .select()
      .from(renewalStatus)
      .where(and(eq(renewalStatus.memberId, id), eq(renewalStatus.renewalYear, year)))
  )[0]!;
const messagesTo = async (who: Person, kind: string) =>
  db
    .select()
    .from(notification)
    .where(and(eq(notification.recipientUserId, who.actor.userId), eq(notification.kind, kind)));
const actionsOn = async (id: string) =>
  (
    await db.select().from(auditEvent).where(eq(auditEvent.targetId, id)).orderBy(auditEvent.id)
  ).map((row) => row.action);

const createRole = (userId: string, role: Role) =>
  db.insert(roleAssignment).values({ userId, role, grantReason: 'test' });

/** Lets time pass for one invoice and its year. Only the owner of the test database can do this. */
async function graceEnds(cycle: string, bills: { id: string }[]) {
  await owner.query('begin');
  await owner.query('alter table invoice disable trigger user');
  await owner.query('alter table renewal_cycle disable trigger user');
  await owner.query(`update invoice set due_on = $1 where id = any ($2)`, [
    day(-3),
    bills.map((bill) => bill.id),
  ]);
  await owner.query(`update renewal_cycle set grace_ends_on = $1 where id = $2`, [day(-1), cycle]);
  await owner.query('alter table invoice enable trigger user');
  await owner.query('alter table renewal_cycle enable trigger user');
  await owner.query('commit');
}
/** An online payment as the portal records it (P17). */
async function online(
  who: Person,
  bill: { id: string },
  status: 'pending' | 'verified' | 'mismatched',
) {
  const [row] = await db
    .insert(paymentAttempt)
    .values({
      invoiceId: bill.id,
      provider: 'invented',
      providerReference: `PAY-${tag()}`,
      amountMinor: 20_000n,
      currency: 'NGN',
      startedBy: who.actor.userId,
      payerName: who.name,
      beneficiaryName: who.name,
      purpose: 'Invented',
      expiresAt: new Date(Date.now() + 1_800_000),
    })
    .returning();
  await db
    .update(paymentAttempt)
    .set(
      status === 'pending'
        ? { status }
        : {
            status,
            settledAt: new Date(),
            reportedMinor: status === 'verified' ? 20_000n : 1n,
            reportedCurrency: 'NGN',
          },
    )
    .where(eq(paymentAttempt.id, row!.id));
}
function provider() {
  const sent: EmailMessage[] = [];
  return { sent, send: async (message: EmailMessage) => void sent.push(message) };
}

describe('renewal dates', () => {
  it('are used only once a second person approves them, and never change after that', async () => {
    const schedule = await approvedFees();
    const cycle = await draftCycle(schedule);
    const who = await person();
    expect((await getOwnRenewal(db, who.actor)).step).toBe('closed');
    await submitCycle(db, director, { cycle, reason });
    const change = () => draftCycle(schedule, { cycle, graceEndsOn: day(25) });
    expect(await refusal(change())).toBe('not_open');
    expect((await getOwnRenewal(db, who.actor)).step).toBe('closed');
    await decideDates(cycle, 'returned');
    await change();
    await submitCycle(db, director, { cycle, reason });
    const other = await as('membership_director');
    expect(await refusal(withdrawCycle(db, other, { cycle }))).toBe('not_allowed');
    await withdrawCycle(db, director, { cycle });
    await submitCycle(db, director, { cycle, reason });
    await decideDates(cycle);
    expect(await cycleById(cycle)).toMatchObject({ state: 'approved', graceEndsOn: day(25) });
    expect(await refusal(change())).toBe('not_open');
    expect((await getOwnRenewal(db, who.actor)).step).toBe('confirm');
    expect(await actionsOn(cycle)).toEqual([
      'renewal_cycle.drafted',
      'renewal_cycle.sent',
      'renewal_cycle.returned',
      'renewal_cycle.changed',
      'renewal_cycle.sent',
      'renewal_cycle.withdrawn',
      'renewal_cycle.sent',
      'renewal_cycle.approved',
    ]);
  });

  it('are never approved by anyone who prepared them, or on an old request', async () => {
    const both = await as('membership_director', 'president');
    const schedule = await approvedFees();
    const cycle = await saveCycle(db, both, { schedule, ...dates });
    await submitCycle(db, director, { cycle, reason });
    expect(await refusal(decideDates(cycle, 'approved', both))).toBe('own_request');
    const { approvalRequestId } = await cycleById(cycle);
    await withdrawCycle(db, director, { cycle });
    await submitCycle(db, director, { cycle, reason });
    const old = { cycle, request: approvalRequestId, decision: 'approved', reason };
    expect(await refusal(decideCycle(db, president, old))).toBe('changed');
    const stale = { ...president, confirmedAt: new Date(Date.now() - 3_600_000) };
    expect(await refusal(decideDates(cycle, 'approved', stale))).toBe('confirmation_needed');
  });

  it('need approved renewal fees and dates that agree', async () => {
    const noRenewal = await approvedFees({}, 'membership');
    expect(await refusal(draftCycle(noRenewal))).toBe('not_open');
    const schedule = await approvedFees({ dueDays: '', dueOn: day(15) });
    for (const wrong of [
      { graceEndsOn: day(-11) },
      { graceEndsOn: day(14) }, // Before the day the invoices are due.
      { remindOn: day(21) },
      { remindOn: 'soon' },
      { opensOn: '' },
    ])
      expect(await refusal(draftCycle(schedule, wrong)), JSON.stringify(wrong)).toBe(
        'invalid_input',
      );
    await draftCycle(schedule, { remindOn: '' });
  });

  it('are replaced by a newer version, one at a time', async () => {
    const { schedule, cycle } = await openYear();
    const newer = await draftCycle(schedule, { graceEndsOn: day(40) });
    await submitCycle(db, director, { cycle: newer, reason });
    expect((await cycleById(cycle)).state).toBe('approved');
    await decideDates(newer);
    expect(await cycleById(cycle)).toMatchObject({ state: 'retired', version: 1 });
    expect(await cycleById(newer)).toMatchObject({ state: 'approved', version: 2 });
  });
});

describe('a renewal year', () => {
  it('runs from the changed tier through a part payment to one new period', async () => {
    const who = await person('active', 'valid');
    // Last year's period, in the lower tier. It ended before the new one starts.
    await db
      .insert(membershipTerm)
      .values({ memberId: who.id, tierCode: 'LOW', startsOn: day(-386), endsOn: day(-21) });
    await openYear();
    const before = await getOwnRenewal(db, who.actor);
    expect(before).toMatchObject({ step: 'confirm', bill: { totalMinor: 10_000n } });
    await finding(who.id, 'expired');
    // What was on screen is not what it would cost now.
    if (before.step !== 'confirm') throw new Error('Not reached');
    expect(await refusal(confirmDues(db, who.actor, { token: before.token }))).toBe('changed');
    expect(await invoicesOf(who.id)).toEqual([]);
    const bill = await confirm(who);
    expect(bill).toMatchObject({
      tierCode: 'HIGH',
      totalMinor: 20_000n,
      renewalYear: year,
      issuedBy: who.actor.userId,
      payerId: null,
    });

    await pay(bill, 15_000n);
    expect(await renewIfReady(db, who.id)).toBe('nothing_settled');
    expect(await stateOf(who.id)).toMatchObject({ state: 'part_paid' });
    expect(await getOwnRenewal(db, who.actor)).toMatchObject({
      step: 'pay',
      invoice: { balanceMinor: 5_000n },
    });
    expect(await termsOf(who.id)).toHaveLength(1);

    await pay(bill, 5_000n);
    expect((await getOwnRenewal(db, who.actor)).step).toBe('settled');
    // The payment step and two workers may all try. One period is added.
    const tries = await Promise.all([
      renewIfReady(db, who.id),
      renewIfReady(db, who.id),
      renewWaiting(db),
    ]);
    expect(tries).toContain('renewed');
    await renewWaiting(db);
    expect((await termsOf(who.id)).filter((term) => term.tierCode === 'HIGH')).toMatchObject([
      { startsOn: day(-20), endsOn: day(300) },
    ]);
    expect(
      await db.select().from(membershipRenewal).where(eq(membershipRenewal.memberId, who.id)),
    ).toMatchObject([{ fromStatus: 'active', settledMinor: 20_000n, exemptedMinor: 0n }]);
    expect(await getOwnRenewal(db, who.actor)).toMatchObject({ step: 'renewed', year });
    expect(await messagesTo(who, 'membership.renewed')).toHaveLength(1);
    expect((await actionsOn(who.id)).filter((one) => one === 'membership.renewed')).toHaveLength(1);
  });

  it('makes a lapsed member active again under the same Chapter ID', async () => {
    const who = await person('lapsed');
    await openYear();
    const bill = await confirm(who);
    expect((await recordOf(who.id)).chapterStatus).toBe('lapsed');
    await pay(bill, 20_000n);
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    expect(await recordOf(who.id)).toMatchObject({
      chapterStatus: 'active',
      chapterId: who.chapterId,
    });
    expect(await renewIfReady(db, who.id)).toBe('nothing_settled');
  });

  it('keeps the Chapter ID of a member without a Global ID who links one later and changes tier', async () => {
    const who = await person('active', 'not_claimed');
    const first = await openYear();
    const before = await confirm(who);
    expect(before.totalMinor).toBe(20_000n);
    await pay(before, 20_000n);
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    await stopCycle(db, president, { cycle: first.cycle, reason });

    const value = tag();
    const request = await requestMemberChange(db, await as('membership_support'), {
      member: who.id,
      kind: 'global_id',
      value,
      validUntil: day(700),
      evidenceOn: day(-1),
      reason,
    });
    // Asking changes nothing.
    const linked = () =>
      db.select().from(verifiedGlobalId).where(eq(verifiedGlobalId.memberId, who.id));
    expect(await linked()).toEqual([]);
    await decideMemberRequest(db, director, { request, decision: 'approved', reason });
    expect(await linked()).toMatchObject([{ globalId: value, endedAt: null }]);

    await openYear({}, { termStartsOn: day(301), termEndsOn: day(600) });
    const after = await confirm(who);
    expect(after.totalMinor).toBe(10_000n);
    await pay(after, 10_000n);
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    expect((await termsOf(who.id)).map((term) => term.tierCode).sort()).toEqual(['HIGH', 'LOW']);
    expect(await recordOf(who.id)).toMatchObject({
      chapterId: who.chapterId,
      chapterStatus: 'active',
    });
    // The first year keeps its price.
    expect((await invoicesOf(who.id)).map((bill) => bill.totalMinor).sort()).toEqual([
      10_000n,
      20_000n,
    ]);
  });

  it('gives one invoice however often dues are confirmed, and none without a person', async () => {
    const who = await person();
    const idle = await person();
    await openYear();
    const offer = await getOwnRenewal(db, who.actor);
    if (offer.step !== 'confirm') throw new Error('Not reached');
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => confirmDues(db, who.actor, { token: offer.token })),
    );
    expect(new Set(answers).size).toBe(1);
    expect(await confirmDues(db, who.actor, { token: offer.token })).toBe(answers[0]);
    expect(await invoicesOf(who.id)).toHaveLength(1);
    expect(await messagesTo(who, 'invoice.issued')).toHaveLength(1);
    // Everything that runs by itself, and opening the page, leaves the other person without an invoice.
    await getOwnRenewal(db, idle.actor);
    await renewWaiting(db);
    await lapseOverdue(db);
    await queueReminders(db);
    expect(await invoicesOf(idle.id)).toEqual([]);
    expect((await recordOf(idle.id)).chapterStatus).toBe('active');
  });

  it('allows a new confirmation after Finance voids a wrong invoice', async () => {
    const who = await person();
    await openYear();
    const first = await confirm(who);
    await voidInvoice(db, finance, { invoice: first.id, reason });
    const second = await confirm(who);
    expect(second.id).not.toBe(first.id);
    expect((await invoicesOf(who.id)).filter((bill) => bill.status === 'issued')).toHaveLength(1);
  });

  it('holds anyone whose ICF Global evidence is not plain, and the lists agree', async () => {
    await openYear();
    const cases: [GlobalStatus | null, string | null, boolean][] = [
      [null, null, true],
      ['claimed', null, true],
      ['unclear', null, true],
      ['valid', null, true],
      ['valid', day(-1), true],
      ['valid', day(0), false],
      ['expired', null, false],
      ['not_claimed', null, false],
    ];
    for (const [status, until, held] of cases) {
      const who = await person('active', null);
      if (status) await finding(who.id, status, until);
      const offer = await getOwnRenewal(db, who.actor);
      expect(offer.step, `${status} ${until}`).toBe(held ? 'held' : 'confirm');
      // The view that lists use and the function that prices use must never disagree.
      expect((await readEvidence(db, who.id, day(0))).hold !== null).toBe(held);
      expect((await stateOf(who.id)).state).toBe(held ? 'on_hold' : 'not_started');
      if (held)
        expect(await refusal(confirmDues(db, who.actor, { token: '0'.repeat(64) }))).toBe('held');
    }
    const claims = await person('active', null);
    await db.insert(affiliationClaim).values({ memberId: claims.id, globalId: `G${tag()}` });
    expect((await stateOf(claims.id)).state).toBe('on_hold');
    const { rows } = await listRenewals(db, director, {
      q: claims.name,
      status: 'ICF Global evidence to review',
      page: 1,
    });
    expect(rows.map((row) => row.id)).toEqual([claims.id]);
  });

  it('waits for a person when newer evidence leads to another tier after the invoice', async () => {
    const who = await person();
    await openYear();
    const bill = await confirm(who);
    await finding(who.id, 'valid', day(30));
    await pay(bill, 20_000n);
    expect(await renewIfReady(db, who.id)).toBe('held');
    expect(await getRenewalHolds(db, director, who.id)).toEqual(['tier_changed']);
    expect((await stateOf(who.id)).state).toBe('settled');
    await finding(who.id, 'expired');
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    expect(await getRenewalHolds(db, director, who.id)).toBeNull();
  });

  it('does not renew a suspended or closed member, and offers pending people nothing', async () => {
    await openYear();
    for (const status of ['suspended', 'closed', 'pending'] as const) {
      const who = await person(status);
      expect((await getOwnRenewal(db, who.actor)).step).toBe('not_member');
      expect(await refusal(confirmDues(db, who.actor, { token: '0'.repeat(64) }))).toBe(
        'not_allowed',
      );
    }
  });

  it('does nothing while renewals are closed', async () => {
    const who = await person();
    const { cycle } = await openYear();
    const bill = await confirm(who);
    const offer = { token: '0'.repeat(64) };
    settings.current = { INVOICES_MODE: 'open', RENEWALS_MODE: 'closed' };
    expect((await getOwnRenewal(db, who.actor)).step).toBe('closed');
    expect(await refusal(confirmDues(db, who.actor, offer))).toBe('renewals_closed');
    expect(await refusal(requestExemption(db, finance, { invoice: bill.id, reason }))).toBe(
      'renewals_closed',
    );
    expect(await refusal(exportUnpaid(db, director, { cycle, who: 'members', reason }))).toBe(
      'closed',
    );
    await pay(bill, 20_000n);
    expect(await renewIfReady(db, who.id)).toBe('held');
    expect(await Promise.all([renewWaiting(db), lapseOverdue(db), queueReminders(db)])).toEqual([
      0, 0, 0,
    ]);
  });
});

describe('three statuses of one person (MEM-09)', () => {
  it('are kept apart: valid with ICF Global, lapsed with the Chapter, and dues outstanding', async () => {
    const { schedule } = await openYear();
    const who = await person('lapsed', 'valid');
    const see = async () => (await getMember(db, director, who.id))!;
    expect((await see()).billing).not.toBe('due');
    const bill = await confirm(who);
    expect(bill.feeScheduleId).toBe(schedule);
    const unpaid = await see();
    expect(unpaid.global.status).toBe('valid');
    expect(unpaid.status).toBe('lapsed');
    expect(unpaid.billing).toBe('due');
    // Each has a history of its own, and paying changes nothing at ICF Global.
    await pay(bill, bill.totalMinor);
    await renewIfReady(db, who.id);
    const paid = await see();
    expect([paid.global.status, paid.status, paid.billing]).toEqual(['valid', 'active', 'paid']);
    expect(await db.$count(chapterStatusChange, eq(chapterStatusChange.memberId, who.id))).toBe(2);
    expect(await db.$count(globalStatusCheck, eq(globalStatusCheck.memberId, who.id))).toBe(1);
  });
});

describe('lapsing', () => {
  it('takes only active members whose issued dues are wholly unpaid after the grace', async () => {
    const { cycle } = await openYear();
    const [late, part, held, never, paid] = [
      await person(),
      await person(),
      await person(),
      await person(),
      await person(),
    ];
    const bills = [];
    for (const who of [late, part, held, paid]) bills.push(await confirm(who));
    await pay(bills[1]!, 1n);
    await finding(held.id, 'unclear');
    await pay(bills[3]!, 20_000n);
    expect(await lapseOverdue(db)).toBe(0); // The grace has not ended.
    await graceEnds(cycle, bills);
    const [one, two] = await Promise.all([lapseOverdue(db), lapseOverdue(db)]);
    expect(one! + two!).toBe(1);
    expect(await recordOf(late.id)).toMatchObject({
      chapterStatus: 'lapsed',
      chapterId: late.chapterId,
    });
    for (const who of [part, held, never, paid])
      expect((await recordOf(who.id)).chapterStatus).toBe('active');
    expect(await messagesTo(late, 'membership.lapsed')).toHaveLength(1);
    expect(await actionsOn(late.id)).toContain('membership.lapsed');
    // Someone who paid a part is left to a person.
    const list = await listRenewals(db, director, {
      q: part.name,
      status: 'Unpaid after grace',
      page: 1,
    });
    expect(list.rows.map((row) => row.state)).toEqual(['part_paid']);
    // Paying late still brings the member back.
    await pay(bills[0]!, 20_000n);
    expect(await renewIfReady(db, late.id)).toBe('renewed');
    expect((await recordOf(late.id)).chapterStatus).toBe('active');
  });

  it('waits for an online payment that is on its way, but only for that person', async () => {
    const { cycle } = await openYear();
    const [paying, late, reported] = [await person(), await person(), await person()];
    const bills = [await confirm(paying), await confirm(late), await confirm(reported)];
    await online(paying, bills[0]!, 'pending');
    await online(reported, bills[2]!, 'mismatched');
    await graceEnds(cycle, bills);
    expect(await lapseOverdue(db)).toBe(1);
    expect((await recordOf(late.id)).chapterStatus).toBe('lapsed');
    for (const who of [paying, reported])
      expect((await recordOf(who.id)).chapterStatus).toBe('active');
  });

  it('never ends a period that still covers today', async () => {
    const who = await person();
    await db
      .insert(membershipTerm)
      .values({ memberId: who.id, tierCode: 'LOW', startsOn: day(-300), endsOn: day(9) });
    const { cycle } = await openYear({}, { termStartsOn: day(10) });
    const bill = await confirm(who);
    await graceEnds(cycle, [bill]);
    expect(await stateOf(who.id)).toMatchObject({ state: 'due', inTermToday: true });
    expect(await lapseOverdue(db)).toBe(0);
    expect((await recordOf(who.id)).chapterStatus).toBe('active');
  });
});

describe('money that went back (FIN-09)', () => {
  beforeEach(() => {
    settings.current = { ...settings.current, CORRECTIONS_MODE: 'open' };
  });
  const evidence = 'Seen on an invented statement';
  /** Finance asks, the President agrees, and the refund is recorded as made outside the portal. */
  async function goesBack(payment: { id: string }, amount = '50') {
    const ask = { payment: payment.id, kind: 'refund', amount, reason, evidence };
    const reference = await requestCorrection(db, finance, ask);
    const correction = (await getCorrection(db, finance, reference))!.id;
    await decideCorrection(db, president, { correction, decision: 'approved', reason });
    await recordRefund(db, finance, {
      correction,
      reference: `RF-${tag()}`,
      happenedOn: day(0),
      evidence,
    });
  }
  const reviewsOf = (id: string) =>
    db.select().from(membershipReview).where(eq(membershipReview.memberId, id));
  /** Renewed for a period that does not cover today, and then the money went back. */
  async function renewedThenRefunded(amount = '200') {
    const { cycle } = await openYear({}, { termStartsOn: day(2), termEndsOn: day(9) });
    const who = await person();
    const bill = await confirm(who);
    const paid = await pay(bill, 20_000n);
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    await goesBack(paid, amount);
    return { who, bill, cycle };
  }

  it('keeps the membership and asks Membership to look, once', async () => {
    const before = await countReviews(db, director);
    const { who, bill, cycle } = await renewedThenRefunded('50');
    expect(await countReviews(db, director)).toBe(before + 1);
    const { open } = await listReviews(db, director);
    const row = open.find((one) => one.memberId === who.id)!;
    expect(row).toMatchObject({ billing: 'part_paid', cause: 'refund', isOwn: false });
    // Membership sees no amount.
    expect(Object.keys(row).filter((name) => /minor|amount/i.test(name))).toEqual([]);
    expect((await recordOf(who.id)).chapterStatus).toBe('active');
    expect(await termsOf(who.id)).toHaveLength(1);
    // Nothing that runs by itself takes the access away, or gives a second period.
    await graceEnds(cycle, [bill]);
    expect(await lapseOverdue(db)).toBe(0);
    expect(await renewIfReady(db, who.id)).not.toBe('renewed');
  });

  it('closes the question when the dues are settled again online', async () => {
    const { who, bill } = await renewedThenRefunded('200');
    const [attempt] = await db
      .insert(paymentAttempt)
      .values({
        invoiceId: bill.id,
        provider: 'invented',
        providerReference: `PAY-${tag()}`,
        amountMinor: 20_000n,
        currency: 'NGN',
        startedBy: who.actor.userId,
        payerName: who.name,
        beneficiaryName: who.name,
        purpose: 'Invented',
        expiresAt: new Date(Date.now() + 1_800_000),
      })
      .returning();
    await db
      .update(paymentAttempt)
      .set({
        status: 'verified',
        settledAt: new Date(),
        reportedMinor: 20_000n,
        reportedCurrency: 'NGN',
      })
      .where(eq(paymentAttempt.id, attempt!.id));
    expect(await postPayment(db, attempt!.id)).toBe('posted');
    expect(await reviewsOf(who.id)).toMatchObject([{ outcome: 'settled', closedBy: null }]);
    expect(await renewIfReady(db, who.id)).not.toBe('renewed');
    expect(await termsOf(who.id)).toHaveLength(1);
  });

  it('pauses lapsing for the next dues too, until the Director records a decision', async () => {
    const { who } = await renewedThenRefunded();
    const { cycle } = await openYear({}, { termStartsOn: day(10) });
    const next = await confirm(who);
    await graceEnds(cycle, [next]);
    expect(await stateOf(who.id)).toMatchObject({ state: 'due', inTermToday: false });
    expect(await lapseOverdue(db)).toBe(0);
    const [review] = await reviewsOf(who.id);
    const close = (actor: Actor, more: object = {}) =>
      refusal(
        closeReview(db, actor, { review: review!.id, outcome: 'kept', note: reason, ...more }),
      );
    for (const role of roles)
      if (role !== 'membership_director')
        expect(await close(actorWith([role]))).toBe('not_allowed');
    expect(await close(director, { outcome: 'settled' })).toBe('invalid_input');
    expect(await close(director, { note: '' })).toBe('invalid_input');
    await createRole(who.actor.userId, 'membership_director');
    expect(
      await close(actorWith(['member', 'membership_director'], { userId: who.actor.userId })),
    ).toBe('own_record');
    expect((await Promise.all([close(director), close(director)])).sort()).toEqual([
      'accepted',
      'not_open',
    ]);
    expect((await recordOf(who.id)).chapterStatus).toBe('active');
    expect(await actionsOn(who.id)).toContain('membership_review.closed');
    // The next dues are wholly unpaid, the grace is over, and nobody holds the lapse any more.
    expect(await lapseOverdue(db)).toBe(1);
    expect((await recordOf(who.id)).chapterStatus).toBe('lapsed');
  });

  it('shows the list only to Membership', async () => {
    for (const role of roles) {
      const answer = await refusal(listReviews(db, actorWith([role])));
      const allowed = role === 'membership_director' || role === 'membership_support';
      expect(answer === 'accepted', role).toBe(allowed);
    }
  });

  it('opens no question for an invoice that never made a membership', async () => {
    const who = await person();
    await openYear();
    const paid = await pay(await confirm(who), 5_000n);
    // A part payment renews nobody.
    expect(await renewIfReady(db, who.id)).not.toBe('renewed');
    await goesBack(paid);
    expect(await reviewsOf(who.id)).toEqual([]);
  });

  it('cannot be left out by writing to the database directly', async () => {
    const { who } = await renewedThenRefunded();
    const [review] = await reviewsOf(who.id);
    for (const statement of [
      `delete from membership_review where id = '${review!.id}'`,
      `update membership_review set member_id = member_id, invoice_id = gen_random_uuid() where id = '${review!.id}'`,
      `update membership_review set closed_at = now(), outcome = 'settled' where id = '${review!.id}'`,
      'truncate membership_review',
    ])
      expect(await refusal(owner.query(statement)), statement).not.toBe('accepted');
  });

  it('waits while agreed instalments run, and lapses after they are ended', async () => {
    const who = await person();
    const { cycle } = await openYear();
    const bill = await confirm(who);
    await requestPlan(db, finance, {
      invoice: bill.id,
      reason,
      parts: [
        { amount: '150', dueOn: day(5) },
        { amount: '50', dueOn: day(40) },
      ],
    });
    const plan = (await listPlans(db, finance, bill.id))[0]!.id;
    await decidePlan(db, president, { plan, decision: 'approved', reason });
    await graceEnds(cycle, [bill]);
    expect(await lapseOverdue(db)).toBe(0);
    await endPlan(db, finance, { plan, reason });
    expect(await lapseOverdue(db)).toBe(1);
  });
});

describe('exemptions', () => {
  const ask = async (who: Person) => {
    const bill = await confirm(who);
    await requestExemption(db, finance, { invoice: bill.id, reason });
    const [row] = await listExemptions(db, finance, bill.id);
    return { bill, exemption: row!.id };
  };
  const answer = (exemption: string, decision = 'approved', actor = president) =>
    decideExemption(db, actor, { exemption, decision, reason });

  it('cover the whole remaining balance after a second person approves, and renew', async () => {
    const who = await person('lapsed');
    await openYear();
    const bill = await confirm(who);
    await pay(bill, 5_000n);
    await requestExemption(db, finance, { invoice: bill.id, reason });
    const [row] = await listExemptions(db, finance, bill.id);
    expect(row).toMatchObject({ state: 'waiting', amountMinor: 15_000n });
    expect(await renewIfReady(db, who.id)).toBe('nothing_settled');
    expect((await listWaitingExemptions(db, president)).map((one) => one.id)).toContain(row!.id);
    expect(await answer(row!.id)).toBe(who.id);
    expect(await renewIfReady(db, who.id)).toBe('renewed');
    expect(
      await db.select().from(membershipRenewal).where(eq(membershipRenewal.memberId, who.id)),
    ).toMatchObject([{ settledMinor: 5_000n, exemptedMinor: 15_000n, fromStatus: 'lapsed' }]);
    expect((await recordOf(who.id)).chapterStatus).toBe('active');
    expect(await actionsOn(bill.id)).toEqual([
      'invoice.issued',
      'exemption.requested',
      'exemption.approved',
    ]);
  });

  it('wait while an online payment for the same dues is on its way', async () => {
    const [who, other] = [await person(), await person()];
    await openYear();
    const [mine, theirs] = [await ask(who), await ask(other)];
    await online(who, mine.bill, 'verified');
    expect(await refusal(answer(mine.exemption))).toBe('payment_waiting');
    expect(await answer(theirs.exemption)).toBe(other.id);
    await answer(mine.exemption, 'returned');
  });

  it('are never decided by who asked or who benefits, or twice', async () => {
    const who = await person();
    await openYear();
    const bill = await confirm(who);
    const both = await as('finance_director', 'president');
    await requestExemption(db, both, { invoice: bill.id, reason });
    const [row] = await listExemptions(db, finance, bill.id);
    expect(await refusal(answer(row!.id, 'approved', both))).toBe('own_request');
    const benefits = actorWith(['president', 'finance_director', 'member'], {
      userId: who.actor.userId,
    });
    await createRole(who.actor.userId, 'president');
    expect(await refusal(answer(row!.id, 'approved', benefits))).toBe('own_record');
    expect(await refusal(requestExemption(db, benefits, { invoice: bill.id, reason }))).toBe(
      'own_record',
    );
    expect(await refusal(requestExemption(db, finance, { invoice: bill.id, reason }))).toBe(
      'not_open',
    );
    const answers = await Promise.all([
      refusal(answer(row!.id)),
      refusal(answer(row!.id, 'returned')),
    ]);
    expect(answers.filter((one) => one === 'accepted')).toHaveLength(1);
  });

  it('are refused when money arrived since, and can be withdrawn or asked again', async () => {
    const who = await person();
    await openYear();
    const { bill, exemption } = await ask(who);
    await pay(bill, 5_000n);
    expect(await refusal(answer(exemption))).toBe('changed');
    const other = await as('finance_director');
    expect(await refusal(withdrawExemption(db, other, { exemption }))).toBe('not_allowed');
    await withdrawExemption(db, finance, { exemption });
    expect(await refusal(answer(exemption))).toBe('not_open');
    await requestExemption(db, finance, { invoice: bill.id, reason });
    const [again] = await listExemptions(db, finance, bill.id);
    await answer(again!.id, 'returned');
    expect((await stateOf(who.id)).state).toBe('part_paid');
    expect((await listExemptions(db, finance, bill.id)).map((one) => one.state)).toEqual([
      'closed',
      'closed',
    ]);
  });
});

describe('reminders', () => {
  const reminders = (who: Person) => messagesTo(who, 'renewal.reminder');
  const deliver = (
    sender: ReturnType<typeof provider>,
    id: string,
    needed = (target: { type: string; id: string }) => reminderStillNeeded(db, target),
  ) => createDelivery(db, sender, needed)({ notificationId: id });

  it('go once to each person who still owes, however often the worker looks', async () => {
    const [owes, started, held, suspended, renewed] = [
      await person(),
      await person(),
      await person('active', 'unclear'),
      await person('suspended'),
      await person(),
    ];
    await openYear();
    await confirm(started);
    await pay(await confirm(renewed), 20_000n);
    await renewIfReady(db, renewed.id);
    await Promise.all([queueReminders(db), queueReminders(db)]);
    await queueReminders(db);
    for (const who of [owes, started]) expect(await reminders(who)).toHaveLength(1);
    for (const who of [held, suspended, renewed]) expect(await reminders(who)).toEqual([]);
    const post = provider();
    const [message] = await reminders(owes);
    expect(await deliver(post, message!.id)).toBe('sent');
    expect(await deliver(post, message!.id)).toBe('nothing_to_send'); // The job is retried.
    expect(post.sent).toHaveLength(1);
    // The words hold no figures and no personal details.
    expect(post.sent[0]!.text).not.toMatch(new RegExp(`${owes.name}|${owes.chapterId}|NGN`));
  });

  it('leave out dues that the provider reported as paid, also when already queued', async () => {
    const [reported, queued, owes] = [await person(), await person(), await person()];
    await openYear();
    const bills = [await confirm(reported), await confirm(queued), await confirm(owes)];
    await online(reported, bills[0]!, 'verified');
    await queueReminders(db);
    expect(await reminders(reported)).toEqual([]);
    const [waiting, normal] = [(await reminders(queued))[0]!, (await reminders(owes))[0]!];
    await online(queued, bills[1]!, 'mismatched');
    const post = provider();
    await deliver(post, waiting.id);
    expect(post.sent).toEqual([]);
    expect(await deliver(post, normal.id)).toBe('sent');
  });

  it('wait for the approved day and are dropped once they are old', async () => {
    const who = await person();
    await openYear({ remindOn: `${day(1)}\n${day(-4)}` });
    await queueReminders(db);
    expect(await reminders(who)).toEqual([]);
  });

  it('are cancelled by a full payment while queued, and the waiting job sends nothing', async () => {
    const who = await person();
    await openYear();
    const bill = await confirm(who);
    await queueReminders(db);
    const [message] = await reminders(who);
    await pay(bill, 19_999n);
    expect((await reminders(who))[0]!.status).toBe('queued');
    await pay(bill, 1n);
    expect((await reminders(who))[0]).toMatchObject({
      status: 'cancelled',
      lastError: 'not_needed',
    });
    const post = provider();
    expect(await deliver(post, message!.id)).toBe('nothing_to_send');
    await queueReminders(db);
    expect(await reminders(who)).toHaveLength(1);
    expect(post.sent).toEqual([]);
  });

  it('are cancelled by an approved exemption', async () => {
    const who = await person();
    await openYear();
    const bill = await confirm(who);
    await queueReminders(db);
    await requestExemption(db, finance, { invoice: bill.id, reason });
    const [row] = await listExemptions(db, finance, bill.id);
    expect((await reminders(who))[0]!.status).toBe('queued');
    await decideExemption(db, president, { exemption: row!.id, decision: 'approved', reason });
    expect((await reminders(who))[0]!.status).toBe('cancelled');
  });

  it('are checked again just before sending', async () => {
    const who = await person();
    const { cycle } = await openYear();
    const bill = await confirm(who);
    await queueReminders(db);
    const [message] = await reminders(who);
    const post = provider();
    // The money arrives after a worker took the message and before it is sent.
    expect(
      await deliver(post, message!.id, async (target) => {
        await pay(bill, 20_000n);
        return reminderStillNeeded(db, target);
      }),
    ).toBe('not_needed');
    const other = await person();
    await queueReminders(db);
    const [late] = await reminders(other);
    await stopCycle(db, president, { cycle, reason });
    expect(await deliver(post, late!.id)).toBe('not_needed');
    // Without a check nothing is sent.
    expect(post.sent).toEqual([]);
  });
});

describe('group invoices', () => {
  it('list everyone, also when they do not fit on one page', async () => {
    await openYear();
    for (let count = 0; count < renewalGroupSize + 1; count += 1) await person();
    const { rows, total } = await listRenewalsToIssue(db, finance, 1);
    expect(rows).toHaveLength(renewalGroupSize);
    expect(total).toBeGreaterThan(renewalGroupSize);
    const list = await listRenewals(db, director, { q: '', status: '', page: 1 });
    expect(list.total).toBeGreaterThan(list.rows.length);
  });

  it('go only to the people who were ticked, once each', async () => {
    const [ticked, left] = [await person(), await person()];
    await openYear();
    const all = [];
    for (let page = 1; ; page += 1) {
      const { rows, total } = await listRenewalsToIssue(db, finance, page);
      all.push(...rows);
      if (all.length >= total || !rows.length) break;
    }
    const row = all.find((one) => one.id === ticked.id)!;
    const people = [`${row.cycle}:${row.id}:${row.token}`];
    const answers = await Promise.all([
      issueRenewals(db, finance, { people }),
      issueRenewals(db, finance, { people }),
    ]);
    expect(answers.map((one) => one.issued).sort()).toEqual([0, 1]);
    expect(await issueRenewals(db, finance, { people })).toEqual({ issued: 0, skipped: 1 });
    expect(await invoicesOf(ticked.id)).toHaveLength(1);
    expect(await invoicesOf(left.id)).toEqual([]);
    // Afterwards the member sees that invoice instead of a second one.
    expect((await getOwnRenewal(db, ticked.actor)).step).toBe('pay');
  });
});

describe('the unpaid list', () => {
  it('holds only the approved details of unpaid people, and is recorded with its reason', async () => {
    const [owes, part, paid, suspended, affiliate] = [
      await person(),
      await person(),
      await person(),
      await person('suspended'),
      await person('pending', 'valid'),
    ];
    const { cycle } = await openYear();
    await pay(await confirm(part), 1n);
    await pay(await confirm(paid), 20_000n);
    const ask = { cycle, who: 'members', reason: 'Invented reason to call' };
    const { name, body } = await exportUnpaid(db, director, ask);
    expect(name).toBe(`unpaid-members-${year}.csv`);
    expect(body.split('\r\n')[0]).toBe(
      '\uFEFFName,Email,Phone,Chapter status,ICF Global status,Paid status',
    );
    const line = (who: Person) => body.split('\r\n').find((row) => row.startsWith(who.name));
    expect(line(owes)).toBe(
      `${owes.name},${owes.actor.userId}@example.test,,Active,Expired,Unpaid`,
    );
    expect(line(part)).toMatch(/,Part paid$/);
    for (const who of [paid, suspended, affiliate]) expect(line(who)).toBeUndefined();
    // Whole numbers only: an invented address can begin with the same digits.
    expect(body).not.toMatch(/INV-|NGN|\b20000\b|20,000|200\.00/);
    const others = await exportUnpaid(db, director, { ...ask, who: 'affiliates' });
    expect(others.body).toContain(affiliate.name);
    expect(others.body).not.toContain(owes.name);
    const [event] = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.action, 'export.created'), eq(auditEvent.actorId, director.userId)));
    expect(event).toMatchObject({
      targetId: 'unpaid_renewals',
      reason: ask.reason,
      metadata: { year: String(year), who: 'members', rows: body.split('\r\n').length - 2 },
    });
    expect(await refusal(exportUnpaid(db, director, { ...ask, reason: '' }))).toBe('invalid_input');
    const stale = { ...director, confirmedAt: new Date(Date.now() - 3_600_000) };
    expect(await refusal(exportUnpaid(db, stale, ask))).toBe('confirmation_needed');
  });
});

describe('access', () => {
  it('allows each step only to its own roles', async () => {
    const { schedule, cycle } = await openYear();
    const page = { q: '', status: '', page: 1 };
    // Written by hand from docs/role-matrix.md.
    const steps: [string, Role[], (actor: Actor) => Promise<unknown>][] = [
      ['own renewal', ['member'], (actor) => getOwnRenewal(db, actor)],
      ['confirm', ['member'], (actor) => confirmDues(db, actor, { token: '0'.repeat(64) })],
      ['draft', ['membership_director'], (actor) => saveCycle(db, actor, { schedule })],
      ['send', ['membership_director'], (actor) => submitCycle(db, actor, { cycle })],
      ['decide', ['president'], (actor) => decideCycle(db, actor, { cycle })],
      ['stop', ['president'], (actor) => stopCycle(db, actor, { cycle })],
      [
        'dates',
        ['membership_director', 'membership_support', 'president'],
        (actor) => listCycles(db, actor),
      ],
      [
        'list',
        ['membership_director', 'membership_support'],
        (actor) => listRenewals(db, actor, page),
      ],
      ['export', ['membership_director'], (actor) => exportUnpaid(db, actor, {})],
      ['group', ['finance_director'], (actor) => issueRenewals(db, actor, {})],
      ['group list', ['finance_director'], (actor) => listRenewalsToIssue(db, actor, 1)],
      ['ask', ['finance_director'], (actor) => requestExemption(db, actor, {})],
      ['exempt', ['president'], (actor) => decideExemption(db, actor, {})],
      ['waiting', ['president'], (actor) => listWaitingExemptions(db, actor)],
    ];
    const people = new Map<Role, Actor>();
    for (const role of roles) people.set(role, await as(role));
    for (const [name, allowed, step] of steps)
      for (const [role, actor] of people) {
        const refused = (await refusal(step(actor))) === 'not_allowed';
        // This member has no record, so confirming ends there. Everyone else stops at the role.
        if (name === 'confirm' && role === 'member') continue;
        expect(refused, `${role} ${name}`).toBe(!allowed.includes(role));
      }
  });

  it('shows and confirms only the signed-in member, whatever is sent', async () => {
    const [mine, theirs] = [await person(), await person()];
    await openYear();
    const offer = await getOwnRenewal(db, theirs.actor);
    if (offer.step !== 'confirm') throw new Error('Not reached');
    const sent = { token: offer.token, member: theirs.id };
    expect(await refusal(confirmDues(db, mine.actor, sent))).toBe('changed');
    expect(await invoicesOf(theirs.id)).toEqual([]);
    await confirm(theirs);
    expect(await getOwnRenewal(db, mine.actor)).toMatchObject({ step: 'confirm', name: mine.name });
  });
});

describe('the database itself', () => {
  const statusChange = (memberId: string, fromStatus: 'active' | 'lapsed') => ({
    memberId,
    fromStatus,
    toStatus: fromStatus === 'active' ? ('lapsed' as const) : ('active' as const),
    reason,
  });

  it('refuses a renewal without settled dues, and a return without a renewal', async () => {
    const who = await person('lapsed');
    await openYear();
    const bill = await confirm(who);
    await pay(bill, 19_999n);
    const renew = (values: Partial<typeof membershipRenewal.$inferInsert> = {}, change = true) =>
      refusal(
        db.transaction(async (tx) => {
          const [term] = await tx
            .insert(membershipTerm)
            .values({
              memberId: who.id,
              tierCode: 'HIGH',
              startsOn: bill.termStartsOn!,
              endsOn: bill.termEndsOn!,
            })
            .returning();
          await tx.insert(membershipRenewal).values({
            memberId: who.id,
            invoiceId: bill.id,
            termId: term!.id,
            fromStatus: 'lapsed',
            settledMinor: 20_000n,
            exemptedMinor: 0n,
            currency: 'NGN',
            ...values,
          });
          if (change) await tx.insert(chapterStatusChange).values(statusChange(who.id, 'lapsed'));
        }),
      );
    expect(await renew()).toContain('not settled');
    expect(
      await refusal(db.insert(chapterStatusChange).values(statusChange(who.id, 'lapsed'))),
    ).toContain('only through a renewal');
    await pay(bill, 1n);
    expect(await renew({ settledMinor: 1n })).toContain('not settled');
    expect(await renew({ fromStatus: 'active' })).toContain('active or lapsed');
    expect(await renew({}, false)).toContain('must change the Chapter status');
    expect((await recordOf(who.id)).chapterStatus).toBe('lapsed');
    expect(await renew()).toBe('accepted');
    expect(await renew()).not.toBe('accepted');
    const [proof] = await db
      .select()
      .from(membershipRenewal)
      .where(eq(membershipRenewal.memberId, who.id));
    for (const statement of [
      `update membership_renewal set settled_minor = 1 where id = '${proof!.id}'`,
      `delete from membership_renewal where id = '${proof!.id}'`,
      'delete from renewal_cycle',
    ])
      await expect(owner.query(statement), statement).rejects.toThrow('append-only');
  });

  it('refuses to lapse someone who is not overdue', async () => {
    const who = await person();
    await openYear();
    const lapse = () =>
      refusal(db.insert(chapterStatusChange).values(statusChange(who.id, 'active')));
    expect(await lapse()).toContain('unpaid after');
    await confirm(who);
    expect(await lapse()).toContain('unpaid after');
  });

  it('refuses approved dates without the right approval, and any later change', async () => {
    const schedule = await approvedFees();
    const cycle = await draftCycle(schedule);
    const set = (values: Partial<typeof renewalCycle.$inferInsert>) =>
      refusal(db.update(renewalCycle).set(values).where(eq(renewalCycle.id, cycle)));
    const approve = { status: 'approved' as const, approvedAt: new Date() };
    expect(await set(approve)).not.toBe('accepted');
    await submitCycle(db, director, { cycle, reason });
    expect(await set(approve)).not.toBe('accepted');
    expect(await set({ approvalRequestId: null })).toContain('returned or withdrawn');
    expect(await set({ graceEndsOn: day(30) })).toContain('cannot be changed');
    await decideDates(cycle);
    for (const values of [{ graceEndsOn: day(30) }, { status: 'draft' as const }])
      expect(await set(values)).toContain('cannot be changed');
  });

  it('lets a member issue nothing but their own renewal dues in an open year', async () => {
    const who = await person();
    const { cycle } = await openYear();
    const model = await confirm(await person());
    await stopCycle(db, president, { cycle, reason });
    const [line] = await db.select().from(invoiceLine).where(eq(invoiceLine.invoiceId, model.id));
    const [check] = await db
      .select()
      .from(globalStatusCheck)
      .where(eq(globalStatusCheck.memberId, who.id));
    const attempt = db.transaction(async (tx) => {
      const [draft] = await tx
        .insert(invoice)
        .values({
          ...model,
          id: undefined,
          issuedAt: null,
          issuedBy: null,
          reference: tag(),
          status: 'draft',
          memberId: who.id,
          globalStatusCheckId: check!.id,
        })
        .returning();

      await tx.insert(invoiceLine).values({ ...line!, id: undefined, invoiceId: draft!.id });
      await tx
        .update(invoice)
        .set({ status: 'issued', issuedAt: new Date(), issuedBy: who.actor.userId })
        .where(eq(invoice.id, draft!.id));
    });
    expect(await refusal(attempt)).toContain('own renewal dues in an open cycle');
  });

  it('refuses an exemption that the person who benefits helped to decide', async () => {
    const who = await person();
    await openYear();
    const bill = await confirm(who);
    await createRole(who.actor.userId, 'president');
    await requestExemption(db, finance, { invoice: bill.id, reason });
    const [row] = await listExemptions(db, finance, bill.id);
    const [request] = await db
      .select({ id: approvalRequest.id })
      .from(approvalRequest)
      .where(sql`id = (select approval_request_id from adjustment where id = ${row!.id})`);
    await db.insert(approvalDecision).values({
      requestId: request!.id,
      decidedBy: who.actor.userId,
      actingRole: 'president',
      decision: 'approved',
      reason,
    });
    expect(
      await refusal(
        db.execute(sql`update adjustment set posted_at = now(), posted_by = ${president.userId}
          where id = ${row!.id}`),
      ),
    ).toContain('cannot exempt themselves');
  });
});
