import { and, desc, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/platform/database/client';
import {
  adjustment,
  invoice,
  invoiceBalance,
  member,
  membershipReview,
  user,
} from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { IdentityError } from './errors';
import { audit, authorise, lockMember, parse, reason } from './shared';
import { mostShown } from '@/platform/limits';

const rows = (db: Database, wanted: SQL) =>
  db
    .select({
      id: membershipReview.id,
      memberId: member.id,
      name: member.fullName,
      chapterId: member.chapterId,
      chapterStatus: member.chapterStatus,
      memberUserId: member.userId,
      year: invoice.renewalYear,
      invoice: invoice.reference,
      // Membership sees that dues are open, and why, but no amount.
      billing: invoiceBalance.billingStatus,
      cause: sql<'refund' | 'chargeback' | 'reversal'>`${adjustment.kind}`,
      openedAt: membershipReview.openedAt,
      closedAt: membershipReview.closedAt,
      closedBy: user.name,
      outcome: membershipReview.outcome,
      note: membershipReview.note,
    })
    .from(membershipReview)
    .innerJoin(member, eq(member.id, membershipReview.memberId))
    .innerJoin(invoice, eq(invoice.id, membershipReview.invoiceId))
    .innerJoin(adjustment, eq(adjustment.id, membershipReview.adjustmentId))
    .leftJoin(invoiceBalance, eq(invoiceBalance.invoiceId, invoice.id))
    .leftJoin(user, eq(user.id, membershipReview.closedBy))
    .where(wanted);

/** Memberships whose dues went back after they counted. The oldest open one first, then the latest closed ones. */
export async function listReviews(db: Database, actor: Actor) {
  authorise(actor, 'membership_review:view');
  const show = ({ memberUserId, ...row }: Awaited<ReturnType<typeof rows>>[number]) => ({
    ...row,
    isOwn: memberUserId === actor.userId,
  });
  const open = await rows(db, isNull(membershipReview.closedAt))
    .orderBy(membershipReview.openedAt)
    .limit(mostShown);
  const closed = await rows(db, isNotNull(membershipReview.closedAt))
    .orderBy(desc(membershipReview.closedAt))
    .limit(20);
  return { open: open.map(show), closed: closed.map(show) };
}
export type ReviewView = Awaited<ReturnType<typeof listReviews>>['open'][number];

export async function countReviews(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'membership_review:view');
  return db.$count(membershipReview, isNull(membershipReview.closedAt));
}

/**
 * Records what Membership decided. It changes no status: a suspension still needs its own request and a second
 * person. DRAFT until D07 and D28.
 */
export async function closeReview(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'membership_review:close');
  const data = parse(
    z.object({ review: z.uuid(), outcome: z.enum(['kept', 'status_change']), note: reason }),
    input,
  );
  await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ memberId: membershipReview.memberId })
      .from(membershipReview)
      .where(eq(membershipReview.id, data.review));
    if (!found) throw new IdentityError('not_found');
    const person = await lockMember(tx, found.memberId);
    if (person.userId === actor.userId) throw new IdentityError('own_record');
    const [closed] = await tx
      .update(membershipReview)
      .set({
        closedAt: new Date(),
        closedBy: actor.userId,
        outcome: data.outcome,
        note: data.note,
      })
      .where(and(eq(membershipReview.id, data.review), isNull(membershipReview.closedAt)))
      .returning({ id: membershipReview.id });
    if (!closed) throw new IdentityError('not_open');
    await audit(tx, actor.userId, person.id, 'membership_review.closed', {
      reason: data.note,
      metadata: { review: closed.id, outcome: data.outcome },
    });
  });
}
