import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Client } from 'pg';
import {
  addFee,
  createSchedule,
  decideSchedule,
  getSchedule,
  issueInvoice,
  previewInvoice,
  submitSchedule,
  type CheckoutRequest,
  type PaymentGateway,
} from '@/modules/finance';
import { getDatabase } from '@/platform/database/client';
import {
  allocation,
  bankEntry,
  bankStatement,
  chapterStatusChange,
  feeRule,
  invoice,
  member,
  payment,
} from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { actorWith } from '../actor';
import { createPerson } from './people';

const db = getDatabase();
const reason = 'A good reason';
const tag = () => randomUUID().slice(0, 8).toUpperCase();
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );

/** An invented bank transfer that Finance confirmed. The portal itself needs a proposal and two approvals. */
export async function payInvoice(
  confirmedBy: string,
  invoiceId: string,
  amountMinor: bigint,
  paidOn = day(0),
) {
  const name = randomUUID();
  const [statement] = await db
    .insert(bankStatement)
    .values({
      fileSha256: name.replaceAll('-', '').repeat(2),
      accountLabel: 'Invented',
      currency: 'NGN',
      startsOn: paidOn,
      endsOn: paidOn,
      openingMinor: 0n,
      closingMinor: amountMinor,
      importedBy: confirmedBy,
    })
    .returning();
  const [entry] = await db
    .insert(bankEntry)
    .values({
      statementId: statement!.id,
      lineNumber: 1,
      externalKey: name,
      bookedOn: paidOn,
      amountMinor,
      currency: 'NGN',
      narration: 'Invented',
    })
    .returning();
  const [paid] = await db
    .insert(payment)
    .values({
      reference: name,
      channel: 'bank_transfer',
      provider: 'invented',
      externalReference: name,
      bankEntryId: entry!.id,
      amountMinor,
      currency: 'NGN',
      paidAt: paidOn === day(0) ? new Date() : new Date(`${paidOn}T10:00:00+01:00`),
      verifiedAt: new Date(),
    })
    .returning();
  await db
    .insert(allocation)
    .values({ paymentId: paid!.id, invoiceId, amountMinor, currency: 'NGN' });
  return paid!;
}

/** An approved, invented fee of NGN 1,500.50 that is not dues. Returns its rule. */
export async function approvedWorkshop(finance: Actor, president: Actor) {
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
  return (await db.select().from(feeRule).where(eq(feeRule.scheduleId, schedule)))[0]!.id;
}

export async function memberPerson(status: 'active' | 'lapsed' | 'suspended' = 'active') {
  const actor = actorWith(['member'], { userId: (await createPerson('member')).id });
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()} Example`, chapterId: `T-${tag()}`, userId: actor.userId })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  return { actor, id: row!.id, name: row!.fullName };
}

export async function workshopInvoice(finance: Actor, rule: string, memberId: string, more = {}) {
  const input = { member: memberId, kind: 'other', lines: [{ rule, quantity: 1 }], ...more };
  const { token } = await previewInvoice(db, finance, input);
  const reference = await issueInvoice(db, finance, { ...input, token });
  return (await db.select().from(invoice).where(eq(invoice.reference, reference)))[0]!;
}

/** Only the owner of the test database can move the times of an attempt. */
export async function moveBack(owner: Client, reference: string, hours: number) {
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
export function pretend(more: Partial<PaymentGateway>) {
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
export const silent = pretend({
  startCheckout: async () => {
    throw new Error('socket closed');
  },
  verify: async () => {
    throw new Error('socket closed');
  },
});
