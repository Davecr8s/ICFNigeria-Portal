import { randomBytes } from 'node:crypto';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  not,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database } from '@/platform/database/client';
import {
  invoice,
  invoiceBalance,
  invoiceLine,
  member,
  paymentAttempt,
  user,
  type attemptStatuses,
} from '@/platform/database/schema';
import { logger } from '@/platform/logging/logger';
import { decide, type Actor } from '@/platform/permissions/policy';
import { getStanding, memberOwner, standingNeeded } from '@/platform/permissions/standing';
import { FinanceError } from './errors';
import { plansInForce } from './instalments';
import { payerFor } from './invoices';
import {
  GatewayError,
  gatewayReady,
  type PaymentGateway,
  type VerifiedTransaction,
} from './payment-gateway';
import { postPayment } from './posting';
import {
  audit,
  authorise,
  hasPaymentOnItsWay,
  invoicesOpen,
  parse,
  paymentOnItsWay,
  reason,
  violated,
} from './shared';

export type AttemptStatus = (typeof attemptStatuses)[number];
type Attempt = typeof paymentAttempt.$inferSelect;

export const paymentsOpen = () => invoicesOpen() && gatewayReady(getEnv());
/** The secret that signs notices, while notices are accepted at all. */
export const noticeSecret = () =>
  (paymentsOpen() ? getEnv().PAYMENTS_WEBHOOK_SECRET : undefined) ?? null;

/** DRAFT, approved for P17 by the product lead: how long a checkout stays open, and how long it is watched after. */
export const checkoutMinutes = 30;
export const watchDays = 3;
const answerWithinMs = 15_000;
const minutes = (count: number) => count * 60_000;
const open: AttemptStatus[] = ['started', 'pending'];
const givenUp: AttemptStatus[] = ['failed', 'expired'];

/** A provider that does not answer must not hold up a person or the worker. */
async function ask<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GatewayError('unavailable')), answerWithinMs);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The provider's page is another site over https. Only the practice page is our own. */
function safeCheckout(address: string): string {
  const url = new URL(address);
  if (url.protocol !== 'https:' && url.origin !== new URL(getEnv().APP_URL).origin)
    throw new GatewayError('unavailable');
  return url.href;
}

const startInput = z
  .object({
    invoice: z.uuid(),
    part: z.enum(['whole', 'next']).default('whole'),
    payerKind: z.enum(['member', 'person', 'organisation']).default('member'),
    payerName: z.string().trim().max(120).default(''),
    payerEmail: z.union([z.literal(''), z.email().max(200)]).default(''),
  })
  .refine((data) => data.payerKind === 'member' || (data.payerName.length >= 2 && data.payerEmail));

async function mayUseOwn(db: Database, actor: Actor): Promise<boolean> {
  if (decide(actor, 'own_payment:start') !== 'allowed') throw new FinanceError('not_allowed');
  return standingNeeded['own_payment:start']!.includes(await getStanding(db, actor.userId));
}

/**
 * Opens a checkout for the whole balance of the person's own invoice, or for the next approved instalment, and
 * returns its reference. The amount comes from the portal's own records, never from the browser. Pressing twice gives the same attempt. Nothing is charged:
 * the person must still go to the provider's page.
 */
