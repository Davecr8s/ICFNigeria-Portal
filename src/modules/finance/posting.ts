import { eq, sql } from 'drizzle-orm';
import type { Database } from '@/platform/database/client';
import {
  allocation,
  invoice,
  invoiceBalance,
  member,
  payment,
  paymentAttempt,
  receipt,
  type postingHolds,
} from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import { queueMessage } from '@/platform/messages/queue';
import { audit } from './shared';

export type PostingHold = (typeof postingHolds)[number];

/**
 * The only way an online payment is posted. The notice, the page of the member and the worker all end here, in any
 * order and as often as they like: the invoice and the attempt are locked, and one attempt gives one payment.
 * Payment, share of the invoice, receipt number, audit entry, message and the look at the membership are written
 * together or not at all, so both jobs can only run once the payment is there.
 *
 * Money that the invoice does not need is held. What becomes of it is not decided (D07).
 * Null: the provider has not confirmed this attempt.
 */
export async function postPayment(
  db: Database,
  attemptId: string,
): Promise<'posted' | PostingHold | null> {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({ invoiceId: paymentAttempt.invoiceId })
      .from(paymentAttempt)
      .where(eq(paymentAttempt.id, attemptId));
    if (!found) return null;
    // Invoice first, as everywhere, so that two commands never wait for each other.
    const [bill] = await tx
      .select()
      .from(invoice)
      .where(eq(invoice.id, found.invoiceId))
      .for('update');
    const [attempt] = await tx
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.id, attemptId))
      .for('update');
    if (attempt!.status !== 'verified') return null;
    if (await tx.$count(payment, eq(payment.attemptId, attemptId))) return 'posted';

    const [balance] = await tx
      .select()
      .from(invoiceBalance)
      .where(eq(invoiceBalance.invoiceId, bill!.id));
    const hold: PostingHold | null =
      bill!.status !== 'issued'
        ? 'not_issued'
        : balance!.balanceMinor < attempt!.amountMinor
          ? 'over_balance'
          : null;
    if (hold !== attempt!.holdReason)
      await tx
        .update(paymentAttempt)
        .set({ holdReason: hold })
        .where(eq(paymentAttempt.id, attemptId));
    if (hold) {
      if (hold !== attempt!.holdReason)
        await audit(tx, null, ['payment_attempt', attemptId], 'payment.held', {
          metadata: { reference: attempt!.providerReference, invoice: bill!.reference, why: hold },
        });
      return hold;
    }

    const { amountMinor, currency } = attempt!;
    const [paid] = await tx
      .insert(payment)
      .values({
        reference: attempt!.providerReference,
        channel: 'gateway',
        provider: attempt!.provider,
        externalReference: attempt!.providerReference,
        attemptId,
        payerId: attempt!.payerId,
        amountMinor,
        currency,
        paidAt: attempt!.reportedPaidAt ?? attempt!.settledAt!,
        verifiedAt: attempt!.settledAt!,
      })
      .returning({ id: payment.id });
    const [applied] = await tx
      .insert(allocation)
      .values({ paymentId: paid!.id, invoiceId: bill!.id, amountMinor, currency })
      .returning({ id: allocation.id });
    const number = await tx.execute<{ n: string }>(
      sql`select nextval('receipt_number')::text as n`,
    );
    const reference = `RCT-${number.rows[0]!.n.padStart(6, '0')}`;
    const [proof] = await tx
      .insert(receipt)
      .values({ reference, allocationId: applied!.id })
      .returning({ id: receipt.id });
    await audit(tx, null, ['payment', paid!.id], 'payment.posted', {
      metadata: {
        attempt: attemptId,
        invoice: bill!.reference,
        receipt: reference,
        late: attempt!.late,
      },
    });
    const [person] = await tx
      .select({ userId: member.userId })
      .from(member)
      .where(eq(member.id, bill!.memberId));
    if (person!.userId)
      await queueMessage(tx, {
        kind: 'payment.received',
        to: person!.userId,
        about: ['receipt', proof!.id],
        key: proof!.id,
      });
    await enqueue(tx, 'membership.update', { memberId: bill!.memberId });
    return 'posted';
  });
}
