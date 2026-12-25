import { and, asc, eq, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getEnv } from '@/platform/config/env';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  approvalRequest,
  importBatch,
  importCheck,
  importCommit,
  importRow,
  importRowOutcome,
  interimPayment,
  interimRenewal,
  interimUnmatched,
  invoice,
  member,
  memberMerge,
  registerRequest,
  user,
} from '@/platform/database/schema';
import { queueMessage } from '@/platform/messages/queue';
import { getActiveRoles, holdersOf } from '@/platform/permissions/active-roles';
import { decide, recentlyConfirmed, type Actor } from '@/platform/permissions/policy';
import type { Role } from '@/platform/permissions/roles';
import {
  assertExact,
  compareSheets,
  contextFor,
  earlierTotals,
  fingerprint,
  latestDecisions,
  newestSheet,
  reconcile,
  registersOf,
  saveTotals,
} from './earlier';
import { moneyOf, planRow, referenceKey, type Plan } from './earlier-rows';
import { ImportError } from './import-errors';
import { readDate } from './import-rows';
import {
  assertCurrent,
  audit,
  authorise,
  historyOpen,
  knownMembers,
  migrationLocked,
  move,
  parse,
  reason,
} from './imports';

/** One approval of each. DRAFT until ICF Nigeria confirms them (D15). */
const approvers = ['finance_director', 'membership_director'] as const satisfies readonly Role[];

type Row = typeof importRow.$inferSelect;
type Planned = { row: Row; plan: Plan };
type Sheet = NonNullable<Awaited<ReturnType<typeof newestSheet>>> & {
  planned: Planned[];
  money: Awaited<ReturnType<typeof reconcile>>;
};

const goesIn = ({ plan }: Planned) => plan.outcome !== 'left_out' && plan.outcome !== 'no_change';

function mustBeOpen() {
  if (!historyOpen()) throw new ImportError('closed');
  if (migrationLocked('interim_renewals')) throw new ImportError('needs_migration');
}
/** One import or register at a time, as in imports.ts. */
const oneAtATime = (tx: Transaction) => tx.execute(sql`select pg_advisory_xact_lock(72419005)`);

/**
 * Works out what adding the register would do, from the newest check of its three sheets, and refuses if anything is
 * open. It reads only, so the page, the request and both approvals can use the same rules.
 */
async function planRegister(db: Executor, year: number) {
  const found = await Promise.all([
    newestSheet(db, 'interim_renewals'),
    newestSheet(db, 'interim_payments'),
    newestSheet(db, 'interim_unmatched'),
  ]);
  const [first, second, third] = found;
  if (!first || !second || !third) throw new ImportError('sheets_missing');
  const compared = await compareSheets(db);
  if (compared.stale || found.some((one) => one!.batch.fileDate !== first.batch.fileDate))
    throw new ImportError('sheets_stale');
  if (compared.differences.length)
    throw new ImportError('sheets_differ', compared.differences[0]!.reference);

  const members = await knownMembers(db);
  const prepare = async (one: typeof first): Promise<Sheet> => {
    const { batch, check, rows } = one;
    assertCurrent(batch.source, rows, members, await contextFor(db, batch, check));
    const money = await reconcile(db, batch, check);
    if (!money.agrees && !money.explanation)
      throw new ImportError('difference_unexplained', batch.reference);
    const said = new Map(
      (await latestDecisions(db, check.id)).map((entry) => [entry.rowId, entry]),
    );
    return {
      ...one,
      money,
      planned: rows.map((row) => ({ row, plan: planRow(batch.source, row, said.get(row.id)) })),
    };
  };
  const renewals = await prepare(first);
  const payments = await prepare(second);
  const unmatched = await prepare(third);

  const people = new Set<string>();
  const renewed = new Map<string, Planned>();
  for (const one of renewals.planned.filter(goesIn)) {
    if (people.has(one.plan.memberId!)) throw new ImportError('same_member_twice');
    people.add(one.plan.memberId!);
    renewed.set(referenceKey(one.row.data.renewalReference!), one);
  }
  // Counted money never goes in without the renewal it pays for.
  for (const { row } of payments.planned.filter(goesIn))
    if (!renewed.has(referenceKey(row.data.renewalReference!)))
      throw new ImportError('renewal_left_out', row.data.sourceReference);
  const [billed] = people.size
    ? await db
        .select({ reference: invoice.reference })
        .from(invoice)
        .leftJoin(memberMerge, eq(memberMerge.duplicateMemberId, invoice.memberId))
        .where(
          and(
            eq(invoice.status, 'issued'),
            eq(invoice.renewalYear, year),
            or(inArray(invoice.memberId, [...people]), inArray(memberMerge.memberId, [...people])),
          ),
        )
        .limit(1)
    : [];
  if (billed) throw new ImportError('already_billed', billed.reference);
  const sheets = [renewals, payments, unmatched] as const;
  return {
    sheets,
    renewals,
    payments,
    unmatched,
    contents: fingerprint([
      year,
      sheets.map(({ check, planned }) => [
        check.id,
        planned.map(({ row, plan }) => [row.id, plan.outcome, plan.memberId ?? null]),
      ]),
    ]),
  };
}