export async function startPayment(
  db: Database,
  gateway: PaymentGateway,
  actor: Actor,
  input: unknown,
): Promise<string> {
  if (!(await mayUseOwn(db, actor))) throw new FinanceError('not_allowed');
  if (!paymentsOpen()) throw new FinanceError('payments_closed');
  const data = parse(startInput, input);

  // One that has run out gets its last check first, so that it cannot be paid beside a new one unnoticed.
  const [stale] = await db
    .select({ id: paymentAttempt.id })
    .from(paymentAttempt)
    .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId))
    .where(
      and(
        eq(paymentAttempt.invoiceId, data.invoice),
        sql`${memberOwner} = ${actor.userId}`,
        inArray(paymentAttempt.status, open),
        lt(paymentAttempt.expiresAt, new Date()),
      ),
    );
  if (stale) await checkPayment(db, gateway, stale.id);

  let begun;
  try {
    begun = await db.transaction((tx) => begin(tx, gateway.name, actor, data));
  } catch (error) {
    if (violated(error) === 'payment_attempt_one_open') throw new FinanceError('changed');
    throw error;
  }
  if (!begun.email) return begun.reference;

  try {
    const { checkoutUrl } = await ask(
      gateway.startCheckout({
        reference: begun.reference,
        amount: { amountMinor: begun.amountMinor, currency: 'NGN' },
        payerEmail: begun.email,
        returnUrl: `${new URL(getEnv().APP_URL).origin}/payment?attempt=${begun.reference}&returned=1`,
      }),
    );
    await db
      .update(paymentAttempt)
      .set({ status: 'pending', checkoutUrl: safeCheckout(checkoutUrl) })
      .where(and(eq(paymentAttempt.id, begun.id), eq(paymentAttempt.status, 'started')));
  } catch (error) {
    // Without a clear answer the attempt stays "started". checkPayment finds out whether a checkout exists.
    if (error instanceof GatewayError && error.code === 'refused')
      await settle(db, begun.id, 'failed');
    else logger.warn({ attempt: begun.id, err: (error as Error).name }, 'checkout not opened');
  }
  return begun.reference;
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
async function begin(
  tx: Tx,
  provider: string,
  actor: Actor,
  data: z.infer<typeof startInput>,
): Promise<{ id: string; reference: string; amountMinor: bigint; email: string | null }> {
  const [bill] = await tx.select().from(invoice).where(eq(invoice.id, data.invoice)).for('update');
  const [person] = bill
    ? await tx
        .select()
        .from(member)
        .where(and(eq(member.id, bill.memberId), sql`${memberOwner} = ${actor.userId}`))
    : [];
  // Someone else's invoice looks the same as none.
  if (!bill || !person || bill.status === 'draft') throw new FinanceError('not_found');
  const [current] = await tx
    .select()
    .from(paymentAttempt)
    .where(and(eq(paymentAttempt.invoiceId, bill.id), inArray(paymentAttempt.status, open)));
  if (current)
    return {
      id: current.id,
      reference: current.providerReference,
      amountMinor: current.amountMinor,
      email: null,
    };
  const [balance] = await tx
    .select()
    .from(invoiceBalance)
    .where(eq(invoiceBalance.invoiceId, bill.id));
  if (bill.status !== 'issued' || balance!.balanceMinor <= 0n) throw new FinanceError('not_open');
  // Someone may have paid already. Asking again could take the money twice.
  if (await hasPaymentOnItsWay(tx, bill.id)) throw new FinanceError('payment_waiting');

  let amountMinor = balance!.balanceMinor;
  if (data.part === 'next') {
    const [plan] = await plansInForce(tx, [bill.id]);
    if (!plan?.next) throw new FinanceError('not_open');
    amountMinor = plan.next.amountMinor;
  }

  const lines = await tx
    .select({ words: invoiceLine.description })
    .from(invoiceLine)
    .where(eq(invoiceLine.invoiceId, bill.id))
    .orderBy(asc(invoiceLine.position));
  const [account] = await tx
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, actor.userId));
  const beneficiaryName = bill.beneficiaryName ?? person.fullName;
  const own = data.payerKind === 'member';
  const [attempt] = await tx
    .insert(paymentAttempt)
    .values({
      invoiceId: bill.id,
      provider,
      // Letters, digits and "-" only. It says nothing about the person or the invoice.
      providerReference: `PAY-${randomBytes(12).toString('hex').toUpperCase()}`,
      amountMinor,
      currency: bill.currency,
      startedBy: actor.userId,
      payerId: await payerFor(tx, data),
      payerName: own ? beneficiaryName : data.payerName,
      beneficiaryName,
      purpose: lines
        .map((line) => line.words)
        .join(', ')
        .slice(0, 300),
      expiresAt: new Date(Date.now() + minutes(checkoutMinutes)),
    })
    .returning();
  await audit(tx, actor.userId, ['payment_attempt', attempt!.id], 'payment.started', {
    metadata: { invoice: bill.reference, reference: attempt!.providerReference, ownMoney: own },
  });
  return {
    id: attempt!.id,
    reference: attempt!.providerReference,
    amountMinor: attempt!.amountMinor,
    email: own ? account!.email : data.payerEmail,
  };
}

