import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addFee,
  copySchedule,
  createSchedule,
  decideSchedule,
  findBeneficiaries,
  getDuesOutlook,
  getFeeChoices,
  getInvoice,
  getSchedule,
  issueInvoice,
  listInvoices,
  listOwnInvoices,
  listSchedules,
  listWaitingForInvoice,
  MockPaymentGateway,
  practiceNotice,
  previewInvoice,
  processNotice,
  receiveNotice,
  startPayment,
  removeFee,
  retireSchedule,
  submitSchedule,
  updateSchedule,
  voidInvoice,
  withdrawSchedule,
} from '@/modules/finance';
import { activateIfReady, activateWaiting, getActivationHolds } from '@/modules/identity';
import { decideApplication, getApplicationForReview } from '@/modules/membership';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  adjustment,
  approvalDecision,
  approvalRequest,
  auditEvent,
  chapterStatusChange,
  feeRule,
  feeSchedule,
  globalStatusCheck,
  invoice,
  member,
  membershipActivation,
  membershipTerm,
  notification,
  providerEvent,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { readyApplicant, send } from './applicants';
import { payInvoice } from './payments';
import { createPerson } from './people';

// Every fee, tier, date and person here is invented. ICF Nigeria has decided none of them (D02, D03, D06).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
let finance: Actor;
let president: Actor;
let director: Actor;
beforeAll(async () => {
  finance = await as('finance_director');
  president = await as('president');
  director = await as('membership_director');
});
beforeEach(() => {
  settings.current = { APPLICATIONS_MODE: 'open', INVOICES_MODE: 'open' };
});
afterAll(async () => {
  await stopSender();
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
/** Each schedule gets its own membership year, so that tests never overlap by accident. */
let year = 2099;

type Fee = {
  code?: string;
  purpose?: string;
  amount?: string;
  tierCode?: string;
  globalStatuses?: string[];
};
const threeTiers: Fee[] = [
  { code: 'V', amount: '100', tierCode: 'VALID', globalStatuses: ['valid'] },
  { code: 'E', amount: '200', tierCode: 'EXPIRED', globalStatuses: ['expired'] },
  { code: 'N', amount: '300', tierCode: 'NONE', globalStatuses: ['not_claimed'] },
];
const add = (schedule: string, fee: Fee) => {
  const purpose = fee.purpose ?? 'membership';
  const dues = !['event', 'other'].includes(purpose);
  return addFee(db, finance, {
    schedule,
    code: fee.code ?? tag(),
    purpose,
    description: `Invented ${fee.code ?? purpose}`,
    amount: fee.amount ?? '100',
    tierCode: dues ? (fee.tierCode ?? 'A') : '',
    tierName: dues ? `Tier ${fee.tierCode ?? 'A'}` : '',
    globalStatuses: fee.globalStatuses ?? [],
  });
};
async function draft(fees: Fee[] = threeTiers, more: Record<string, string> = {}) {
  const dues = fees.some((fee) => !['event', 'other'].includes(fee.purpose ?? 'membership'));
  const mine = String(++year);
  const id = await createSchedule(db, finance, {
    name: `Invented ${tag()}`,
    effectiveFrom: day(0),
    dueDays: '14',
    ...(dues && { renewalYear: mine, termStartsOn: `${mine}-01-01`, termEndsOn: `${mine}-12-31` }),
    ...more,
  });
  for (const fee of fees) await add(id, fee);
  return id;
}
const sendFees = (schedule: string) => submitSchedule(db, finance, { schedule, reason });
const decideFees = async (schedule: string, decision = 'approved', actor = president) =>
  decideSchedule(db, actor, {
    schedule,
    request: (await getSchedule(db, president, schedule))!.requestId,
    decision,
    reason,
  });
async function approvedFees(...details: Parameters<typeof draft>) {
  const id = await draft(...details);
  await sendFees(id);
  await decideFees(id);
  return id;
}
const ruleOf = async (schedule: string, code: string) =>
  (
    await db
      .select()
      .from(feeRule)
      .where(and(eq(feeRule.scheduleId, schedule), eq(feeRule.code, code)))
  )[0]!;

/** An applicant whom the Membership Director approved, through the real steps. */
async function approvedApplicant({ chapterId = false } = {}) {
  const person = await readyApplicant();
  const reference = await send(person.actor);
  const { version } = (await getApplicationForReview(db, director, reference))!;
  await decideApplication(db, director, { reference, version, decision: 'approve', reason });
  const [row] = await db.select().from(member).where(eq(member.userId, person.id));
  // Stands in for the approved format that ICF Nigeria still has to choose (D06).
  if (chapterId)
    await db
      .update(member)
      .set({ chapterId: `T-${tag()}` })
      .where(eq(member.id, row!.id));
  return { actor: person.actor, id: row!.id, name: row!.fullName };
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
async function existing(status: 'active' | 'lapsed' | 'suspended' | 'closed' | 'pending') {
  const actor = await as('member');
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()} Example`, chapterId: `T-${tag()}`, userId: actor.userId })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  return { actor, id: row!.id, name: row!.fullName };
}

const dues = (memberId: string, schedule: string, more: object = {}) => ({
  member: memberId,
  kind: 'dues',
  schedule,
  ...more,
});
async function issue(input: object, actor = finance) {
  const { token, holds } = await previewInvoice(db, actor, input);
  if (!token) throw new Error(`held: ${holds.join(' ')}`);
  const reference = await issueInvoice(db, actor, { ...input, token });
  const [row] = await db.select().from(invoice).where(eq(invoice.reference, reference));
  return row!;
}
const holdsOf = async (input: object) => (await previewInvoice(db, finance, input)).holds;
const billById = async (id: string) =>
  (await db.select().from(invoice).where(eq(invoice.id, id)))[0]!;

const pay = (invoiceId: string, amountMinor: bigint) =>
  payInvoice(finance.userId, invoiceId, amountMinor);
const statusOf = async (id: string) =>
  (await db.select().from(member).where(eq(member.id, id)))[0]!.chapterStatus;
const auditOf = async (type: string, id: string) =>
  (
    await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, type), eq(auditEvent.targetId, id)))
      .orderBy(auditEvent.id)
  ).map(({ action, actorId, reason: why }) => ({ action, actorId, reason: why }));

describe('fee schedules', () => {
  it('go from draft to approved by a second person, and keep the record', async () => {
    const id = await draft();
    expect(await getSchedule(db, finance, id)).toMatchObject({ state: 'draft', problems: [] });
    await sendFees(id);
    expect(await getSchedule(db, president, id)).toMatchObject({
      state: 'waiting',
      mayDecide: true,
      requestReason: reason,
    });
    await decideFees(id);
    expect(await getSchedule(db, finance, id)).toMatchObject({ state: 'in_force' });
    const history = await auditOf('fee_schedule', id);
    expect(history.at(-2)).toEqual({
      action: 'fee_schedule.sent',
      actorId: finance.userId,
      reason,
    });
    expect(history.at(-1)).toEqual({
      action: 'fee_schedule.approved',
      actorId: president.userId,
      reason,
    });
    const messages = await db.select().from(notification).where(eq(notification.targetId, id));
    expect(messages.map((row) => row.kind)).toContain('fees.decided');
    expect(
      messages.some(
        (row) => row.kind === 'fees.waiting' && row.recipientUserId === president.userId,
      ),
    ).toBe(true);
  });

  it('cannot be changed once sent, and can be after they are returned or withdrawn', async () => {
    const id = await draft();
    await sendFees(id);
    const rule = await ruleOf(id, 'V');
    const attempts = [
      () => add(id, { code: 'X', purpose: 'other' }),
      () => removeFee(db, finance, { schedule: id, fee: rule.id }),
      () => updateSchedule(db, finance, { schedule: id, effectiveFrom: day(1), dueDays: '1' }),
      () => sendFees(id),
    ];
    for (const attempt of attempts) expect(await refusal(attempt())).toBe('not_open');
    await decideFees(id, 'returned');
    await removeFee(db, finance, { schedule: id, fee: rule.id });
    await sendFees(id);
    const colleague = await as('membership_director');
    expect(await refusal(withdrawSchedule(db, colleague, { schedule: id }))).toBe('not_allowed');
    await withdrawSchedule(db, finance, { schedule: id });
    await add(id, { code: 'V', amount: '150', tierCode: 'VALID', globalStatuses: ['valid'] });
    await sendFees(id);
    await decideFees(id);
    for (const attempt of attempts) expect(await refusal(attempt())).toBe('not_open');
    expect((await ruleOf(id, 'V')).amountMinor).toBe(15_000n);
  });

  it('are never approved by anyone who prepared them, or on an old request', async () => {
    const both = await as('finance_director', 'president');
    const id = await draft();
    await updateSchedule(db, both, {
      schedule: id,
      effectiveFrom: day(0),
      renewalYear: String(year),
      termStartsOn: `${year}-01-01`,
      termEndsOn: `${year}-12-31`,
      dueDays: '7',
    });
    await sendFees(id);
    expect(await refusal(decideFees(id, 'approved', both))).toBe('own_request');
    const { requestId } = (await getSchedule(db, president, id))!;
    await withdrawSchedule(db, finance, { schedule: id });
    await sendFees(id);
    const old = { schedule: id, request: requestId, decision: 'approved', reason };
    expect(await refusal(decideSchedule(db, president, old))).toBe('changed');
    const left = await as('president');
    await db.execute(
      sql`update role_assignment set revoked_at = now(), revoke_reason = 'test' where user_id = ${left.userId}`,
    );
    expect(await refusal(decideFees(id, 'approved', left))).toBe('not_allowed');
    expect(await refusal(decideFees(id, 'approved', { ...president, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    expect(await refusal(decideFees(id))).toBe('accepted');
  });

  it('refuse missing rules, a zero fee and fields that do not belong', async () => {
    const unfinished = await draft([]);
    expect(await refusal(sendFees(unfinished))).toBe('incomplete');
    for (const amount of ['0', '-1', '1.005', 'abc', ''])
      expect(await refusal(add(unfinished, { purpose: 'other', amount }))).toBe('invalid_amount');
    expect(await refusal(add(unfinished, { globalStatuses: [] }))).toBe('invalid_input');
    expect(await refusal(add(unfinished, { globalStatuses: ['claimed'] }))).toBe('invalid_input');
    expect(await refusal(add(unfinished, { globalStatuses: ['unclear'] }))).toBe('invalid_input');
    expect(await refusal(add(unfinished, { purpose: 'other', globalStatuses: ['valid'] }))).toBe(
      'invalid_input',
    );
    await add(unfinished, { code: 'SAME', purpose: 'other' });
    expect(await refusal(add(unfinished, { code: 'same', purpose: 'event' }))).toBe('code_used');
  });

  it('let a new version take over from its first day, and refuse any other overlap', async () => {
    const first = await approvedFees([{ code: 'W', purpose: 'other', amount: '10' }]);
    const second = await copySchedule(db, finance, { schedule: first });
    expect(await getSchedule(db, finance, second)).toMatchObject({ version: 2, state: 'draft' });
    // The same first day would leave no day for the first version.
    await sendFees(second);
    expect(await refusal(decideFees(second))).toBe('overlaps');
    await decideFees(second, 'returned');
    await updateSchedule(db, finance, { schedule: second, effectiveFrom: day(3), dueDays: '14' });
    await sendFees(second);
    expect((await getSchedule(db, president, second))!.replaces).toHaveLength(1);
    await decideFees(second);
    expect(await getSchedule(db, finance, first)).toMatchObject({
      state: 'in_force',
      effectiveTo: day(2),
    });
    expect(await getSchedule(db, finance, second)).toMatchObject({ state: 'later' });

    const code = tag();
    await approvedFees([{ code, purpose: 'other' }]);
    const rival = await draft([{ code, purpose: 'other' }]);
    await sendFees(rival);
    expect((await getSchedule(db, president, rival))!.conflicts).toHaveLength(1);
    expect(await refusal(decideFees(rival))).toBe('overlaps');
  });
});

describe('the right tier', () => {
  it('follows reviewed evidence for new and renewing members', async () => {
    const schedule = await approvedFees([
      ...threeTiers,
      { code: 'JOIN', purpose: 'joining', amount: '50', tierCode: 'VALID' },
      {
        code: 'RV',
        purpose: 'renewal',
        amount: '80',
        tierCode: 'VALID',
        globalStatuses: ['valid'],
      },
      {
        code: 'RE',
        purpose: 'renewal',
        amount: '160',
        tierCode: 'EXPIRED',
        globalStatuses: ['expired', 'not_claimed'],
      },
    ]);
    const price = async (id: string) => {
      const { bill } = await previewInvoice(db, finance, dues(id, schedule));
      return [bill?.dues?.tierCode, bill?.totalMinor, bill?.lines.length];
    };
    // The approved application says "not a member of ICF Global", and nothing says otherwise.
    const fresh = await approvedApplicant();
    expect(await price(fresh.id)).toEqual(['NONE', 30_000n, 1]);
    await finding(fresh.id, 'valid', day(30));
    expect(await price(fresh.id)).toEqual(['VALID', 15_000n, 2]);
    await finding(fresh.id, 'expired');
    expect(await price(fresh.id)).toEqual(['EXPIRED', 20_000n, 1]);

    const active = await existing('active');
    await finding(active.id, 'valid', day(30));
    expect(await price(active.id)).toEqual(['VALID', 8_000n, 1]);
    const lapsed = await existing('lapsed');
    await finding(lapsed.id, 'expired');
    expect(await price(lapsed.id)).toEqual(['EXPIRED', 16_000n, 1]);
  });

  it('is held, never guessed, when the evidence is not plain', async () => {
    const schedule = await approvedFees([
      ...threeTiers,
      { purpose: 'renewal', globalStatuses: ['valid'] },
    ]);
    const person = await existing('active');
    const held = () => holdsOf(dues(person.id, schedule));
    expect(await held()).toEqual(['global_unknown']);
    await finding(person.id, 'claimed');
    expect(await held()).toEqual(['global_claimed']);
    await finding(person.id, 'unclear');
    expect(await held()).toEqual(['global_unclear']);
    await finding(person.id, 'valid');
    expect(await held()).toEqual(['global_unclear']); // Valid, but nothing says until when.
    await finding(person.id, 'valid', day(-1));
    expect(await held()).toEqual(['global_out_of_date']);
    await finding(person.id, 'expired');
    expect(await held()).toEqual(['no_tier']);
    await finding(person.id, 'valid', day(0));
    expect(await held()).toEqual([]);
    // Holding is not only a screen: issuing answers the same.
    await finding(person.id, 'unclear');
    const input = { ...dues(person.id, schedule), token: '0'.repeat(64) };
    expect(await refusal(issueInvoice(db, finance, input))).toBe('held');
  });

  it('is held for people who may not be billed for dues', async () => {
    const schedule = await approvedFees([
      ...threeTiers,
      { purpose: 'renewal', globalStatuses: ['expired'] },
    ]);
    const imported = await existing('pending');
    await finding(imported.id, 'expired');
    expect(await holdsOf(dues(imported.id, schedule))).toEqual(['not_approved']);
    for (const status of ['suspended', 'closed'] as const)
      expect(await holdsOf(dues((await existing(status)).id, schedule))).toEqual(['ended']);
    const covered = await existing('active');
    await finding(covered.id, 'expired');
    await db.insert(membershipTerm).values({
      memberId: covered.id,
      tierCode: 'T',
      startsOn: `${year}-06-01`,
      endsOn: `${year + 1}-05-31`,
    });
    expect(await holdsOf(dues(covered.id, schedule))).toEqual(['has_term']);
  });
});

describe('invoices', () => {
  it('keep their own copy of everything, whatever changes later', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant();
    const bill = await issue(
      dues(person.id, schedule, {
        payerKind: 'organisation',
        payerName: 'Example Company',
        payerEmail: 'pay@example.test',
      }),
    );
    expect(bill).toMatchObject({
      status: 'issued',
      beneficiaryName: person.name,
      payerName: 'Example Company',
      currency: 'NGN',
      totalMinor: 30_000n,
      renewalYear: year,
      termStartsOn: `${year}-01-01`,
      termEndsOn: `${year}-12-31`,
      dueOn: day(14),
      tierCode: 'NONE',
      globalStatus: 'not_claimed',
      issuedBy: finance.userId,
    });
    expect(bill.reference).toMatch(/^INV-\d{6,}$/);

    // A new credential status, name, Chapter ID and price, and the old fees stopped.
    await finding(person.id, 'valid', day(30));
    await db
      .update(member)
      .set({ fullName: 'Changed Example', chapterId: `T-${tag()}` })
      .where(eq(member.id, person.id));
    await retireSchedule(db, president, { schedule, reason });
    expect(await billById(bill.id)).toEqual(bill);
    expect(await getInvoice(db, finance, bill.reference)).toMatchObject({
      beneficiary: person.name,
      chapterId: null,
      billing: 'due',
      balanceMinor: 30_000n,
    });
    // Issued is not received.
    expect(await statusOf(person.id)).toBe('pending');
    expect(await auditOf('invoice', bill.id)).toMatchObject([
      { action: 'invoice.issued', actorId: finance.userId },
    ]);
  });

  it('refuse an outdated, future, stopped or unapproved fee', async () => {
    const person = await approvedApplicant();
    const hold = (schedule: string) => holdsOf(dues(person.id, schedule));
    const later = await approvedFees(threeTiers, { effectiveFrom: day(1) });
    expect(await hold(later)).toEqual(['no_fees']);
    const ended = await approvedFees(threeTiers, { effectiveFrom: day(-9), effectiveTo: day(-1) });
    expect(await hold(ended)).toEqual(['no_fees']);
    const unapproved = await draft();
    expect(await hold(unapproved)).toEqual(['no_fees']);
    await sendFees(unapproved);
    expect(await hold(unapproved)).toEqual(['no_fees']);
    const stopped = await approvedFees();
    await retireSchedule(db, president, { schedule: stopped, reason });
    expect(await hold(stopped)).toEqual(['no_fees']);
    const past = await approvedFees(threeTiers, { dueDays: '', dueOn: day(-1) });
    expect(await hold(past)).toEqual(['due_date_passed']);
    const choices = await getFeeChoices(db, finance);
    for (const id of [later, ended, unapproved, stopped])
      expect(choices.years.map((one) => one.id)).not.toContain(id);
  });

  it('are refused if the fee, the evidence or the form changed after the preview', async () => {
    const person = await approvedApplicant();
    const first = await approvedFees();
    const input = dues(person.id, first);
    const { token } = await previewInvoice(db, finance, input);
    expect(await refusal(issueInvoice(db, finance, { ...input, token: 'f'.repeat(64) }))).toBe(
      'changed',
    );
    expect(
      await refusal(
        issueInvoice(db, finance, { ...input, payerKind: 'person', payerName: 'Else', token }),
      ),
    ).toBe('changed');
    await finding(person.id, 'valid', day(30));
    expect(await refusal(issueInvoice(db, finance, { ...input, token }))).toBe('changed');
    const again = await previewInvoice(db, finance, input);
    await retireSchedule(db, president, { schedule: first, reason });
    expect(await refusal(issueInvoice(db, finance, { ...input, token: again.token }))).toBe('held');
    expect(await db.$count(invoice, eq(invoice.memberId, person.id))).toBe(0);
  });

  it('have one reference each, and one set of dues for a person and year', async () => {
    const schedule = await approvedFees();
    const people = await Promise.all(Array.from({ length: 6 }, () => approvedApplicant()));
    const bills = await Promise.all(people.map((person) => issue(dues(person.id, schedule))));
    expect(new Set(bills.map((bill) => bill.reference)).size).toBe(6);

    const [first] = people;
    expect(await holdsOf(dues(first!.id, schedule))).toEqual(['already_invoiced']);
    const other = await approvedApplicant();
    const input = dues(other.id, schedule);
    const { token } = await previewInvoice(db, finance, input);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => refusal(issueInvoice(db, finance, { ...input, token }))),
    );
    expect(results.filter((result) => result === 'accepted')).toHaveLength(1);
    expect(await db.$count(invoice, eq(invoice.memberId, other.id))).toBe(1);
  });

  it('are voided with a reason and replaced, and nothing is lost', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant();
    const bill = await issue(dues(person.id, schedule));
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason: '' }))).toBe(
      'invalid_input',
    );
    expect(
      await refusal(
        voidInvoice(db, { ...finance, confirmedAt: null }, { invoice: bill.id, reason }),
      ),
    ).toBe('confirmation_needed');
    const replacing = dues(person.id, schedule, { replaces: bill.id });
    expect(await refusal(previewInvoice(db, finance, replacing))).toBe('not_open');
    await voidInvoice(db, finance, { invoice: bill.id, reason });
    expect(await refusal(voidInvoice(db, finance, { invoice: bill.id, reason }))).toBe('not_open');
    const next = await issue(replacing);
    expect(next.reference).not.toBe(bill.reference);
    expect(await refusal(previewInvoice(db, finance, replacing))).toBe('already_replaced');
    expect(await getInvoice(db, finance, bill.reference)).toMatchObject({
      status: 'void',
      voidReason: reason,
      replacedBy: next.reference,
      billing: null,
      totalMinor: 30_000n,
    });
    expect(await getInvoice(db, finance, next.reference)).toMatchObject({
      replaces: bill.reference,
    });
    const someone = await approvedApplicant();
    expect(
      await refusal(previewInvoice(db, finance, dues(someone.id, schedule, { replaces: bill.id }))),
    ).toBe('not_open');

    await pay(next.id, 100n);
    expect(await refusal(voidInvoice(db, finance, { invoice: next.id, reason }))).toBe('has_money');
  });

  it('are closed, and activate nobody, while the setting is closed', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant({ chapterId: true });
    const input = dues(person.id, schedule);
    const bill = await issue(input);
    await pay(bill.id, bill.totalMinor);
    settings.current = { ...settings.current, INVOICES_MODE: 'closed' };
    const other = await approvedApplicant();
    const { token } = await previewInvoice(db, finance, dues(other.id, schedule));
    expect(await refusal(issueInvoice(db, finance, { ...dues(other.id, schedule), token }))).toBe(
      'closed',
    );
    expect(await activateIfReady(db, person.id)).toEqual({ outcome: 'held', holds: ['closed'] });
    expect(await activateWaiting(db)).toBe(0);
  });
});

describe('other purposes', () => {
  it('are itemised from approved fees and never touch a membership', async () => {
    const schedule = await approvedFees([
      { code: 'A', purpose: 'event', amount: '10' },
      { code: 'B', purpose: 'other', amount: '2.50' },
    ]);
    const person = await approvedApplicant({ chapterId: true });
    const lines = [
      { rule: (await ruleOf(schedule, 'A')).id, quantity: 1 },
      { rule: (await ruleOf(schedule, 'B')).id, quantity: 3 },
    ];
    const bill = await issue({ member: person.id, kind: 'other', lines });
    expect(bill).toMatchObject({ totalMinor: 1_750n, renewalYear: null, tierCode: null });
    await pay(bill.id, bill.totalMinor);
    expect(await activateIfReady(db, person.id)).toEqual({
      outcome: 'held',
      holds: ['no_invoice'],
    });
    expect(await statusOf(person.id)).toBe('pending');
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, person.id))).toBe(0);
  });

  it('cannot carry dues, a made-up price, or fees from two schedules', async () => {
    const person = await existing('active');
    const other = tag();
    const mixed = await approvedFees([...threeTiers, { code: other, purpose: 'other' }]);
    const elsewhere = await approvedFees([{ code: 'P', purpose: 'other' }]);
    const input = (...lines: object[]) => ({ member: person.id, kind: 'other', lines });
    const o = { rule: (await ruleOf(mixed, other)).id, quantity: 1 };
    const v = { rule: (await ruleOf(mixed, 'V')).id, quantity: 1 };
    const p = { rule: (await ruleOf(elsewhere, 'P')).id, quantity: 1 };
    const look = (...lines: object[]) => refusal(previewInvoice(db, finance, input(...lines)));
    expect(await look()).toBe('no_lines');
    expect(await look(v)).toBe('invalid_input');
    expect(await look(o, p)).toBe('mixed_schedules');
    expect(await look(o, o)).toBe('invalid_input');
    for (const quantity of [0, -1, 1.5, 101])
      expect(await look({ ...o, quantity })).toBe('invalid_input');
    const { bill } = await previewInvoice(db, finance, input({ ...o, unitMinor: 1, amount: '1' }));
    expect(bill!.totalMinor).toBe(10_000n);
  });
});

describe('activation', () => {
  it('follows one confirmed online payment, however often its notice arrives', async () => {
    settings.current = { ...settings.current, PAYMENTS_MODE: 'mock' };
    const secret = 'whsec_invented_for_tests_only_0001';
    const root = await mkdtemp(path.join(tmpdir(), 'icf-activate-'));
    const gateway = new MockPaymentGateway(root);
    const person = await approvedApplicant({ chapterId: true });
    const schedule = await approvedFees();
    const bill = await issue(dues(person.id, schedule));
    const reference = await startPayment(db, gateway, person.actor, { invoice: bill.id });
    const { body, signature } = practiceNotice(reference, secret);
    const deliver = () => receiveNotice(db, 'mock', secret, Buffer.from(body), signature);
    const follow = async () => {
      await Promise.all(Array.from({ length: 10 }, deliver));
      const [notice] = await db
        .select()
        .from(providerEvent)
        .where(eq(providerEvent.providerReference, reference));
      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          processNotice(db, gateway, notice!.id).catch((error: { code: string }) => error.code),
        ),
      );
      await Promise.all(Array.from({ length: 5 }, () => activateIfReady(db, person.id)));
      return new Set(results);
    };
    // A signed notice alone activates nobody.
    expect(await follow()).toEqual(new Set(['not_final']));
    expect(await statusOf(person.id)).toBe('pending');

    await gateway.settle(reference, 'succeeded');
    expect(await follow()).toEqual(new Set(['posted']));
    expect(await statusOf(person.id)).toBe('active');
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, person.id))).toBe(1);
    expect(
      (await auditOf('member', person.id)).filter((row) => row.action === 'membership.activated'),
    ).toHaveLength(1);
    expect(await getInvoice(db, finance, bill.reference)).toMatchObject({
      billing: 'paid',
      receipts: [{ amountMinor: bill.totalMinor }],
    });
    await rm(root, { recursive: true, force: true });
  });

  it('waits for the whole of the dues, then happens once, with its proof', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant({ chapterId: true });
    const held = async (...holds: string[]) => {
      expect(await activateIfReady(db, person.id)).toEqual({ outcome: 'held', holds });
      expect(await statusOf(person.id)).toBe('pending');
      expect(await getActivationHolds(db, director, person.id)).toEqual(holds);
    };
    await held('no_invoice');
    const bill = await issue(dues(person.id, schedule));
    await held('not_settled');
    await pay(bill.id, bill.totalMinor - 1n);
    await held('not_settled');
    await pay(bill.id, 1n);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => activateIfReady(db, person.id)),
    );
    expect(results.filter((result) => result.outcome === 'activated')).toHaveLength(1);
    expect(await statusOf(person.id)).toBe('active');
    const terms = await db
      .select()
      .from(membershipTerm)
      .where(eq(membershipTerm.memberId, person.id));
    expect(terms).toMatchObject([
      { tierCode: 'NONE', startsOn: `${year}-01-01`, endsOn: `${year}-12-31` },
    ]);
    expect(
      await db
        .select()
        .from(membershipActivation)
        .where(eq(membershipActivation.memberId, person.id)),
    ).toMatchObject([{ invoiceId: bill.id, termId: terms[0]!.id, settledMinor: 30_000n }]);
    expect(await getActiveRoles(db, person.actor.userId)).toContain('member');
    expect(
      (await auditOf('member', person.id)).filter((row) => /activated/.test(row.action)),
    ).toMatchObject([{ action: 'membership.activated', actorId: null }]);
    expect(
      await db.$count(
        notification,
        and(eq(notification.targetId, person.id), eq(notification.kind, 'membership.activated')),
      ),
    ).toBe(1);
    expect(await getActivationHolds(db, director, person.id)).toBeNull();
  });

  it('is held without a Chapter ID, then done by the worker once there is one', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant();
    const bill = await issue(dues(person.id, schedule));
    await pay(bill.id, bill.totalMinor);
    expect(await activateIfReady(db, person.id)).toEqual({
      outcome: 'held',
      holds: ['no_chapter_id'],
    });
    await db
      .update(member)
      .set({ chapterId: `T-${tag()}` })
      .where(eq(member.id, person.id));
    expect(await activateWaiting(db)).toBeGreaterThanOrEqual(1);
    expect(await statusOf(person.id)).toBe('active');
  });

  it('stops for a person to look when the evidence changed after the invoice', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant({ chapterId: true });
    const bill = await issue(dues(person.id, schedule));
    await pay(bill.id, bill.totalMinor);
    await finding(person.id, 'claimed');
    expect(await activateIfReady(db, person.id)).toEqual({ outcome: 'held', holds: ['evidence'] });
    await finding(person.id, 'valid', day(30));
    expect(await activateIfReady(db, person.id)).toEqual({
      outcome: 'held',
      holds: ['tier_changed'],
    });
    expect(await billById(bill.id)).toMatchObject({ tierCode: 'NONE', totalMinor: 30_000n });
    await finding(person.id, 'not_claimed');
    expect(await activateIfReady(db, person.id)).toEqual({ outcome: 'activated' });
  });

  it('does not count a void invoice, or an exemption that has no approved rule', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant({ chapterId: true });
    const first = await issue(dues(person.id, schedule));
    await voidInvoice(db, finance, { invoice: first.id, reason });
    expect(await refusal(pay(first.id, first.totalMinor))).toContain('issued invoice');
    expect(await activateIfReady(db, person.id)).toMatchObject({ holds: ['no_invoice'] });

    const second = await issue(dues(person.id, schedule, { replaces: first.id }));
    const [request] = await db
      .insert(approvalRequest)
      .values({
        kind: 'adjustment',
        requiredApprovals: 1,
        requestedBy: finance.userId,
        reason,
      })
      .returning();
    const [waiver] = await db
      .insert(adjustment)
      .values({
        reference: randomUUID(),
        kind: 'exemption',
        invoiceId: second.id,
        amountMinor: second.totalMinor,
        currency: 'NGN',
        reason,
        approvalRequestId: request!.id,
      })
      .returning();
    await db.insert(approvalDecision).values({
      requestId: request!.id,
      decidedBy: president.userId,
      actingRole: 'president',
      decision: 'approved',
      reason,
    });
    await db
      .update(adjustment)
      .set({ postedAt: new Date(), postedBy: finance.userId })
      .where(eq(adjustment.id, waiver!.id));
    expect(await getInvoice(db, finance, second.reference)).toMatchObject({ billing: 'exempt' });
    expect(await activateIfReady(db, person.id)).toMatchObject({ holds: ['not_settled'] });
  });

  it('does not restart an active or lapsed member', async () => {
    for (const status of ['active', 'lapsed', 'suspended', 'closed'] as const)
      expect(await activateIfReady(db, (await existing(status)).id)).toEqual({
        outcome: 'not_pending',
      });
    expect(await activateIfReady(db, randomUUID())).toEqual({ outcome: 'not_pending' });
  });
});

describe('access', () => {
  it('is checked again by every command and list, for every role', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant();
    const bill = await issue(dues(person.id, schedule));
    const id = { schedule };
    const drafters: Role[] = ['finance_director', 'membership_director'];
    const readers: Role[] = [...drafters, 'president'];
    const billing: Role[] = ['membership_director', 'membership_support'];
    const checks: [string, Role[], (actor: Actor) => Promise<unknown>][] = [
      ['listSchedules', readers, (actor) => listSchedules(db, actor)],
      ['getSchedule', readers, (actor) => getSchedule(db, actor, schedule)],
      ['createSchedule', drafters, (actor) => createSchedule(db, actor, {})],
      ['copySchedule', drafters, (actor) => copySchedule(db, actor, {})],
      ['updateSchedule', drafters, (actor) => updateSchedule(db, actor, id)],
      ['addFee', drafters, (actor) => addFee(db, actor, id)],
      ['removeFee', drafters, (actor) => removeFee(db, actor, id)],
      ['submitSchedule', drafters, (actor) => submitSchedule(db, actor, id)],
      ['withdrawSchedule', drafters, (actor) => withdrawSchedule(db, actor, id)],
      ['decideSchedule', ['president'], (actor) => decideSchedule(db, actor, id)],
      ['retireSchedule', ['president'], (actor) => retireSchedule(db, actor, id)],
      ['getFeeChoices', ['finance_director'], (actor) => getFeeChoices(db, actor)],
      ['findBeneficiaries', ['finance_director'], (actor) => findBeneficiaries(db, actor, 'Pe')],
      ['listWaiting', ['finance_director'], (actor) => listWaitingForInvoice(db, actor)],
      ['previewInvoice', ['finance_director'], (actor) => previewInvoice(db, actor, {})],
      ['issueInvoice', ['finance_director'], (actor) => issueInvoice(db, actor, {})],
      ['voidInvoice', ['finance_director'], (actor) => voidInvoice(db, actor, {})],
      [
        'listInvoices',
        ['finance_director'],
        (actor) => listInvoices(db, actor, { q: '', status: '', page: 1 }),
      ],
      ['getInvoice', ['finance_director'], (actor) => getInvoice(db, actor, bill.reference)],
      ['getDuesOutlook', billing, (actor) => getDuesOutlook(db, actor, person.id)],
      ['getActivationHolds', billing, (actor) => getActivationHolds(db, actor, person.id)],
      ['listOwnInvoices', ['applicant', 'member'], (actor) => listOwnInvoices(db, actor)],
    ];
    for (const [name, allowed, call] of checks)
      for (const role of roles) {
        const result = await refusal(call(actorWith([role], { userId: 'nobody' })));
        expect(result === 'not_allowed', `${name} by ${role}`).toBe(!allowed.includes(role));
      }
    const unverified = { ...finance, mfaVerified: false };
    expect(await refusal(getInvoice(db, unverified, bill.reference))).toBe('not_allowed');
  });

  it('shows people their own invoices only, and nothing to those whose membership ended', async () => {
    const other = tag();
    const schedule = await approvedFees([{ code: other, purpose: 'other' }]);
    const lines = [{ rule: (await ruleOf(schedule, other)).id, quantity: 1 }];
    const [one, two] = [await existing('active'), await existing('lapsed')];
    const first = await issue({ member: one.id, kind: 'other', lines });
    const second = await issue({ member: two.id, kind: 'other', lines });
    const seen = async (actor: Actor) =>
      (await listOwnInvoices(db, actor))?.map((bill) => bill.reference);
    expect(await seen(one.actor)).toEqual([first.reference]);
    expect(await seen(two.actor)).toEqual([second.reference]);
    expect(await seen(await as('member'))).toEqual([]);
    expect(JSON.stringify(await listOwnInvoices(db, one.actor), (_, v) => String(v))).not.toContain(
      finance.userId,
    );
    expect(await seen((await existing('suspended')).actor)).toBeUndefined();
    const applicant = await approvedApplicant();
    const mine = await issue(dues(applicant.id, await approvedFees()));
    expect(await seen(applicant.actor)).toEqual([mine.reference]);
  });

  it('stops Finance from billing or voiding for themselves', async () => {
    const other = tag();
    const schedule = await approvedFees([{ code: other, purpose: 'other' }]);
    const lines = [{ rule: (await ruleOf(schedule, other)).id, quantity: 1 }];
    const own = await existing('active');
    const both = actorWith(['finance_director', 'member'], { userId: own.actor.userId });
    const input = { member: own.id, kind: 'other', lines };
    expect(await refusal(previewInvoice(db, both, input))).toBe('own_record');
    const bill = await issue(input);
    expect(await refusal(voidInvoice(db, both, { invoice: bill.id, reason }))).toBe('own_record');
  });
});

describe('the database itself', () => {
  /** As the app's own database role, going around the code. */
  const direct = (statement: ReturnType<typeof sql>) => refusal(db.execute(statement));

  it('refuses a short cut to an active membership', async () => {
    const schedule = await approvedFees();
    const person = await approvedApplicant({ chapterId: true });
    const step = {
      memberId: person.id,
      fromStatus: 'pending',
      toStatus: 'active',
      reason,
    } as const;
    expect(await refusal(db.insert(chapterStatusChange).values(step))).toContain(
      'only through an activation',
    );
    const bill = await issue(dues(person.id, schedule));
    const [term] = await db
      .insert(membershipTerm)
      .values({
        memberId: person.id,
        tierCode: 'NONE',
        startsOn: `${year}-01-01`,
        endsOn: `${year}-12-31`,
      })
      .returning();
    const [applied] = (
      await db.execute<{ id: string }>(
        sql`select id from application where member_id = ${person.id}`,
      )
    ).rows;
    const proof = {
      memberId: person.id,
      invoiceId: bill.id,
      applicationId: applied!.id,
      termId: term!.id,
      settledMinor: bill.totalMinor,
      currency: 'NGN',
    };
    const activate = (more: object = {}) =>
      refusal(db.insert(membershipActivation).values({ ...proof, ...more }));
    expect(await activate()).toContain('not settled');
    await pay(bill.id, bill.totalMinor);
    expect(await activate({ settledMinor: 1n })).toContain('not settled');
    const other = await approvedApplicant({ chapterId: true });
    expect(await activate({ memberId: other.id })).toContain('of this member');
    // Everything is right, but the status was not changed with it.
    expect(await activate()).toContain('must change the Chapter status');
    expect(await statusOf(person.id)).toBe('pending');
    expect(await direct(sql`update membership_activation set settled_minor = 1`)).toContain(
      'permission denied',
    );
  });

  it('refuses an invoice that does not follow the approved fees and evidence', async () => {
    const other = tag();
    const schedule = await approvedFees([...threeTiers, { code: other, purpose: 'other' }]);
    const person = await approvedApplicant();
    const good = await issue(dues(person.id, schedule));
    await voidInvoice(db, finance, { invoice: good.id, reason });
    const [n, v, o] = await Promise.all(['N', 'V', other].map((code) => ruleOf(schedule, code)));
    /** The same invoice again, with one thing wrong. */
    const forge = (more: Partial<typeof invoice.$inferInsert>, rules = [n!], price?: bigint) =>
      refusal(
        db.transaction(async (tx) => {
          const total = rules.reduce((sum, rule) => sum + (price ?? rule.amountMinor), 0n);
          const [row] = await tx
            .insert(invoice)
            .values({
              ...good,
              id: undefined,
              reference: randomUUID(),
              status: 'draft',
              voidedAt: null,
              voidedBy: null,
              voidReason: null,
              issuedAt: null,
              totalMinor: total,
              ...more,
            })
            .returning();
          for (const [index, rule] of rules.entries())
            await tx.execute(sql`insert into invoice_line
              (invoice_id, position, purpose, fee_rule_id, description, unit_minor, amount_minor)
              values (${row!.id}, ${index + 1}, ${rule.purpose}, ${rule.id}, 'x', ${price ?? rule.amountMinor}, ${price ?? rule.amountMinor})`);
          await tx
            .update(invoice)
            .set({ status: 'issued', issuedAt: new Date() })
            .where(eq(invoice.id, row!.id));
          throw new Error('would be accepted');
        }),
      );
    expect(await forge({})).toBe('would be accepted');
    expect(await forge({}, [n!], 1n)).toContain('approved fee schedule');
    expect(await forge({}, [v!])).toContain('evidence about this member');
    expect(await forge({ tierCode: 'VALID' }, [v!])).toContain('evidence about this member');
    expect(await forge({}, [n!, o!])).toContain('invoice of their own');
    expect(await forge({ renewalYear: 2000 })).toContain('membership year');
    expect(await forge({ dueOn: day(15) })).toContain('due date');
    expect(await forge({ beneficiaryName: null })).toContain('who benefits');
    expect(await forge({}, [o!])).toContain('only dues');
    expect(await forge({ applicationId: null })).toContain('evidence about this member');
    const stranger = await approvedApplicant();
    expect(await forge({ memberId: stranger.id })).toContain('evidence about this member');
    await db.execute(sql`update fee_schedule set effective_to = ${day(0)} where id = ${schedule}`);
    expect(
      await direct(sql`update fee_schedule set effective_to = null where id = ${schedule}`),
    ).toContain('made longer');
    await retireSchedule(db, president, { schedule, reason });
    expect(await forge({})).toContain('approved fee schedule');
  });

  it('refuses fees that skip a rule, and a schedule taken from under its request', async () => {
    const id = await draft();
    await sendFees(id);
    expect(
      await direct(sql`update fee_schedule set approval_request_id = null where id = ${id}`),
    ).toContain('returned or withdrawn');
    expect(await direct(sql`delete from fee_rule where schedule_id = ${id}`)).toContain(
      'permission denied',
    );
    const rule = await ruleOf(id, 'V');
    expect(await direct(sql`select remove_draft_fee(${rule.id}, ${id})`)).toContain(
      'sent for approval',
    );

    /** Approves in the database only, with a real request and a real President. */
    const force = async (schedule: string) => {
      const [request] = await db
        .insert(approvalRequest)
        .values({
          kind: 'fee_schedule',
          requiredApprovals: 1,
          requestedBy: director.userId,
          reason,
        })
        .returning();
      await db
        .update(feeSchedule)
        .set({ approvalRequestId: request!.id })
        .where(eq(feeSchedule.id, schedule));
      await db.insert(approvalDecision).values({
        requestId: request!.id,
        decidedBy: president.userId,
        actingRole: 'president',
        decision: 'approved',
        reason,
      });
      return refusal(
        db
          .update(feeSchedule)
          .set({ status: 'approved', approvedAt: new Date() })
          .where(eq(feeSchedule.id, schedule)),
      );
    };
    const zero = await draft([{ code: 'Z', purpose: 'other' }]);
    await db.update(feeRule).set({ amountMinor: 0n }).where(eq(feeRule.scheduleId, zero));
    expect(await force(zero)).toContain('fee of zero');
    expect(await force(await draft([]))).toContain('at least one fee');
    const shared = await draft([threeTiers[0]!, { tierCode: 'B', globalStatuses: ['valid'] }]);
    expect(await force(shared)).toContain('same conditions');
    const code = tag();
    await approvedFees([{ code, purpose: 'other' }]);
    expect(await force(await draft([{ code, purpose: 'other' }]))).toContain('same days');
    expect(await force(await draft())).toBe('accepted');
  });
});