const isAdded = sql<boolean>`exists (select 1 from import_commit c where c.check_id = "register_request"."renewals_check_id")`;
const isOpen = sql<boolean>`request_alive("register_request"."approval_request_id") and not ${isAdded}`;

/** Finance asks the two directors to add the register as it stands now. */
export async function requestRegister(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor, 'register:request');
  mustBeOpen();
  const data = parse(
    z.object({ year: z.coerce.number().int().min(2000).max(2100), reason }),
    input,
  );
  await db.transaction(async (tx) => {
    await oneAtATime(tx);
    if (await tx.$count(registerRequest, isOpen)) throw new ImportError('already_asked');
    if (await tx.$count(registerRequest, and(isAdded, eq(registerRequest.renewalYear, data.year))))
      throw new ImportError('already_added');
    const { contents, sheets } = await planRegister(tx, data.year);
    const [renewals, payments, unmatched] = sheets;
    const [asked] = await tx
      .insert(approvalRequest)
      .values({
        kind: 'interim_register',
        requiredApprovals: approvers.length,
        requestedBy: actor.userId,
        reason: data.reason,
      })
      .returning();
    const [request] = await tx
      .insert(registerRequest)
      .values({
        approvalRequestId: asked!.id,
        renewalYear: data.year,
        renewalsCheckId: renewals.check.id,
        paymentsCheckId: payments.check.id,
        unmatchedCheckId: unmatched.check.id,
        contents,
        createdAt: new Date(),
      })
      .returning();
    const people = new Set<string>();
    for (const role of approvers)
      for (const person of await holdersOf(tx, role)) people.add(person);
    people.delete(actor.userId);
    for (const person of people)
      await queueMessage(tx, {
        kind: 'register.approval_waiting',
        to: person,
        about: ['register', request!.id],
        key: asked!.id,
      });
    await audit(tx, actor.userId, request!.id, 'register.requested', {
      reason: data.reason,
      metadata: { year: data.year },
    });
  });
}

async function lockRequest(tx: Transaction, id: string) {
  await oneAtATime(tx);
  const [request] = await tx
    .select()
    .from(registerRequest)
    .where(and(eq(registerRequest.id, id), isOpen));
  if (!request) throw new ImportError('not_open');
  // The sheets too: somebody may be deciding about a row at this moment.
  await tx
    .select({ id: importBatch.id })
    .from(importBatch)
    .where(
      sql`${importBatch.id} in (select c.import_id from import_check c where c.id in
      (${request.renewalsCheckId}, ${request.paymentsCheckId}, ${request.unmatchedCheckId}))`,
    )
    .orderBy(importBatch.id)
    .for('update');
  const [asked] = await tx
    .select()
    .from(approvalRequest)
    .where(eq(approvalRequest.id, request.approvalRequestId))
    .for('update');
  return { request, asked: asked! };
}

