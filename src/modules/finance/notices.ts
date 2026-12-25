import { createHash } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, lt, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '@/platform/database/client';
import {
  exceptionClosure,
  invoice,
  paymentAttempt,
  providerEvent,
  type noticeHolds,
  type noticeOutcomes,
} from '@/platform/database/schema';
import { enqueue } from '@/platform/jobs/client';
import { JobError } from '@/platform/jobs/run';
import { logger } from '@/platform/logging/logger';
import type { Actor } from '@/platform/permissions/policy';
import { resolveNotices } from './corrections';
import { FinanceError } from './errors';
import { checkSignature } from './notice-signature';
import type { PaymentGateway } from './payment-gateway';
import { checkPayment, paymentsOpen, watchDays } from './payments';
import { audit, authorise, parse, reason } from './shared';

export type NoticeOutcome = (typeof noticeOutcomes)[number];
export type NoticeHold = (typeof noticeHolds)[number];

/** A payment notice is a few kilobytes. Anything larger is refused unread. */
export const largestNotice = 64 * 1024;

const text = z.string().regex(/^[A-Za-z0-9.=_-]{1,100}$/);
const idOf = z.union([text, z.number()]).optional().catch(undefined);
const envelope = z.object({
  event: z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/),
  data: z
    .looseObject({
      id: idOf,
      reference: idOf,
      transaction_reference: idOf,
      transaction: z.looseObject({ reference: idOf }).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

/**
 * What is kept of a notice: what kind, about which payment, and a key that recognises a repeat. Amounts, names and
 * anything else in it are not evidence, so nobody reads them.
 */
export function readNotice(raw: Uint8Array) {
  let body: unknown;
  try {
    body = JSON.parse(Buffer.from(raw).toString('utf8'));
  } catch {
    body = null;
  }
  const result = envelope.safeParse(body);
  const { event, data } = result.success ? result.data : { event: 'unreadable', data: undefined };
  const about = data?.reference ?? data?.transaction_reference ?? data?.transaction?.reference;
  const reference = about === undefined ? null : String(about);
  // The number of a provider can be too long for JSON to keep exactly, so the reference is part of the key.
  const key =
    data?.id === undefined
      ? `${event}:${createHash('sha256').update(raw).digest('hex')}`
      : `${event}:${data.id}:${reference ?? ''}`;
  return { key, kind: event, reference };
}

/** Money that goes back, or that somebody disputes. A person records it once another has approved it (D07). */
const isCorrection = (kind: string) => /^(refund|charge\.dispute|chargeback|reversal)\b/.test(kind);
const isSuccess = (kind: string) => kind === 'charge.success';

/**
 * Takes one notice in. The signature is checked on the bytes as they arrived, before anything is read. A notice and
 * its job are saved together, and a repeat changes nothing.
 */
export async function receiveNotice(
  db: Database,
  provider: string,
  secret: string,
  raw: Uint8Array,
  header: string | null,
): Promise<'refused' | 'stored' | 'repeated'> {
  const problem = checkSignature(raw, header, secret);
  if (problem) {
    logger.warn({ provider, problem }, 'payment notice refused');
    return 'refused';
  }
  const { key, kind, reference } = readNotice(raw);
  const id = await db.transaction(async (tx) => {
    const [stored] = await tx
      .insert(providerEvent)
      .values({ provider, eventKey: key, kind, providerReference: reference })
      .onConflictDoNothing()
      .returning({ id: providerEvent.id });
    if (stored) await enqueue(tx, 'payment.notice', { noticeId: stored.id }, stored.id);
    return stored?.id;
  });
  logger.info({ provider, notice: id, repeated: !id }, 'payment notice received');
  return id ? 'stored' : 'repeated';
}

/** Asking again can only change these. The others wait for a rule or a person at the provider. */
const worthAsking: readonly NoticeHold[] = ['not_confirmed', 'not_issued', 'over_balance'];

type Result = { outcome: 'posted' | 'ignored' } | { outcome: 'held'; hold: NoticeHold };

const isFinal = (outcome: NoticeOutcome) =>
  outcome === 'posted' || outcome === 'ignored' || outcome === 'resolved';

/** Records a result once, under a lock. Posted, ignored and resolved are final. */
async function conclude(
  db: Database,
  id: string,
  result: Result,
  attemptId: string | null,
): Promise<NoticeOutcome> {
  return db.transaction(async (tx) => {
    const [now] = await tx
      .select()
      .from(providerEvent)
      .where(eq(providerEvent.id, id))
      .for('update');
    const hold = result.outcome === 'held' ? result.hold : null;
    if (isFinal(now!.outcome)) return now!.outcome;
    if (now!.outcome === result.outcome && now!.holdReason === hold) return result.outcome;
    await tx
      .update(providerEvent)
      .set({
        outcome: result.outcome,
        holdReason: hold,
        processedAt: new Date(),
        ...(!now!.attemptId && { attemptId }),
      })
      .where(eq(providerEvent.id, id));
    await audit(tx, null, ['payment_notice', id], `payment_notice.${result.outcome}`, {
      metadata: { kind: now!.kind, why: hold, attempt: attemptId },
    });
    return result.outcome;
  });
}

/**
 * Follows a notice up by asking the provider, which decides everything. Throws while there is no final answer, so
 * that the queue tries again later.
 */
export async function processNotice(
  db: Database,
  gateway: PaymentGateway,
  id: string,
): Promise<NoticeOutcome> {
  const [notice] = await db.select().from(providerEvent).where(eq(providerEvent.id, id));
  if (!notice) throw new JobError('not_found');
  if (isFinal(notice.outcome)) return notice.outcome;
  if (notice.provider !== gateway.name) throw new JobError('not_configured');
  const find = () =>
    db
      .select()
      .from(paymentAttempt)
      .where(
        and(
          eq(paymentAttempt.provider, notice.provider),
          eq(paymentAttempt.providerReference, notice.providerReference ?? ''),
        ),
      );
  const [attempt] = await find();
  const finish = (result: Result) => conclude(db, id, result, attempt?.id ?? null);
  if (isCorrection(notice.kind)) return finish({ outcome: 'held', hold: 'correction' });
  if (!attempt)
    return finish(
      isSuccess(notice.kind)
        ? { outcome: 'held', hold: 'unknown_reference' }
        : { outcome: 'ignored' },
    );

  const status = await checkPayment(db, gateway, attempt.id);
  if (!status) throw new JobError('provider_silent');
  if (status === 'verified') {
    const [now] = await find();
    return finish(
      now!.holdReason ? { outcome: 'held', hold: now!.holdReason } : { outcome: 'posted' },
    );
  }
  if (status === 'mismatched') {
    const held = await finish({ outcome: 'held', hold: 'mismatched' });
    // A late copy, after two people had already closed the question.
    const closed = await db.$count(
      exceptionClosure,
      and(eq(exceptionClosure.attemptId, attempt.id), isNotNull(exceptionClosure.closedAt)),
    );
    if (held !== 'held' || !closed) return held;
    await db.transaction((tx) => resolveNotices(tx, attempt.id, 'mismatched', null));
    return 'resolved';
  }
  // Any other notice about our payment only made us look. This one said that it was paid.
  if (!isSuccess(notice.kind)) return finish({ outcome: 'ignored' });
  if (status === 'failed' || notice.receivedAt.getTime() < Date.now() - watchDays * 86_400_000)
    return finish({ outcome: 'held', hold: 'not_confirmed' });
  throw new JobError('not_final');
}

/** Worker: notices whose job is lost or gave up, once the provider answers again. The oldest first. */
export async function processWaitingNotices(
  db: Database,
  gateway: PaymentGateway,
): Promise<number> {
  const rows = await db
    .select({ id: providerEvent.id })
    .from(providerEvent)
    .where(
      and(
        eq(providerEvent.provider, gateway.name),
        or(
          and(
            eq(providerEvent.outcome, 'received'),
            lt(providerEvent.receivedAt, sql`now() - interval '2 minutes'`),
          ),
          // Held at first, and posted since by another check.
          and(
            inArray(providerEvent.holdReason, [...worthAsking]),
            sql`exists (select 1 from payment p where p.attempt_id = "provider_event"."attempt_id")`,
          ),
        ),
      ),
    )
    .orderBy(asc(providerEvent.receivedAt))
    .limit(50);
  let done = 0;
  for (const { id } of rows)
    try {
      await processNotice(db, gateway, id);
      done += 1;
    } catch (error) {
      if (error instanceof JobError && error.code === 'provider_silent') break;
      if (!(error instanceof JobError))
        logger.error({ notice: id, err: (error as Error).name }, 'payment notice not processed');
    }
  return done;
}

export const noticeFilters = [
  'Needs checking',
  'Waiting',
  'Recorded',
  'Dealt with',
  'Nothing to do',
] as const;
const filters: Record<string, SQL> = {
  'Needs checking': eq(providerEvent.outcome, 'held'),
  Waiting: eq(providerEvent.outcome, 'received'),
  Recorded: eq(providerEvent.outcome, 'posted'),
  'Dealt with': eq(providerEvent.outcome, 'resolved'),
  'Nothing to do': eq(providerEvent.outcome, 'ignored'),
};
export const noticePageSize = 25;
const mayRecheck = (row: { outcome: NoticeOutcome; hold: NoticeHold | null }) =>
  row.outcome === 'received' ||
  (row.outcome === 'held' && row.hold !== null && worthAsking.includes(row.hold));

const noticeRows = (db: Database, wanted?: SQL) =>
  db
    .select({
      id: providerEvent.id,
      kind: providerEvent.kind,
      reference: providerEvent.providerReference,
      provider: providerEvent.provider,
      outcome: providerEvent.outcome,
      hold: providerEvent.holdReason,
      receivedAt: providerEvent.receivedAt,
      processedAt: providerEvent.processedAt,
      payment: paymentAttempt.providerReference,
      invoice: invoice.reference,
    })
    .from(providerEvent)
    .leftJoin(paymentAttempt, eq(paymentAttempt.id, providerEvent.attemptId))
    .leftJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .where(wanted);

/** What the provider told us, newest first. */
export async function listNotices(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'payment_attempt:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const wanted = and(
    filters[status],
    q
      ? or(
          sql`${providerEvent.providerReference} ilike ${like}`,
          sql`${invoice.reference} ilike ${like}`,
          sql`${providerEvent.kind} ilike ${like}`,
        )
      : undefined,
  );
  const total = await db.$count(noticeRows(db, wanted).as('found'));
  const rows = await noticeRows(db, wanted)
    .orderBy(desc(providerEvent.receivedAt), desc(providerEvent.id))
    .limit(noticePageSize)
    .offset((page - 1) * noticePageSize);
  return { rows, total };
}
export async function getNotice(db: Database, actor: Actor, id: string) {
  authorise(actor, 'payment_attempt:view');
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await noticeRows(db, eq(providerEvent.id, id));
  return row ? { ...row, mayRecheck: mayRecheck(row) } : null;
}
export type NoticeView = NonNullable<Awaited<ReturnType<typeof getNotice>>>;

export async function countNoticesToCheck(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'payment_attempt:view');
  return db.$count(providerEvent, eq(providerEvent.outcome, 'held'));
}

/**
 * Finance asks the provider again about one notice, with a reason. Nobody can say that something was paid: the answer
 * goes through the same checks. "received" means that there is still no final answer.
 */
export async function recheckNotice(
  db: Database,
  gateway: PaymentGateway,
  actor: Actor,
  input: unknown,
): Promise<NoticeOutcome> {
  authorise(actor, 'payment_attempt:recheck');
  if (!paymentsOpen()) throw new FinanceError('payments_closed');
  const data = parse(z.object({ notice: z.uuid(), reason }), input);
  const row = await getNotice(db, actor, data.notice);
  if (!row) throw new FinanceError('not_found');
  if (!row.mayRecheck || row.provider !== gateway.name) throw new FinanceError('not_open');
  await audit(db, actor.userId, ['payment_notice', row.id], 'payment_notice.rechecked', {
    reason: data.reason,
  });
  try {
    return await processNotice(db, gateway, row.id);
  } catch (error) {
    if (error instanceof JobError) return row.outcome;
    throw error;
  }
}
