import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addFee,
  checkPayment,
  createSchedule,
  decideCorrection,
  decideSchedule,
  exportInvoices,
  exportReport,
  getCorrection,
  getFinanceTotals,
  getSchedule,
  invoiceFilters,
  listAccounts,
  listAttempts,
  listCorrections,
  listDifferences,
  listExceptions,
  listInvoices,
  listNotices,
  listPayments,
  listPayouts,
  listTransfers,
  recordRefund,
  reportFilters,
  requestCorrection,
  startPayment,
  submitSchedule,
} from '@/modules/finance';
import {
  exportMembers,
  getMembershipTotals,
  getOwnProfile,
  listMembers,
  listAccountRequests,
  listPrivacy,
  listRenewals,
  listReviews,
  memberFilters,
  recordNumber,
  updateOwnProfile,
} from '@/modules/identity';
import { getRegisterDesk, listApplications } from '@/modules/membership';
import { saveEvent, submitEvent } from '@/modules/education';
import { figures, figuresFor, readMeasures, type Reading } from '@/modules/reporting';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  chapterStatusChange,
  feeRule,
  feeSchedule,
  globalStatusCheck,
  member,
  memberProfile,
  payment,
  paymentAttempt,
  storedFile,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { readCsv } from '@/platform/files/csv';
import { stopSender } from '@/platform/jobs/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { approvedWorkshop, memberPerson, payInvoice, pretend, workshopInvoice } from './payments';
import { createPerson } from './people';

// Every person, price and payment is invented. Other test files leave records behind, so the sums here compare before
// and after, or use days on which nothing else happened.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const fee = 150_050n;
const reason = 'A good reason';
const code = () => randomUUID().slice(0, 8).toUpperCase();
const dayIn = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
const thisMonth = { from: `${dayIn(0).slice(0, 8)}01`, to: dayIn(0) };
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; message: string }) => error.code ?? error.message,
  );
const read = (actor: Actor, key: string, period = thisMonth): Promise<Reading> =>
  figures.find((figure) => figure.key === key)!.load(db, actor, period);
const count = async (actor: Actor, key: string) => (await read(actor, key)).count!;
const fact = (reading: Reading, label: string) =>
  reading.facts!.find((one) => one.label === label)!.value;
const inMoney = (reading: Reading, label: string, currency = 'NGN') =>
  (fact(reading, label) as { currency: string; minor: bigint }[]).find(
    (one) => one.currency === currency,
  )?.minor ?? 0n;
/** A downloaded file as records, by the names in its first row. */
const records = (body: string) => {
  const file = readCsv(body);
  if (!file.ok) {
    if (file.problem === 'empty') return [];
    throw new Error(file.problem);
  }
  return file.rows.map(({ cells }) =>
    Object.fromEntries(file.headings.map((name, at) => [name, cells[at] ?? ''])),
  );
};

let finance: Actor;
let president: Actor;
let director: Actor;
let board: Actor;
let rule: string;
beforeAll(async () => {
  await owner.connect();
  // The other files filled the tables in seconds. PostgreSQL would refresh its statistics by itself, but later.
  // Only the owner of the tables can: for the app's own role it is skipped with no more than a warning.
  await owner.query('analyze');
  finance = await as('finance_director');
  president = await as('president');
  director = await as('membership_director');
  board = await as('board_member');
  rule = await approvedWorkshop(finance, president);
});
beforeEach(() => {
  settings.current = {
    INVOICES_MODE: 'open',
    PAYMENTS_MODE: 'mock',
    CORRECTIONS_MODE: 'open',
    TRANSFERS_MODE: 'open',
    RECONCILIATION_MODE: 'open',
  };
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
});

