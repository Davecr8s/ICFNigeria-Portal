import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { expect, type Page } from '@playwright/test';
import { getDatabase } from '../../src/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  feeRule,
  feeSchedule,
} from '../../src/platform/database/schema';
import { createAccount } from './accounts';

export const tag = () => randomBytes(4).toString('hex');
const db = getDatabase();
export const card = (page: Page, title: string | RegExp) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title }) });

const day = (offset = 0) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );

/** Approved invented fees with one fee. ICF Nigeria has decided none of them (D02, D03). */
async function approvedSchedule(
  schedule_: Pick<
    typeof feeSchedule.$inferInsert,
    'name' | 'renewalYear' | 'termStartsOn' | 'termEndsOn'
  >,
  fee: Omit<typeof feeRule.$inferInsert, 'scheduleId' | 'code'>,
) {
  const drafter = await createAccount('finance_director');
  const president = await createAccount('president');
  await db.transaction(async (tx) => {
    const [schedule] = await tx
      .insert(feeSchedule)
      .values({
        ...schedule_,
        version: 1,
        currency: 'NGN',
        effectiveFrom: day(),
        dueDays: 14,
        draftedBy: drafter.id,
      })
      .returning();
    const this_ = eq(feeSchedule.id, schedule!.id);
    await tx.insert(feeRule).values({ ...fee, scheduleId: schedule!.id, code: tag() });
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'fee_schedule',
        requestedBy: drafter.id,
        requiredApprovals: 1,
        reason: 'Browser test',
      })
      .returning();
    await tx.update(feeSchedule).set({ approvalRequestId: request!.id }).where(this_);
    await tx.insert(approvalDecision).values({
      requestId: request!.id,
      decidedBy: president.id,
      actingRole: 'president',
      decision: 'approved',
      reason: 'Browser test',
    });
    await tx.update(feeSchedule).set({ status: 'approved', approvedAt: new Date() }).where(this_);
  });
}
/** A fee that is not dues, so that it touches no other test. */
export const approvedFee = (description: string) =>
  approvedSchedule(
    { name: `Invented ${description}` },
    { purpose: 'other', description, amountMinor: 250_050n },
  );
/** Dues for an invented year whose period has started. */
export const approvedDues = (
  name: string,
  renewalYear: number,
  purpose: 'membership' | 'renewal',
  status: 'not_claimed' | 'expired' | 'valid',
) =>
  approvedSchedule(
    { name, renewalYear, termStartsOn: day(-5), termEndsOn: day(300) },
    {
      purpose,
      description: `Invented ${purpose}`,
      amountMinor: 123_450n,
      tierCode: 'T1',
      tierName: 'Invented tier',
      globalStatuses: [status],
    },
  );
export async function issue(finance: Page, memberId: string, fee: string) {
  await finance.goto(`/staff/finance/invoices/new?member=${memberId}`);
  const other = card(finance, 'Something other than dues');
  await other.getByLabel(`How many: ${fee}`).fill('1');
  await other.getByRole('button', { name: 'Preview' }).click();
  await other.getByRole('button', { name: 'Issue this invoice' }).click();
  const title = finance.getByRole('heading', { level: 1, name: /^Invoice INV-\d+$/ });
  await expect(title).toBeVisible();
  return (await title.innerText()).replace('Invoice ', '');
}
