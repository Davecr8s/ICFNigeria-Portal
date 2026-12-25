import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database, Executor } from '@/platform/database/client';
import { member, renewalStatus } from '@/platform/database/schema';
import type { Actor } from '@/platform/permissions/policy';
import { getStanding, standingNeeded } from '@/platform/permissions/standing';
import { openCycles, type OpenCycle } from './cycles';
import type { MemberRow } from './eligibility';
import { FinanceError } from './errors';
import {
  assessDues,
  fingerprint,
  issueInvoice,
  listOwnInvoices,
  previewInvoice,
  writeInvoice,
  type Bill,
  type InvoiceHold,
  type OwnInvoice,
} from './invoices';
import { authorise, parse, renewalsOpen, violated } from './shared';

type Year = Pick<OpenCycle, 'year' | 'termStartsOn' | 'termEndsOn' | 'graceEndsOn'>;
export type OwnRenewal =
  | { step: 'closed' }
  | { step: 'not_member' }
  | ({ step: 'renewed' } & Year)
  | ({ step: 'interim' } & Year)
  | ({ step: 'held'; holds: InvoiceHold[] } & Year)
  | ({ step: 'confirm'; name: string; bill: Bill; token: string } & Year)
  | ({ step: 'pay'; invoice: OwnInvoice } & Year)
  | ({ step: 'settled'; invoice: OwnInvoice } & Year);

async function ownMember(db: Executor, actor: Actor): Promise<MemberRow | null> {
  authorise(actor, 'own_renewal:confirm');
  if (!standingNeeded['own_renewal:confirm']!.includes(await getStanding(db, actor.userId)))
    return null;
  const [person] = await db.select().from(member).where(eq(member.userId, actor.userId));
  // A pending member pays dues for joining, not for renewing.
  return person && person.chapterStatus !== 'pending' ? person : null;
}

/** The year a member renews next: the earliest open one that no membership period covers. */
async function nextCycle(db: Executor, memberId: string) {
  const cycles = await openCycles(db);
  if (!cycles.length) return null;
  const rows = await db
    .select()
    .from(renewalStatus)
    .where(
      and(
        eq(renewalStatus.memberId, memberId),
        inArray(
          renewalStatus.cycleId,
          cycles.map((cycle) => cycle.id),
        ),
      ),
    );
  const all = cycles.flatMap((cycle) => {
    const now = rows.find((row) => row.cycleId === cycle.id);
    return now ? [{ cycle, now }] : [];
  });
  return (
    all.find(({ now }) => now.state !== 'renewed' && now.state !== 'interim') ?? all.at(-1) ?? null
  );
}

const tokenFor = (cycle: OpenCycle, person: MemberRow, bill: Bill) =>
  fingerprint([cycle.id, person.id, person.fullName, person.chapterId, bill]);

/** Where the person is in their own renewal. Reads only: opening the page never makes an invoice. */
export async function getOwnRenewal(db: Database, actor: Actor): Promise<OwnRenewal> {
  const person = await ownMember(db, actor);
  if (!person) return { step: 'not_member' };
  if (!renewalsOpen()) return { step: 'closed' };
  const next = await nextCycle(db, person.id);
  if (!next) return { step: 'closed' };
  const { cycle, now } = next;
  const { year, termStartsOn, termEndsOn, graceEndsOn } = cycle;
  const about = { year, termStartsOn, termEndsOn, graceEndsOn };
  if (now.state === 'renewed' || now.state === 'interim') return { step: now.state, ...about };
  if (now.invoiceId) {
    const invoice = (await listOwnInvoices(db, actor))?.find((bill) => bill.id === now.invoiceId);
    if (invoice) return { step: now.state === 'settled' ? 'settled' : 'pay', invoice, ...about };
  }
  const { holds, bill } = await assessDues(db, person, cycle.scheduleId);
  if (!bill) return { step: 'held', holds, ...about };
  return {
    step: 'confirm',
    name: person.fullName,
    bill,
    token: tokenFor(cycle, person, bill),
    ...about,
  };
}

/**
 * The member agrees to their own dues, which issues the invoice (D03). Nothing is charged. Pressing twice, or
 * in two windows, gives the same invoice. If a fee or the evidence changed since they looked, it is refused.
 */