type Answer = 'verified' | 'mismatched' | 'failed' | 'expired';

/** Records an answer once, under a lock. Two checks at the same time give one result and one audit event. */
async function settle(
  db: Database,
  id: string,
  answer: Answer | null,
  found?: VerifiedTransaction | null,
): Promise<AttemptStatus> {
  return db.transaction(async (tx) => {
    const [now] = await tx
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.id, id))
      .for('update');
    const paid = answer === 'verified' || answer === 'mismatched';
    const news =
      answer !== null &&
      (open.includes(now!.status) || (givenUp.includes(now!.status) && paid && Boolean(found)));
    const at = new Date();
    await tx
      .update(paymentAttempt)
      .set({
        checkedAt: at,
        ...(news && {
          status: answer,
          settledAt: at,
          ...(paid && {
            reportedMinor: found!.amount.amountMinor,
            reportedCurrency: found!.amount.currency,
            // A time that is still to come is not believed.
            reportedPaidAt: found!.paidAt && found!.paidAt <= at ? found!.paidAt : null,
          }),
        }),
      })
      .where(eq(paymentAttempt.id, id));
    if (!news) return now!.status;
    await audit(tx, null, ['payment_attempt', id], `payment.${answer}`, {
      metadata: { reference: now!.providerReference, late: givenUp.includes(now!.status) },
    });
    return answer;
  });
}

function answerFor(
  attempt: Attempt,
  found: Awaited<ReturnType<PaymentGateway['verify']>>,
  askedAt: number,
): Answer | null {
  const over = attempt.expiresAt !== null && attempt.expiresAt.getTime() < askedAt;
  if (found?.status === 'succeeded')
    return found.amount.amountMinor === attempt.amountMinor &&
      found.amount.currency === attempt.currency
      ? 'verified'
      : 'mismatched';
  if (found?.status === 'failed') return 'failed';
  // The provider never heard of it, and our own call is long over: no checkout exists that anyone could pay.
  if (!found && attempt.status === 'started' && askedAt - attempt.createdAt.getTime() > minutes(1))
    return 'failed';
  return over ? 'expired' : null;
}

/**
 * Asks the provider about one attempt and records what it says. The only way an attempt is ever confirmed. A
 * confirmed one is posted next, also when an earlier check was interrupted in between. Without an answer nothing
 * changes, not even after the time is up, because the attempt may have been paid. Null means that there was no answer.
 */
export async function checkPayment(
  db: Database,
  gateway: PaymentGateway,
  id: string,
): Promise<AttemptStatus | null> {
  const [attempt] = await db.select().from(paymentAttempt).where(eq(paymentAttempt.id, id));
  if (!attempt || attempt.provider !== gateway.name) return null;
  if (attempt.status === 'verified') await postPayment(db, id);
  if (attempt.status === 'verified' || attempt.status === 'mismatched') return attempt.status;
  const askedAt = Date.now();
  let found;
  try {
    found = await ask(gateway.verify(attempt.providerReference));
    // An answer about something else is no answer.
    if (found && found.reference !== attempt.providerReference)
      throw new GatewayError('unavailable');
  } catch (error) {
    logger.warn({ attempt: id, err: (error as Error).name }, 'payment not checked');
    await settle(db, id, null);
    return null;
  }
  const status = await settle(db, id, answerFor(attempt, found, askedAt), found);
  if (status === 'verified') await postPayment(db, id);
  return status;
}

/** Confirmed, but the step after it was interrupted. This needs no answer, so it works while the provider is silent. */
async function postConfirmed(db: Database, provider: string) {
  const rows = await db
    .select({ id: paymentAttempt.id })
    .from(paymentAttempt)
    .where(
      and(
        eq(paymentAttempt.provider, provider),
        eq(paymentAttempt.status, 'verified'),
        isNull(paymentAttempt.holdReason),
        sql`not exists (select 1 from payment p where p.attempt_id = "payment_attempt"."id")`,
      ),
    )
    .limit(100);
  for (const { id } of rows)
    try {
      await postPayment(db, id);
    } catch (error) {
      logger.error({ attempt: id, err: (error as Error).name }, 'payment not posted');
    }
}

/**
 * Worker: open attempts each time, and for some days once an hour those that failed or ran out, because a
 * provider can still confirm them. Stops early when the provider does not answer.
 */