export async function withdrawRegister(db: Database, actor: Actor, input: unknown): Promise<void> {
  authorise(actor, 'register:request');
  const data = parse(z.object({ request: z.uuid() }), input);
  await db.transaction(async (tx) => {
    const { request, asked } = await lockRequest(tx, data.request);
    if (asked.requestedBy !== actor.userId) throw new ImportError('not_allowed');
    await tx
      .update(approvalRequest)
      .set({ withdrawnAt: new Date() })
      .where(eq(approvalRequest.id, asked.id));
    await audit(tx, actor.userId, request.id, 'register.withdrawn');
  });
}

/** Why this person may not decide on a register, or null. The database refuses the same people. */
async function refusalFor(
  db: Executor,
  actor: Actor,
  request: typeof registerRequest.$inferSelect,
  roles: readonly Role[],
) {
  const { rows } = await db.execute<{ asked: boolean; prepared: boolean; own: boolean }>(sql`
    select r.requested_by = ${actor.userId} as asked,
      exists (select 1 from import_check c join import_batch b on b.id = c.import_id
        where c.id in (${request.renewalsCheckId}, ${request.paymentsCheckId}, ${request.unmatchedCheckId})
          and ${actor.userId} in (b.uploaded_by, c.requested_by)) as prepared,
      exists (select 1 from import_row w join member m on m.user_id = ${actor.userId}
        where w.check_id = ${request.renewalsCheckId} and (w.member_id = m.id or exists (
          select 1 from import_row_decision d where d.row_id = w.id and d.member_id = m.id))) as own
    from approval_request r where r.id = ${request.approvalRequestId}`);
  const facts = rows[0]!;
  const made = await db
    .select({ by: approvalDecision.decidedBy, as: approvalDecision.actingRole })
    .from(approvalDecision)
    .where(eq(approvalDecision.requestId, request.approvalRequestId));
  const held = approvers.filter((role) => roles.includes(role));
  const as = held.find((role) => !made.some((one) => one.as === role));
  const code = !held.length
    ? 'not_allowed'
    : facts.asked
      ? 'own_request'
      : facts.prepared
        ? 'own_file'
        : facts.own
          ? 'own_record'
          : !as || made.some((one) => one.by === actor.userId)
            ? 'already_decided'
            : null;
  return { code, as, others: made.length } as const;
}

/**
 * One of the two approvals, or the register sent back with a reason. The second approval adds all three sheets in the
 * same step. When anything changed since the request, nothing is added and the request ends, so that Finance asks again.
 */
export async function decideRegister(
  db: Database,
  actor: Actor,
  input: unknown,
): Promise<'returned' | 'waiting' | 'added'> {
  authorise(actor, 'register:approve');
  mustBeOpen();
  const data = parse(
    z.object({ request: z.uuid(), decision: z.enum(['approved', 'returned']), reason }),
    input,
  );
  if (!recentlyConfirmed(actor)) throw new ImportError('confirmation_needed');
  const result = await db.transaction(async (tx) => {
    const { request, asked } = await lockRequest(tx, data.request);
    // Read now, not from the session: a role may have ended a moment ago.
    const { code, as, others } = await refusalFor(
      tx,
      actor,
      request,
      await getActiveRoles(tx, actor.userId),
    );
    if (code) throw new ImportError(code);
    const tell = (key: string) =>
      queueMessage(tx, {
        kind: 'register.decided',
        to: asked.requestedBy,
        about: ['register', request.id],
        key: `${request.id}:${key}`,
      });

    let plan: Awaited<ReturnType<typeof planRegister>> | null = null;
    if (data.decision === 'approved') {
      try {
        plan = await planRegister(tx, request.renewalYear);
        if (plan.contents !== request.contents) throw new ImportError('out_of_date');
      } catch (error) {
        if (!(error instanceof ImportError)) throw error;
        await tx
          .update(approvalRequest)
          .set({ withdrawnAt: new Date() })
          .where(eq(approvalRequest.id, asked.id));
        await tell('ended');
        await audit(tx, null, request.id, 'register.out_of_date', {
          metadata: { why: error.code },
        });
        return { ended: error };
      }
    }
    await tx.insert(approvalDecision).values({
      requestId: asked.id,
      decidedBy: actor.userId,
      actingRole: as!,
      decision: data.decision,
      reason: data.reason,
    });
    await tell(as!);
    await audit(tx, actor.userId, request.id, `register.${data.decision}`, {
      reason: data.reason,
      metadata: { as: as! },
    });
    if (!plan) return { done: 'returned' as const };
    if (others + 1 < approvers.length) return { done: 'waiting' as const };
    await post(tx, actor, request, plan, data.reason);
    return { done: 'added' as const };
  });
  if (result.ended) throw result.ended;
  return result.done;
}

