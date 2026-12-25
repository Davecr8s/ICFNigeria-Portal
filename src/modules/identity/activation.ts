import { and, eq, isNotNull, sql } from 'drizzle-orm';
import {
  approvedApplication,
  chooseTier,
  invoicesOpen,
  readEvidence,
  rulesOf,
} from '@/modules/finance';
import type { Database, Executor } from '@/platform/database/client';
import {
  chapterStatusChange,
  invoice,
  invoiceBalance,
  member,
  membershipActivation,
  membershipTerm,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import type { Actor } from '@/platform/permissions/policy';
import { audit, authorise, giveMemberRole, mergesOf, today, type MemberRow } from './shared';

/** What a pending member still needs. DRAFT until ICF Nigeria confirms every condition (D03). */
export type ActivationHold =
  | 'closed'
  | 'joined'
  | 'not_approved'
  | 'evidence'
  | 'no_invoice'
  | 'not_settled'
  | 'tier_changed'
  | 'no_chapter_id'
  | 'term_over'
  | 'has_term';

/**
 * Checks every condition again, now. An invoice is not a payment, and an exemption is not one either until
 * its rule is decided (D07). Paying for another purpose changes nothing here.
 */
async function checkActivation(db: Executor, person: MemberRow) {
  const holds: ActivationHold[] = [];
  if (!invoicesOpen()) holds.push('closed');
  if ((await mergesOf(db, person.id)).joinedTo) holds.push('joined');
  const approved = await approvedApplication(db, person.id);
  if (!approved) holds.push('not_approved');
  if (!person.chapterId) holds.push('no_chapter_id');
  const evidence = await readEvidence(db, person.id, today());
  if (evidence.hold) holds.push('evidence');
  const bills = await db
    .select({ bill: invoice, settledMinor: invoiceBalance.allocatedMinor })
    .from(invoice)
    .innerJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .where(and(eq(invoice.memberId, person.id), isNotNull(invoice.renewalYear)))
    .orderBy(invoice.renewalYear);
  const settled = bills.find((row) => row.settledMinor >= row.bill.totalMinor);
  if (!settled) {
    holds.push(bills.length ? 'not_settled' : 'no_invoice');
    return { holds, proof: null };
  }
  const { bill, settledMinor } = settled;
  if (evidence.hold === null) {
    // The invoice never changes, even if the evidence now leads to another tier. A person must look at it.
    const rules = await rulesOf(db, [bill.feeScheduleId!]);
    const tier = chooseTier(rules, 'membership', evidence.status);
    if (typeof tier === 'string' || tier.annual.tierCode !== bill.tierCode)
      holds.push('tier_changed');
  }
  if (bill.termEndsOn! < today()) holds.push('term_over');
  const overlapping = await db.$count(
    membershipTerm,
    and(
      eq(membershipTerm.memberId, person.id),
      sql`daterange(${membershipTerm.startsOn}, coalesce(${membershipTerm.endedEarlyOn}, ${membershipTerm.endsOn}), '[]')
        && daterange(${bill.termStartsOn}::date, ${bill.termEndsOn}::date, '[]')`,
    ),
  );
  if (overlapping) holds.push('has_term');
  if (holds.length || evidence.hold !== null || !approved) return { holds, proof: null };
  return {
    holds,
    proof: { bill, settledMinor, applicationId: approved.id, checkId: evidence.checkId },
  };
}

export type ActivationResult =
  | { outcome: 'activated' }
  | { outcome: 'not_pending' }
  | { outcome: 'held'; holds: ActivationHold[] };

/**
 * Makes a pending member active if, and only if, every condition is met: the term, the proof, the status
 * change, member access, the audit entry and the message are written together or not at all. Nobody presses a
 * button for this. Payment posting calls it (P18), and the worker looks again for conditions met later.
 */
export async function activateIfReady(db: Database, memberId: string): Promise<ActivationResult> {
  return db.transaction(async (tx) => {
    const [person] = await tx.select().from(member).where(eq(member.id, memberId)).for('update');
    if (!person || person.chapterStatus !== 'pending') return { outcome: 'not_pending' };
    const { holds, proof } = await checkActivation(tx, person);
    if (!proof) return { outcome: 'held', holds };
    const { bill, settledMinor, applicationId, checkId } = proof;
    const [term] = await tx
      .insert(membershipTerm)
      .values({
        memberId,
        tierCode: bill.tierCode!,
        startsOn: bill.termStartsOn!,
        endsOn: bill.termEndsOn!,
      })
      .returning({ id: membershipTerm.id });
    const [activation] = await tx
      .insert(membershipActivation)
      .values({
        memberId,
        invoiceId: bill.id,
        applicationId,
        termId: term!.id,
        globalStatusCheckId: checkId,
        settledMinor,
        currency: bill.currency,
      })
      .returning({ id: membershipActivation.id });
    const why = `Application approved and invoice ${bill.reference} settled`;
    await tx.insert(chapterStatusChange).values({
      memberId,
      fromStatus: 'pending',
      toStatus: 'active',
      reason: why,
      changedAt: new Date(),
    });
    if (person.userId) await giveMemberRole(tx, null, person.userId, 'Membership activated');
    await audit(tx, null, memberId, 'membership.activated', {
      reason: why,
      metadata: { activation: activation!.id, invoice: bill.id, term: term!.id },
    });
    if (person.userId)
      await queueMessage(tx, {
        kind: 'membership.activated',
        to: person.userId,
        about: ['member', memberId],
        key: activation!.id,
      });
    return { outcome: 'activated' };
  });
}

/** Pending members whose dues are settled, for example because a missing condition was met after the payment. */
export async function activateWaiting(db: Database): Promise<number> {
  if (!invoicesOpen()) return 0;
  const rows = await db
    .selectDistinct({ id: member.id })
    .from(member)
    .innerJoin(invoiceBalance, eq(invoiceBalance.memberId, member.id))
    .innerJoin(invoice, eq(invoice.id, invoiceBalance.invoiceId))
    .where(
      and(
        eq(member.chapterStatus, 'pending'),
        isNotNull(member.chapterId),
        isNotNull(invoice.renewalYear),
        sql`${invoiceBalance.allocatedMinor} >= ${invoiceBalance.totalMinor}`,
      ),
    );
  let activated = 0;
  for (const { id } of rows)
    if ((await activateIfReady(db, id)).outcome === 'activated') activated += 1;
  return activated;
}

/** For Membership: what a pending member still needs. Null for anyone who is not pending. */
export async function getActivationHolds(
  db: Database,
  actor: Actor,
  memberId: string,
): Promise<ActivationHold[] | null> {
  authorise(actor, 'billing_status:view');
  const [person] = await db.select().from(member).where(eq(member.id, memberId));
  if (!person || person.chapterStatus !== 'pending') return null;
  return (await checkActivation(db, person)).holds;
}