export async function checkPayments(db: Database, gateway: PaymentGateway): Promise<number> {
  await postConfirmed(db, gateway.name);
  const rows = await db
    .select({ id: paymentAttempt.id })
    .from(paymentAttempt)
    .where(
      and(
        eq(paymentAttempt.provider, gateway.name),
        or(
          inArray(paymentAttempt.status, open),
          and(
            inArray(paymentAttempt.status, givenUp),
            gt(paymentAttempt.expiresAt, new Date(Date.now() - watchDays * 24 * minutes(60))),
            sql`coalesce(${paymentAttempt.checkedAt}, '-infinity') < now() - interval '1 hour'`,
          ),
        ),
      ),
    )
    .orderBy(sql`${paymentAttempt.checkedAt} asc nulls first`)
    .limit(100);
  let answered = 0;
  let silent = 0;
  for (const { id } of rows) {
    if (await checkPayment(db, gateway, id)) {
      answered += 1;
      silent = 0;
    } else if ((silent += 1) === 3) break;
  }
  return answered;
}

const shown = {
  id: paymentAttempt.id,
  reference: paymentAttempt.providerReference,
  invoice: invoice.reference,
  status: paymentAttempt.status,
  amountMinor: paymentAttempt.amountMinor,
  currency: paymentAttempt.currency,
  payer: paymentAttempt.payerName,
  beneficiary: paymentAttempt.beneficiaryName,
  purpose: paymentAttempt.purpose,
  createdAt: paymentAttempt.createdAt,
  expiresAt: paymentAttempt.expiresAt,
  checkedAt: paymentAttempt.checkedAt,
  late: paymentAttempt.late,
  hold: paymentAttempt.holdReason,
  /** Recorded, which does not always mean that all of it is on the invoice. */
  posted: sql<boolean>`exists (select 1 from payment p where p.attempt_id = "payment_attempt"."id")`,
  creditMinor: sql<string | null>`(select b.credit_minor::text from payment p
    join payment_balance b on b.payment_id = p.id where p.attempt_id = "payment_attempt"."id")`,
  // The receipt says that the payment is on the invoice.
  receipt: sql<
    string | null
  >`(select r.reference from payment p join allocation a on a.payment_id = p.id
    join receipt r on r.allocation_id = a.id where p.attempt_id = "payment_attempt"."id" limit 1)`,
};
const own = (db: Database, actor: Actor, wanted?: SQL) =>
  db
    .select({
      ...shown,
      invoiceId: paymentAttempt.invoiceId,
      checkoutUrl: paymentAttempt.checkoutUrl,
    })
    .from(paymentAttempt)
    .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .innerJoin(member, eq(member.id, invoice.memberId))
    .where(and(sql`${memberOwner} = ${actor.userId}`, wanted))
    .orderBy(desc(paymentAttempt.createdAt));

/** One attempt on the person's own invoice. Null when it is not theirs, or their status closes it. */
export async function getOwnPayment(db: Database, actor: Actor, reference: string) {
  if (!(await mayUseOwn(db, actor))) return null;
  const [row] = await own(db, actor, eq(paymentAttempt.providerReference, reference));
  return row ?? null;
}
export type OwnPayment = NonNullable<Awaited<ReturnType<typeof getOwnPayment>>>;

/** The attempts that stand in the way of a new one, by invoice. */
export async function listOwnPayments(db: Database, actor: Actor): Promise<OwnPayment[]> {
  if (!(await mayUseOwn(db, actor))) return [];
  return own(
    db,
    actor,
    and(
      inArray(paymentAttempt.status, [...open, 'verified', 'mismatched']),
      paymentOnItsWay(sql`"invoice"."id"`),
      sql`not exists (select 1 from payment p where p.attempt_id = "payment_attempt"."id")`,
    ),
  );
}

/** The person came back or asks again. Checked with the provider, at most every five seconds. */
export async function checkOwnPayment(
  db: Database,
  gateway: PaymentGateway,
  actor: Actor,
  reference: unknown,
): Promise<AttemptStatus> {
  const row = await getOwnPayment(db, actor, parse(z.string().max(100), reference));
  if (!row) throw new FinanceError('not_found');
  if (row.checkedAt && Date.now() - row.checkedAt.getTime() < 5000) return row.status;
  return (await checkPayment(db, gateway, row.id)) ?? row.status;
}