/** Everything or nothing. The totals before, added and after must agree to the kobo for each of the three sheets. */
async function post(
  tx: Transaction,
  actor: Actor,
  request: typeof registerRequest.$inferSelect,
  { sheets, renewals, payments, unmatched }: Awaited<ReturnType<typeof planRegister>>,
  why: string,
) {
  const before: Awaited<ReturnType<typeof earlierTotals>>[] = [];
  const commits: string[] = [];
  for (const { batch, check } of sheets) {
    before.push(await earlierTotals(tx, batch.source));
    const [commit] = await tx
      .insert(importCommit)
      .values({
        importId: batch.id,
        checkId: check.id,
        reason: why,
        approvedBy: actor.userId,
        approvedAt: new Date(),
      })
      .returning();
    commits.push(commit!.id);
  }
  const record = ({ batch, check }: Sheet, { row }: Planned) => {
    const { currency, amountMinor } = moneyOf(batch.source, row.data, {
      fileDate: batch.fileDate,
      format: check.dateFormat,
      currency: check.currency,
      positiveMeans: null,
    })!;
    return {
      fields: { currency, amountMinor, rowId: row.id, requestId: request.id },
      day: readDate(row.data.paidOn!, check.dateFormat)!,
      bank: referenceKey(row.data.bankReference ?? '') || null,
    };
  };
  const added = new Map<string, string>();
  for (const one of renewals.planned.filter(goesIn)) {
    const { fields, day } = record(renewals, one);
    const renewalReference = referenceKey(one.row.data.renewalReference!);
    const [kept] = await tx
      .insert(interimRenewal)
      .values({
        ...fields,
        memberId: one.plan.memberId!,
        renewalYear: request.renewalYear,
        renewalReference,
        tier: one.row.data.tier || null,
        purpose: one.row.data.purpose || null,
        confirmedOn: day,
      })
      .returning({ id: interimRenewal.id });
    added.set(renewalReference, kept!.id);
  }
  for (const one of payments.planned.filter(goesIn)) {
    const { fields, day, bank } = record(payments, one);
    await tx.insert(interimPayment).values({
      ...fields,
      renewalId: added.get(referenceKey(one.row.data.renewalReference!))!,
      sourceReference: referenceKey(one.row.data.sourceReference!),
      bankReference: bank,
      paidOn: day,
      payerName: one.row.data.payerName || null,
      receiptNumber: one.row.data.receiptNumber?.trim() || null,
    });
  }
  for (const one of unmatched.planned.filter(goesIn)) {
    const { fields, day, bank } = record(unmatched, one);
    await tx.insert(interimUnmatched).values({
      ...fields,
      sourceReference: referenceKey(one.row.data.sourceReference!),
      bankReference: bank,
      paidOn: day,
      refundRequested: one.row.reasons.includes('refund_requested'),
    });
  }
  for (const [index, { batch, check, planned, money }] of sheets.entries()) {
    const outcomes = planned.map(({ row, plan }) => ({
      ...plan,
      rowId: row.id,
      commitId: commits[index]!,
    }));
    for (let at = 0; at < outcomes.length; at += 500)
      await tx.insert(importRowOutcome).values(outcomes.slice(at, at + 500));
    const after = await earlierTotals(tx, batch.source);
    assertExact(before[index]!, money.addingByPeriod, after);
    await saveTotals(tx, check.id, 'before', before[index]!);
    await saveTotals(tx, check.id, 'added', money.addingByPeriod);
    await saveTotals(tx, check.id, 'after', after);
    await move(tx, batch, { status: 'committed' });
    await audit(tx, actor.userId, batch.id, 'import.committed', {
      reason: why,
      metadata: { register: request.id, added: planned.filter(goesIn).length },
    });
  }
  await audit(tx, actor.userId, request.id, 'register.added', {
    metadata: {
      year: request.renewalYear,
      renewals: added.size,
      payments: payments.planned.filter(goesIn).length,
      unmatched: unmatched.planned.filter(goesIn).length,
    },
  });
}