export async function confirmDues(db: Database, actor: Actor, input: unknown): Promise<string> {
  authorise(actor, 'own_renewal:confirm');
  if (!renewalsOpen()) throw new FinanceError('renewals_closed');
  const { token } = parse(z.object({ token: z.string().length(64) }), input);
  try {
    return await db.transaction(async (tx) => {
      const found = await ownMember(tx, actor);
      if (!found) throw new FinanceError('not_allowed');
      const [person] = await tx.select().from(member).where(eq(member.id, found.id)).for('update');
      const next = await nextCycle(tx, person!.id);
      if (!next || next.now.state === 'renewed' || next.now.state === 'interim')
        throw new FinanceError('not_open');
      if (next.now.reference) return next.now.reference;
      const { bill } = await assessDues(tx, person!, next.cycle.scheduleId);
      if (!bill) throw new FinanceError('held');
      if (tokenFor(next.cycle, person!, bill) !== token) throw new FinanceError('changed');
      return writeInvoice(tx, actor, person!, bill, {
        kind: 'own_renewal',
        payerId: null,
        payerName: person!.fullName,
        replaces: null,
      });
    });
  } catch (error) {
    if (violated(error) === 'invoice_one_dues') throw new FinanceError('changed');
    throw error;
  }
}

export const renewalGroupSize = 25;
const duesOf = (memberId: string, schedule: string) => ({
  member: memberId,
  kind: 'dues' as const,
  schedule,
});

/** Members who have not confirmed their dues, with the invoice each would get or what holds it. */
export async function listRenewalsToIssue(db: Database, actor: Actor, page: number) {
  authorise(actor, 'invoice:issue');
  const cycles = renewalsOpen() ? await openCycles(db) : [];
  if (!cycles.length) return { rows: [], total: 0 };
  const wanted = and(
    inArray(
      renewalStatus.cycleId,
      cycles.map((cycle) => cycle.id),
    ),
    eq(renewalStatus.state, 'not_started'),
    inArray(renewalStatus.chapterStatus, ['active', 'lapsed']),
    // Nobody issues their own invoice here. They confirm it themselves.
    sql`${member.userId} is distinct from ${actor.userId}`,
  );
  const people = db
    .select({ id: member.id, year: renewalStatus.renewalYear, cycle: renewalStatus.cycleId })
    .from(renewalStatus)
    .innerJoin(member, eq(member.id, renewalStatus.memberId))
    .where(wanted);
  // Counted first: adding a limit changes the query itself, and the count would then stop at one page.
  const total = await db.$count(people.as('people'));
  const found = await people
    .orderBy(asc(renewalStatus.renewalYear), asc(member.fullName), asc(member.id))
    .limit(renewalGroupSize)
    .offset((page - 1) * renewalGroupSize);
  const rows = [];
  for (const { id, year, cycle } of found) {
    const { scheduleId } = cycles.find((one) => one.id === cycle)!;
    const drawn = await previewInvoice(db, actor, duesOf(id, scheduleId));
    rows.push({ id, year, cycle, ...drawn });
  }
  return { rows, total };
}

/**
 * Issues the invoices that were ticked, each on its own, so that one refusal does not stop the others. Someone
 * who was invoiced in the meantime is left out, so sending the form twice changes nothing.
 */
export async function issueRenewals(db: Database, actor: Actor, input: unknown) {
  authorise(actor, 'invoice:issue');
  if (!renewalsOpen()) throw new FinanceError('renewals_closed');
  const { people } = parse(
    z.object({
      people: z
        .array(
          z
            .string()
            .transform((text) => text.split(':'))
            .pipe(z.tuple([z.uuid(), z.uuid(), z.string().length(64)])),
        )
        .min(1)
        .max(renewalGroupSize),
    }),
    input,
  );
  const cycles = await openCycles(db);
  let issued = 0;
  for (const [cycleId, id, token] of people) {
    const cycle = cycles.find((one) => one.id === cycleId);
    if (!cycle) continue;
    try {
      await issueInvoice(db, actor, { ...duesOf(id, cycle.scheduleId), token });
      issued += 1;
    } catch (error) {
      if (!(error instanceof FinanceError)) throw error;
    }
  }
  return { issued, skipped: people.length - issued };
}