async function owes() {
  const who = await memberPerson();
  return { who, bill: await workshopInvoice(finance, rule, who.id) };
}
type Page = { q: string; status: string; page: number };
type Lister = (actor: Actor, state: Page) => Promise<{ rows: object[]; total: number }>;
/** The list behind each address that a figure can lead to, and what names one of its rows. */
const lists: Record<string, [Lister, (row: never) => string]> = {
  '/staff/membership': [
    (actor, state) => listApplications(db, actor, state),
    (row: { reference: string }) => row.reference,
  ],
  '/staff/membership/privacy': [
    (actor, state) => listPrivacy(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/membership/members': [
    (actor, state) => listMembers(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/membership/activation': [
    (actor, state) => listAccountRequests(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/membership/renewals': [
    (actor, state) => listRenewals(db, actor, state),
    (row: { id: string; year: number }) => `${row.id} ${row.year}`,
  ],
  '/staff/finance/payments': [
    (actor, state) => listAttempts(db, actor, state),
    (row: { reference: string }) => row.reference,
  ],
  '/staff/finance/notices': [
    (actor, state) => listNotices(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/finance/exceptions': [
    (actor, state) => listExceptions(db, actor, state),
    (row: { id: string; why: string }) => `${row.id} ${row.why}`,
  ],
  '/staff/finance/transfers': [
    (actor, state) => listTransfers(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/finance/corrections': [
    (actor, state) => listCorrections(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/finance/payouts': [
    (actor, state) => listPayouts(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/finance/differences': [
    (actor, state) => listDifferences(db, actor, state),
    (row: { id: string; kind: string }) => `${row.id} ${row.kind}`,
  ],
  '/staff/finance/invoices': [
    (actor, state) => listInvoices(db, actor, state),
    (row: { reference: string }) => row.reference,
  ],
  '/staff/finance/accounts': [
    (actor, state) => listAccounts(db, actor, state),
    (row: { id: string }) => row.id,
  ],
  '/staff/finance/reports': [
    (actor, state) => listPayments(db, actor, thisMonth, state),
    (row: { reference: string }) => row.reference,
  ],
};
async function everyRow(path: string, actor: Actor, status: string) {
  const [list, name] = lists[path]!;
  const found = new Map<string, object>();
  for (let page = 1; ; page += 1) {
    const { rows } = await list(actor, { q: '', status, page });
    if (!rows.length) return found;
    for (const row of rows) found.set(name(row as never), row);
  }
}

describe('an invented ledger, worked out by hand (FIN-14, GOV-01)', () => {
  it('gives these exact sums, and the list, the file and the Board page agree', async () => {
    const days = { from: '2004-03-01', to: '2004-03-31' };
    const before = {
      open: await read(finance, 'invoices_open'),
      part: await read(finance, 'invoices_part'),
      board: await read(board, 'board_owed'),
      credit: await count(finance, 'credit'),
      exceptions: await count(finance, 'exceptions'),
    };
    // Five invoices of 1,500.50. Paid in full; 500.00 paid; nothing paid; 2,000.00 paid; and paid, then 300.50 refunded.
    const [full, part, , over, refunded] = [
      await owes(),
      await owes(),
      await owes(),
      await owes(),
      await owes(),
    ];
    await payInvoice(finance.userId, full.bill.id, fee, '2004-03-01');
    await payInvoice(finance.userId, part.bill.id, 50_000n, '2004-03-10');
    const gateway = pretend({
      verify: async (reference: string) => ({
        reference,
        status: 'succeeded' as const,
        amount: { amountMinor: 200_000n, currency: 'NGN' },
        // Half past eleven at night in London on the last day of February is already March in Lagos.
        paidAt: new Date('2004-02-29T23:30:00Z'),
      }),
    });
    const online = await startPayment(db, gateway, over.who.actor, { invoice: over.bill.id });
    const [attempt] = await db
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.providerReference, online));
    await checkPayment(db, gateway, attempt!.id);
    const paid = await payInvoice(finance.userId, refunded.bill.id, fee, '2004-03-31');
    const correction = await requestCorrection(db, finance, {
      payment: paid.id,
      kind: 'refund',
      amount: '300.50',
      reason,
      evidence: reason,
    });
    const { id } = (await getCorrection(db, finance, correction))!;
    const waiting = await count(finance, 'corrections_waiting');
    const refunds = await count(finance, 'refunds');
    await decideCorrection(db, president, { correction: id, decision: 'approved', reason });
    expect(await count(finance, 'corrections_waiting')).toBe(waiting - 1);
    expect(await count(finance, 'refunds')).toBe(refunds + 1);
    await recordRefund(db, finance, {
      correction: id,
      reference: `RF-${code()}`,
      happenedOn: dayIn(0),
      evidence: reason,
    });
    expect(await count(finance, 'refunds')).toBe(refunds);

    // The provider's 2,000.00 does not fit, so nothing of it counts until a person looks. That invoice stays open.
    const open = await read(finance, 'invoices_open');
    expect(open.count! - before.open.count!).toBe(4);
    // 1,000.50 + 1,500.50 + 1,500.50 + 300.50
    const owed = 100_050n + 150_050n + 150_050n + 30_050n;
    expect(inMoney(open, 'Outstanding') - inMoney(before.open, 'Outstanding')).toBe(owed);
    const partNow = await read(finance, 'invoices_part');
    expect(partNow.count! - before.part.count!).toBe(2);
    expect(inMoney(partNow, 'Still owed') - inMoney(before.part, 'Still owed')).toBe(130_100n);
    expect(await count(finance, 'exceptions')).toBe(before.exceptions + 1);
    expect(await count(finance, 'credit')).toBe(before.credit);
    const forBoard = await read(board, 'board_owed');
    expect(fact(forBoard, 'Invoices to pay')).toBe(open.count);
    expect(inMoney(forBoard, 'Outstanding')).toBe(inMoney(open, 'Outstanding'));
    // A workshop is not dues.
    expect(fact(forBoard, 'Of which dues')).toEqual(fact(before.board, 'Of which dues'));

    // 1,500.50 + 500.00 + 1,500.50 came in; 300.50 went back.
    const received = await read(finance, 'payments_received', days);
    expect(received.count).toBe(3);
    expect(inMoney(received, 'Received')).toBe(350_100n);
    expect(inMoney(received, 'On invoices')).toBe(320_050n);
    expect(inMoney(received, 'Went back')).toBe(30_050n);
    expect(inMoney(received, 'Credit not applied')).toBe(0n);
    const boardReceived = await read(board, 'board_received', days);
    for (const label of ['Received', 'On invoices', 'Went back'])
      expect(inMoney(boardReceived, label), label).toBe(inMoney(received, label));
    const file = await exportReport(db, finance, { report: 'payments', ...days, reason });
    expect(
      records(file.body).reduce(
        (sum, row) => sum + Number(row['Received (once for each payment)']),
        0,
      ),
    ).toBeCloseTo(3501);
  });

  it('puts a payment near midnight on its day in Lagos', async () => {
    const { who, bill } = await owes();
    const gateway = pretend({
      verify: async (reference: string) => ({
        reference,
        status: 'succeeded' as const,
        amount: { amountMinor: fee, currency: 'NGN' },
        paidAt: new Date('2004-04-30T23:30:00Z'),
      }),
    });
    const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    const [attempt] = await db
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.providerReference, reference));
    await checkPayment(db, gateway, attempt!.id);
    const april = await read(finance, 'payments_received', {
      from: '2004-04-01',
      to: '2004-04-30',
    });
    const may = await read(finance, 'payments_received', { from: '2004-05-01', to: '2004-05-31' });
    expect([april.count, may.count]).toEqual([0, 1]);
    // Nothing found is an empty sum, not a zero in a currency that nobody used.
    expect(fact(april, 'Received')).toEqual([]);
  });

  it('never adds two currencies together', async () => {
    const before = await read(finance, 'invoices_open');
    const schedule = await createSchedule(db, finance, {
      name: `Invented ${code()}`,
      effectiveFrom: dayIn(0),
      dueDays: '14',
    });
    // The portal has naira fees only. The tables allow another currency, so the sums must too.
    await db.update(feeSchedule).set({ currency: 'USD' }).where(eq(feeSchedule.id, schedule));
    await addFee(db, finance, {
      schedule,
      code: code(),
      purpose: 'other',
      description: 'Invented talk',
      amount: '20.25',
    });
    await submitSchedule(db, finance, { schedule, reason });
    await decideSchedule(db, president, {
      schedule,
      request: (await getSchedule(db, president, schedule))!.requestId,
      decision: 'approved',
      reason,
    });
    const [dollars] = await db.select().from(feeRule).where(eq(feeRule.scheduleId, schedule));
    const who = await memberPerson();
    await workshopInvoice(finance, dollars!.id, who.id);
    const after = await read(finance, 'invoices_open');
    expect(after.count).toBe(before.count! + 1);
    expect(inMoney(after, 'Outstanding')).toBe(inMoney(before, 'Outstanding'));
    expect(inMoney(after, 'Outstanding', 'USD') - inMoney(before, 'Outstanding', 'USD')).toBe(
      2_025n,
    );
  });

  it('counts a failed payment until its invoice is paid', async () => {
    const { who, bill } = await owes();
    const before = await count(finance, 'payments_failed');
    const gateway = pretend({
      verify: async (reference: string) => ({
        reference,
        status: 'failed' as const,
        amount: { amountMinor: fee, currency: 'NGN' },
        paidAt: null,
      }),
    });
    const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    const [attempt] = await db
      .select()
      .from(paymentAttempt)
      .where(eq(paymentAttempt.providerReference, reference));
    await checkPayment(db, gateway, attempt!.id);
    expect(await count(finance, 'payments_failed')).toBe(before + 1);
    await payInvoice(finance.userId, bill.id, fee);
    expect(await count(finance, 'payments_failed')).toBe(before);
  });

  it('calls an invoice late only after its due day', async () => {
    const { bill } = await owes();
    const before = await count(finance, 'invoices_late');
    const due = async (day: string) => {
      await owner.query('begin');
      await owner.query('alter table invoice disable trigger user');
      await owner.query('update invoice set due_on = $1 where id = $2', [day, bill.id]);
      await owner.query('alter table invoice enable trigger user');
      await owner.query('commit');
    };
    await due(dayIn(0));
    expect(await count(finance, 'invoices_late')).toBe(before);
    await due(dayIn(-1));
    expect(await count(finance, 'invoices_late')).toBe(before + 1);
  });
});

describe('membership figures (MEM-16)', () => {
  const inList = async (id: string, status: string) =>
    // The whole record number finds one person, whatever the other test files left behind.
    (await listMembers(db, director, { q: id, status, page: 1 })).rows.some((row) => row.id === id);
  type Finding = Partial<typeof globalStatusCheck.$inferInsert> & {
    status: (typeof globalStatusCheck.$inferInsert)['status'];
  };
  const finding = (memberId: string, more: Finding) =>
    db.insert(globalStatusCheck).values({ memberId, source: 'Invented report', ...more });

  it('finds the ICF Global mismatches, and only those', async () => {
    const before = await count(director, 'global_check');
    const cases: [string, Finding | null, boolean][] = [
      ['nothing recorded', null, true],
      ['only claimed', { status: 'claimed' }, true],
      ['unclear', { status: 'unclear' }, true],
      ['expired', { status: 'expired' }, true],
      ['valid until yesterday', { status: 'valid', validUntil: dayIn(-1) }, true],
      ['valid without a last day', { status: 'valid' }, true],
      ['valid until today', { status: 'valid', validUntil: dayIn(0) }, false],
      ['not a member of ICF Global', { status: 'not_claimed' }, false],
    ];
    for (const [name, found, isMismatch] of cases) {
      const { id } = await memberPerson();
      if (found) await finding(id, found);
      expect(await inList(id, 'ICF Global to check'), name).toBe(isMismatch);
      expect(await inList(id, 'ICF Global valid'), name).toBe(name === 'valid until today');
    }
    // "Not a member" beside a verified ICF Global ID is a conflict. A suspended member is not follow-up work.
    const { id } = await memberPerson();
    await finding(id, { status: 'not_claimed' });
    await db.insert(verifiedGlobalId).values({
      memberId: id,
      globalId: `G${code()}`,
      evidence: 'Invented',
      verifiedBy: director.userId,
    });
    expect(await inList(id, 'ICF Global to check')).toBe(true);
    const suspended = await memberPerson('suspended');
    expect(await inList(suspended.id, 'ICF Global to check')).toBe(false);
    expect(await count(director, 'global_check')).toBe(before + 7);
    // A newer finding replaces the older one.
    await finding(id, {
      status: 'valid',
      validUntil: dayIn(30),
      recordedAt: new Date(Date.now() + 1000),
      reportDate: '2026-12-20',
    });
    expect(await inList(id, 'ICF Global to check')).toBe(false);
    expect((await read(director, 'global_check')).since!.day! >= '2026-12-20').toBe(true);
  });

  it('counts an event that waits for approval, for those who may decide', async () => {
    const team = await as('education_team');
    const before = await count(director, 'approve_events');
    const event = await saveEvent(db, team, {
      title: 'Invented event',
      description: 'An invented event.',
      hostName: 'Host Example',
      startsAt: `${dayIn(5)}T10:00`,
      endsAt: `${dayIn(5)}T11:00`,
      capacity: 5,
      audience: 'members',
    });
    expect(await count(director, 'approve_events')).toBe(before);
    await submitEvent(db, team, { event, reason });
    expect(await count(director, 'approve_events')).toBe(before + 1);
    expect(await refusal(count(board, 'approve_events'))).toBe('not_allowed');
  });

  it('calls a profile complete exactly when the member is asked for nothing more', async () => {
    const { actor, id } = await memberPerson();
    const tasks = async () =>
      (await getOwnProfile(db, actor))!.tasks.filter((task) => task.field !== 'corrections').length;
    const agree = async (missing: number) => {
      expect(await tasks()).toBe(missing);
      expect(await inList(id, 'Profile not complete')).toBe(missing > 0);
    };
    await agree(8);
    const all = {
      biography: 'Invented',
      coachingNiche: 'Invented',
      linkedinUrl: 'https://www.linkedin.com/in/invented',
      phone: '+2348000000000',
      city: 'Invented',
      region: 'Lagos',
      country: 'NG',
    };
    const save = async (fields: object) =>
      updateOwnProfile(db, actor, {
        ...fields,
        version: (await getOwnProfile(db, actor))!.version,
      });
    await save(all);
    await agree(1);
    const photo = randomUUID();
    await db.insert(storedFile).values({
      id: photo,
      kind: 'headshot',
      storageKey: `files/test/${photo}`,
      originalName: 'me.png',
      contentType: 'image/png',
      byteSize: 1,
      sha256: randomUUID().replaceAll('-', '').repeat(2),
      uploadedBy: actor.userId,
      scanStatus: 'pending',
    });
    await db
      .update(memberProfile)
      .set({ photoFileId: photo })
      .where(eq(memberProfile.memberId, id));
    await agree(0);
    for (const field of Object.keys(all)) {
      const rest = Object.entries(all).filter(([name]) => name !== field);
      await save(Object.fromEntries(rest));
      expect(await inList(id, 'Profile not complete'), field).toBe(true);
      expect(await tasks(), field).toBeGreaterThan(0);
    }
    await save(all);
    await agree(0);
    await db
      .update(storedFile)
      .set({ removedAt: new Date(), removeReason: reason })
      .where(eq(storedFile.id, photo));
    await agree(1);
  });

  it('counts growth by the day in Lagos, and people who left or came back', async () => {
    const days = { from: '2005-02-01', to: '2005-02-28' };
    const move = async (steps: [to: 'pending' | 'active' | 'lapsed', at: string][]) => {
      const [row] = await db
        .insert(member)
        .values({ fullName: `Growth ${code()} Example`, chapterId: `T-${code()}` })
        .returning();
      let from: 'pending' | 'active' | 'lapsed' | null = null;
      for (const [to, at] of steps) {
        // Only the owner of the test database can write history of another day.
        await owner.query('alter table chapter_status_change disable trigger user');
        await owner.query(
          `insert into chapter_status_change (id, member_id, from_status, to_status, reason, changed_at)
           values ($1, $2, $3, $4, $5, $6)`,
          [randomUUID(), row!.id, from, to, reason, at],
        );
        await owner.query('alter table chapter_status_change enable trigger user');
        from = to;
      }
    };
    await move([
      ['pending', '2005-01-05T10:00:00Z'],
      ['active', '2005-01-31T23:30:00Z'], // 1 February in Lagos
      ['lapsed', '2005-02-28T23:30:00Z'], // 1 March in Lagos
    ]);
    await move([
      ['active', '2005-01-10T10:00:00Z'],
      ['lapsed', '2005-02-10T10:00:00Z'],
      ['active', '2005-02-20T10:00:00Z'],
    ]);
    await move([['pending', '2005-02-10T10:00:00Z']]);
    const { joined, returned, left } = await getMembershipTotals(db, board, days);
    expect({ joined, returned, left }).toEqual({ joined: 1, returned: 1, left: 1 });
    expect(fact(await read(board, 'board_growth', days), 'Net change')).toBe(1);
  });

  it('gives the Board the same numbers as the lists', async () => {
    const now = await read(board, 'board_members');
    for (const status of ['Active', 'Lapsed', 'Pending'])
      expect(fact(now, status), status).toBe(
        (await everyRow('/staff/membership/members', director, status)).size,
      );
    const open = await read(board, 'board_exceptions');
    const totals = await getFinanceTotals(db, board, thisMonth);
    expect(fact(open, 'Transfers without an owner')).toBe(await count(finance, 'transfers'));
    expect(fact(open, 'Money to check')).toBe(await count(finance, 'exceptions'));
    expect(totals.differences).toBe(
      (await count(finance, 'differences')) + (await count(finance, 'differences_waiting')),
    );
    const applications = await read(board, 'board_applications');
    expect(fact(applications, 'Awaiting review')).toBe(await count(director, 'applications'));
  });
});

describe('every figure', () => {
  it('has a meaning, a source, an owner and its own key', () => {
    expect(new Set(figures.map((figure) => figure.key)).size).toBe(figures.length);
    for (const figure of figures) {
      for (const words of [figure.means, figure.source, figure.owner, figure.label])
        expect(words.length, figure.key).toBeGreaterThan(3);
      if (figure.group === 'todo') expect(figure.next, figure.key).toBeTruthy();
      // The Board gets no way to a record.
      expect(Boolean(figure.href), figure.key).toBe(figure.area !== 'board');
    }
  });

  it('equals the records on every page of the list that it opens', async () => {
    let compared = 0;
    for (const figure of figures.filter((one) => ['membership', 'finance'].includes(one.area))) {
      const actor = figure.area === 'finance' ? finance : director;
      const { pathname, searchParams } = new URL(figure.href!(thisMonth), 'http://x');
      const expected = (await figure.load(db, actor, thisMonth)).count;
      if (pathname === '/staff/membership/reviews') {
        expect((await listReviews(db, actor)).open.length).toBe(expected);
      } else if (pathname === '/staff/register') {
        expect((await getRegisterDesk(db, actor)).waiting ? 1 : 0, figure.key).toBe(expected);
      } else {
        const status = searchParams.get('status') ?? '';
        expect((await everyRow(pathname, actor, status)).size, figure.key).toBe(expected);
      }
      compared += 1;
    }
    expect(compared).toBeGreaterThan(25);
  }, 30_000);

  it('lists an account under the status that its own sums give', async () => {
    const all = await everyRow('/staff/finance/accounts', finance, '');
    type Row = { owedMinor: bigint; creditMinor: bigint };
    const rules: Record<string, (row: Row) => boolean> = {
      'Owes money': (row) => row.owedMinor > 0n,
      'Credit not applied': (row) => row.creditMinor > 0n,
      Settled: (row) => row.owedMinor === 0n && row.creditMinor === 0n,
    };
    for (const [status, rule] of Object.entries(rules)) {
      const expected = [...all].filter(([, row]) => rule(row as Row)).map(([id]) => id);
      const found = await everyRow('/staff/finance/accounts', finance, status);
      expect([...found.keys()].sort(), status).toEqual(expected.sort());
    }
    // It reads every page of every account that the other test files left behind.
  }, 30_000);

  it('is read only by the roles that may, whatever a page shows', async () => {
    for (const role of roles) {
      const actor = actorWith([role], { userId: finance.userId });
      const offered = new Set(
        (['membership', 'finance', 'approvals', 'board'] as const).flatMap((area) =>
          figuresFor(actor, area).map((figure) => figure.key),
        ),
      );
      for (const figure of figures) {
        const may = decide(actor, figure.permission) === 'allowed';
        expect(offered.has(figure.key), `${role} ${figure.key}`).toBe(may);
        const answer = await refusal(figure.load(db, actor, thisMonth));
        expect(answer, `${role} ${figure.key}`).toBe(may ? 'accepted' : 'not_allowed');
      }
      const measured = await refusal(readMeasures(db, actor, thisMonth));
      expect(measured, role).toBe(
        [
          'membership_director',
          'finance_director',
          'education_director',
          'president',
          'vice_president',
          'board_member',
        ].includes(role)
          ? 'accepted'
          : 'not_allowed',
      );
    }
    expect(figuresFor(actorWith(['membership_support']), 'finance')).toEqual([]);
    expect(figuresFor(actorWith(['finance_support']), 'finance').map(({ key }) => key)).toEqual([
      'transfers',
      'transfers_waiting',
    ]);
    expect(figuresFor(actorWith(['board_member'], { mfaVerified: false }), 'board')).toEqual([]);
    // Every figure for every role, over what the other test files left behind.
  }, 30_000);

  it('says nothing about a person to the Board', async () => {
    const known = (await db.select({ name: member.fullName, id: member.id }).from(member)).flatMap(
      (row) => [row.name, row.id],
    );
    const said = JSON.stringify(
      await Promise.all(
        figuresFor(board, 'board').map((figure) => figure.load(db, board, thisMonth)),
      ),
      (_, value) => (typeof value === 'bigint' ? String(value) : value),
    );
    for (const word of known) expect(said.includes(word)).toBe(false);
    expect(said).not.toMatch(/INV-|PAY-|APP-|@/);
  });
});

describe('exports (SEC-05, FIN-12, MEM-17)', () => {
  const lastExport = async (actor: Actor) =>
    (
      await db
        .select()
        .from(auditEvent)
        .where(and(eq(auditEvent.action, 'export.created'), eq(auditEvent.actorId, actor.userId)))
        .orderBy(desc(auditEvent.id))
        .limit(1)
    )[0]!;

  it('of invoices hold exactly the list for each status, with the same balance', async () => {
    for (const status of ['', ...invoiceFilters]) {
      const { body } = await exportInvoices(db, finance, { status, reason });
      const rows = records(body);
      const listed = await everyRow('/staff/finance/invoices', finance, status);
      expect(new Set(rows.map((row) => row.Invoice)), status).toEqual(new Set(listed.keys()));
      const { total, owed } = await listInvoices(db, finance, { q: '', status, page: 1 });
      expect(rows.length, status).toBe(total);
      for (const sum of owed)
        expect(
          rows
            .filter((row) => row.Currency === sum.currency)
            .reduce((all, row) => all + Math.max(0, Math.round(Number(row.Balance) * 100)), 0),
          `${status} ${sum.currency}`,
        ).toBe(Number(sum.minor));
      expect(await lastExport(finance)).toMatchObject({
        targetId: 'finance_invoices',
        reason,
        metadata: { status: status || 'All', rows: total },
      });
    }
  });

  it('of members hold exactly the list for each status, and no contact details', async () => {
    for (const status of ['', ...memberFilters]) {
      const { body } = await exportMembers(db, director, { status, reason });
      const rows = records(body);
      const listed = await everyRow('/staff/membership/members', director, status);
      expect(rows.map((row) => row.Record).sort(), status).toEqual(
        [...listed.keys()].map(recordNumber).sort(),
      );
      expect(body).not.toContain('@');
      expect(await lastExport(director)).toMatchObject({
        targetId: 'members',
        reason,
        metadata: { status: status || 'All', rows: listed.size },
      });
    }
    const { body } = await exportMembers(db, director, { reason });
    expect(body.split('\r\n')[0]).toBe(
      '\uFEFFName,Chapter ID,Record,Chapter status,ICF Global status,Has an account',
    );
  });

  it('of payments follow the chosen status', async () => {
    for (const status of ['', ...reportFilters]) {
      const { body } = await exportReport(db, finance, {
        report: 'payments',
        ...thisMonth,
        status,
        reason,
      });
      const listed = await everyRow('/staff/finance/reports', finance, status);
      expect(new Set(records(body).map((row) => row['Payment reference'])), status).toEqual(
        new Set(listed.keys()),
      );
      expect((await lastExport(finance)).metadata).toMatchObject({
        ...thisMonth,
        ...(status && { status }),
      });
    }
    // The bank report has no such status. A narrower request must not give a whole file without a word.
    const bank = { report: 'reconciliation', ...thisMonth, reason };
    expect(await refusal(exportReport(db, finance, { ...bank, status: 'Corrected' }))).toBe(
      'invalid_input',
    );
  });

  it('are refused without the role, a reason or a recent check, and then nothing is recorded', async () => {
    const works: [Role, (actor: Actor, more?: object) => Promise<unknown>][] = [
      ['membership_director', (actor, more) => exportMembers(db, actor, { reason, ...more })],
      ['finance_director', (actor, more) => exportInvoices(db, actor, { reason, ...more })],
    ];
    for (const [holder, work] of works) {
      const own = holder === 'finance_director' ? finance : director;
      const recorded = () => db.$count(auditEvent, eq(auditEvent.action, 'export.created'));
      const before = await recorded();
      // The President and the Board are among these.
      for (const role of roles.filter((one) => one !== holder))
        expect(await refusal(work(actorWith([role]))), role).toBe('not_allowed');
      expect(await refusal(work({ ...own, mfaVerified: false }))).toBe('not_allowed');
      expect(await refusal(work(own, { reason: '' }))).toBe('invalid_input');
      expect(await refusal(work(own, { status: "Active' or 1=1" }))).toBe('invalid_input');
      const stale = { ...own, confirmedAt: new Date(Date.now() - 3_600_000) };
      expect(await refusal(work(stale))).toBe('confirmation_needed');
      expect(await recorded()).toBe(before);
    }
  });

  it('make text harmless that a spreadsheet would run', async () => {
    const [row] = await db
      .insert(member)
      .values({ fullName: `=HYPERLINK("x") ${code()}` })
      .returning();
    await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: 'pending', reason });
    const { body } = await exportMembers(db, director, { status: 'Pending', reason });
    const found = records(body).find((one) => one.Record === recordNumber(row!.id));
    expect(found!.Name).toMatch(/^'=/);
  });
});

describe('measures (OPS-10)', () => {
  it('come from records, or say that there are none', async () => {
    const empty = await readMeasures(db, board, { from: '2003-01-01', to: '2003-01-31' });
    expect([empty.identified, empty.resolution, empty.onboarding]).toEqual([null, null, null]);
    // 3 payments of the invented month above, all on an invoice, and no transfer without an owner.
    const march = { from: '2004-03-01', to: '2004-03-31' };
    const values = await readMeasures(db, finance, march);
    expect(values.identified).toEqual({ kind: 'share', part: 3, whole: 3 });
    // The Board reads the same page, without a share about so few.
    expect((await readMeasures(db, board, march)).identified).toEqual({ kind: 'few' });
    const active = (await everyRow('/staff/membership/members', director, 'Active')).size;
    expect(values.profiles).toEqual({
      kind: 'share',
      part: active - (await count(director, 'profiles')),
      whole: active,
    });
    expect(values.tier).toBeUndefined();
    expect(await db.$count(payment)).toBeGreaterThan(0);
  });
});