/** How far the money of one renewal goes. */
const paidState = (due: bigint, paid: bigint) =>
  paid === 0n ? 'unpaid' : paid < due ? 'part_paid' : paid === due ? 'paid' : 'overpaid';

/**
 * The register for the people who ask and approve: what could be asked for, what waits, and what was added. The
 * Membership Director sees who still owes, and the totals they answer for. Single amounts stay with Finance.
 */
export async function getRegisterDesk(db: Database, actor: Actor) {
  const asks = decide(actor, 'register:request') === 'allowed';
  if (!asks) authorise(actor, 'register:approve');
  const requester = sql<string>`(select u.name from "user" u where u.id = "approval_request"."requested_by")`;
  const requests = await db
    .select({
      request: registerRequest,
      reason: approvalRequest.reason,
      by: requester,
      byId: approvalRequest.requestedBy,
      open: isOpen,
      added: isAdded,
    })
    .from(registerRequest)
    .innerJoin(approvalRequest, eq(approvalRequest.id, registerRequest.approvalRequestId))
    .orderBy(sql`${registerRequest.createdAt} desc`)
    .limit(20);
  const decisionsOf = (requestId: string) =>
    db
      .select({
        by: user.name,
        as: approvalDecision.actingRole,
        decision: approvalDecision.decision,
        reason: approvalDecision.reason,
        at: approvalDecision.decidedAt,
      })
      .from(approvalDecision)
      .innerJoin(user, eq(user.id, approvalDecision.decidedBy))
      .where(eq(approvalDecision.requestId, requestId))
      .orderBy(asc(approvalDecision.decidedAt));
  const opened = requests.find((one) => one.open);
  const problemOf = async (year: number, contents?: string) => {
    try {
      const plan = await planRegister(db, year);
      if (contents && plan.contents !== contents) throw new ImportError('out_of_date');
      return null;
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
      return { code: error.code, reference: error.reference };
    }
  };
  const open = historyOpen();
  const { total, paid, receipts, openRows, renewals } = await compareSheets(db);
  const last = requests.find((one) => !one.open && !one.added);
  return {
    open,
    locked: getEnv().APP_ENV === 'production',
    asks,
    /** Only totals: how many people, how much, and what stays apart. */
    totals: renewals && { renewals: renewals.rows, ...total, ...paid, receipts, openRows },
    // The year matters only for a double invoice, so without one the rest is still checked.
    problem: asks && open && !opened && renewals ? await problemOf(0) : null,
    waiting: opened
      ? {
          id: opened.request.id,
          year: opened.request.renewalYear,
          reason: opened.reason,
          by: opened.by,
          at: opened.request.createdAt,
          isRequester: opened.byId === actor.userId,
          problem: await problemOf(opened.request.renewalYear, opened.request.contents),
          refusal: (await refusalFor(db, actor, opened.request, actor.roles)).code,
          decisions: await decisionsOf(opened.request.approvalRequestId),
        }
      : null,
    /** The newest request that came to nothing, so that nobody wonders where it went. */
    ended:
      last && !opened && last === requests[0]
        ? { decisions: await decisionsOf(last.request.approvalRequestId) }
        : null,
    added: await Promise.all(
      requests
        .filter((one) => one.added)
        .map(async ({ request }) => ({
          id: request.id,
          year: request.renewalYear,
          decisions: await decisionsOf(request.approvalRequestId),
          ...(await addedRegister(db, request, asks)),
        })),
    ),
  };
}
export type RegisterDesk = Awaited<ReturnType<typeof getRegisterDesk>>;