export const attemptFilters = [
  'Needs checking',
  'In progress',
  'Confirmed',
  'Failed',
  'Failed, still unpaid',
  'Expired',
] as const;
/** Two people agreed on what became of money that did not agree. */
const closed = sql<boolean>`exists (select 1 from exception_closure c
  where c.attempt_id = "payment_attempt"."id" and c.closed_at is not null)`;
const toCheck = or(
  and(eq(paymentAttempt.status, 'mismatched'), not(closed)),
  isNotNull(paymentAttempt.holdReason),
)!;
const filters: Record<string, SQL> = {
  'Needs checking': toCheck,
  'In progress': inArray(paymentAttempt.status, open),
  Confirmed: eq(paymentAttempt.status, 'verified'),
  Failed: eq(paymentAttempt.status, 'failed'),
  'Failed, still unpaid': sql`${paymentAttempt.status} = 'failed' and exists (select 1 from invoice_balance b
    where b.invoice_id = "payment_attempt"."invoice_id" and b.balance_minor > 0)`,
  Expired: eq(paymentAttempt.status, 'expired'),
};
export const attemptPageSize = 25;
const staffRow = {
  ...shown,
  closed,
  invoiceStatus: invoice.status,
  settledAt: paymentAttempt.settledAt,
  reportedMinor: paymentAttempt.reportedMinor,
  reportedCurrency: paymentAttempt.reportedCurrency,
  provider: paymentAttempt.provider,
};

/** Every try at paying online, newest first. Nobody can confirm an attempt by hand. */
export async function listAttempts(
  db: Database,
  actor: Actor,
  { q, status, page }: { q: string; status: string; page: number },
) {
  authorise(actor, 'payment_attempt:view');
  const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const found = db
    .select(staffRow)
    .from(paymentAttempt)
    .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .where(
      and(
        filters[status],
        q
          ? or(
              ...[
                paymentAttempt.providerReference,
                paymentAttempt.payerName,
                paymentAttempt.beneficiaryName,
                invoice.reference,
              ].map((column) => sql`${column} ilike ${like}`),
            )
          : undefined,
      ),
    );
  // Counted first: adding a limit changes the query itself, and the count would then stop at one page.
  const total = await db.$count(found.as('found'));
  const rows = await found
    .orderBy(desc(paymentAttempt.createdAt), desc(paymentAttempt.id))
    .limit(attemptPageSize)
    .offset((page - 1) * attemptPageSize);
  return { rows, total };
}
export async function getAttempt(db: Database, actor: Actor, reference: string) {
  authorise(actor, 'payment_attempt:view');
  const [row] = await db
    .select(staffRow)
    .from(paymentAttempt)
    .innerJoin(invoice, eq(invoice.id, paymentAttempt.invoiceId))
    .where(eq(paymentAttempt.providerReference, reference));
  return row ? { ...row, mayRecheck: row.status !== 'mismatched' && !row.posted } : null;
}
export type AttemptView = NonNullable<Awaited<ReturnType<typeof getAttempt>>>;

export async function countAttemptsToCheck(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'payment_attempt:view');
  return db.$count(paymentAttempt, toCheck);
}

/**
 * Finance asks the provider again about one attempt, with a reason, also after the days in which the worker does.
 * It can only pass on what the provider says. Null: no answer. An attempt that does not agree is final (D07).
 */
export async function recheckPayment(
  db: Database,
  gateway: PaymentGateway,
  actor: Actor,
  input: unknown,
): Promise<AttemptStatus | null> {
  authorise(actor, 'payment_attempt:recheck');
  if (!paymentsOpen()) throw new FinanceError('payments_closed');
  const data = parse(z.object({ payment: z.string().max(100), reason }), input);
  const row = await getAttempt(db, actor, data.payment);
  if (!row) throw new FinanceError('not_found');
  if (!row.mayRecheck || row.provider !== gateway.name) throw new FinanceError('not_open');
  await audit(db, actor.userId, ['payment_attempt', row.id], 'payment.rechecked', {
    reason: data.reason,
  });
  return checkPayment(db, gateway, row.id);
}