/** What went in, and the people and the money that still need a decision. */
async function addedRegister(
  db: Database,
  request: typeof registerRequest.$inferSelect,
  withAmounts: boolean,
) {
  const received = sql<string>`coalesce((select sum(p.amount_minor) from interim_payment p
    where p.renewal_id = "interim_renewal"."id"), 0)`;
  const [rows, open, left] = await Promise.all([
    db
      .select({
        reference: interimRenewal.renewalReference,
        name: member.fullName,
        chapterId: member.chapterId,
        currency: interimRenewal.currency,
        due: interimRenewal.amountMinor,
        received,
      })
      .from(interimRenewal)
      .innerJoin(member, eq(member.id, interimRenewal.memberId))
      .where(eq(interimRenewal.requestId, request.id))
      .orderBy(asc(interimRenewal.renewalReference)),
    withAmounts
      ? db
          .select({
            reference: interimUnmatched.sourceReference,
            bankReference: interimUnmatched.bankReference,
            paidOn: interimUnmatched.paidOn,
            amountMinor: interimUnmatched.amountMinor,
            currency: interimUnmatched.currency,
            refundRequested: interimUnmatched.refundRequested,
            /** The portal has since recorded the same bank transfer for somebody. */
            settledBy: sql<
              string | null
            >`(select p.reference from payment p join bank_entry b on b.id = p.bank_entry_id
              where bank_key(b.bank_reference) = "interim_unmatched"."bank_reference" limit 1)`,
          })
          .from(interimUnmatched)
          .where(eq(interimUnmatched.requestId, request.id))
          .orderBy(asc(interimUnmatched.sourceReference))
      : null,
    db
      .select({ file: importBatch.reference, n: sql<number>`count(*)::int` })
      .from(importRowOutcome)
      .innerJoin(importRow, eq(importRow.id, importRowOutcome.rowId))
      .innerJoin(importCheck, eq(importCheck.id, importRow.checkId))
      .innerJoin(importBatch, eq(importBatch.id, importCheck.importId))
      .where(
        and(
          eq(importRowOutcome.outcome, 'left_out'),
          inArray(importRow.checkId, [
            request.renewalsCheckId,
            request.paymentsCheckId,
            request.unmatchedCheckId,
          ]),
        ),
      )
      .groupBy(importBatch.reference)
      .orderBy(asc(importBatch.reference)),
  ]);
  const people = rows.map(({ due, received: sum, ...row }) => {
    const got = BigInt(sum);
    return {
      ...row,
      state: paidState(due, got),
      dueMinor: withAmounts ? due : null,
      paidMinor: withAmounts ? got : null,
    } as const;
  });
  return {
    renewals: people.length,
    dueMinor: rows.reduce((sum, row) => sum + row.due, 0n),
    paidMinor: rows.reduce((sum, row) => sum + BigInt(row.received), 0n),
    toDecide: people.filter((one) => one.state !== 'paid'),
    unmatched: open,
    leftOut: left,
  };
}

/** For the list of things that wait for a director. */
export async function countWaitingRegisters(db: Database, actor: Actor): Promise<number> {
  authorise(actor, 'register:approve');
  return db.$count(registerRequest, isOpen);
}

/** A person's own dues from the January register, with the money counted and the old receipt numbers. */
export async function getOwnRegister(db: Database, actor: Actor) {
  authorise(actor, 'own_ledger:view');
  const [own] = await db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, actor.userId));
  return own ? registersOf(db, own.id) : [];
}
export type OwnRegister = Awaited<ReturnType<typeof getOwnRegister>>;
