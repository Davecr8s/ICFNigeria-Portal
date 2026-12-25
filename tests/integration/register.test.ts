import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addFee,
  confirmDues,
  createSchedule,
  decideCycle,
  decideSchedule,
  getOwnRenewal,
  getSchedule,
  getTransfer,
  importStatement,
  issueInvoice,
  listCycles,
  previewInvoice,
  proposeMatch,
  saveCycle,
  stopCycle,
  submitCycle,
  submitSchedule,
} from '@/modules/finance';
import { exportUnpaid, listRenewals } from '@/modules/identity';
import {
  approveImport,
  countWaitingRegisters,
  createImportRun,
  decideRegister,
  decideRow,
  explainDifference,
  getEarlierRecords,
  getImport,
  getOwnRegister,
  getRegisterDesk,
  matchColumns,
  requestRegister,
  startImport,
  withdrawRegister,
} from '@/modules/membership';
import { queueReminders } from '@/modules/notifications';
import type { Env } from '@/platform/config/env';
import { getDatabase, type Transaction } from '@/platform/database/client';
import {
  approvalDecision,
  auditEvent,
  bankEntry,
  chapterStatusChange,
  globalStatusCheck,
  importBatch,
  importCommit,
  interimPayment,
  interimRenewal,
  interimUnmatched,
  invoice,
  member,
  membershipTerm,
  notification,
  payment,
  receipt,
  registerRequest,
  renewalStatus,
} from '@/platform/database/schema';
import { createFileCheck } from '@/platform/files/check';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { newFile } from './applicants';
import { createPerson } from './people';

// Every person, reference and amount is invented. Who approves is a draft (D15, D32).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const reason = 'A good reason for this';
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const tag = () => randomUUID().slice(0, 8).toUpperCase();
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
/** What a refusal says: its code, or the words of the database. */
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );
/** Each register takes a year of its own, before those of renewals.test.ts and beside those of the sample records. */
let lastYear = 2040;
const newYear = () => {
  do lastYear -= 1;
  while ([2023, 2025].includes(lastYear));
  return lastYear;
};

let folder: string;
let storage: PrivateStorage;
let support: Actor;
let finance: Actor;
let director: Actor;
let president: Actor;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-register-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  support = await as('finance_support');
  finance = await as('finance_director');
  director = await as('membership_director');
  president = await as('president');
});
beforeEach(async () => {
  settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' };
  await closeAny();
  // One person may send only so many files in an hour.
  support = await as('finance_support');
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

// The sheets ---------------------------------------------------------------------------------------

async function person(userId?: string) {
  const id = tag();
  const [row] = await db
    .insert(member)
    .values({ chapterId: `J-${id}`, fullName: `Person ${id}`, userId })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: 'active', reason });
  return row!;
}
type Known = Pick<typeof member.$inferSelect, 'chapterId' | 'fullName'>;
type Renewal = { reference: string; who: Known; due?: number; received?: number };
type Payment = {
  number: string;
  for: string;
  amount: number;
  bank?: string;
  receipt?: string;
  seen?: 'Yes' | 'No';
  from?: 'Yes' | 'No';
};
type Unmatched = { number: string; amount: number; bank?: string; movedTo?: string };
const sheets = {
  renewals: (rows: Renewal[]) => [
    'Renewal reference,Member full name (beneficiary),"Chapter or application ID, if known",Approved tier,Purpose,Amount due (NGN),Confirmed by (Membership),Date confirmed,Amount received (NGN)',
    ...rows.map(({ reference, who, due = 100, received }) =>
      [
        reference,
        who.fullName,
        who.chapterId ?? '',
        'Invented tier',
        'Annual dues',
        due,
        'Checker',
        '01/12/2026',
        received ?? '',
      ].join(),
    ),
  ],
  payments: (rows: Payment[]) => [
    'Payment number,Date received,Renewal reference,Payer name or company,Amount (NGN),Bank reference,Seen on bank statement?,Checked by (Finance),Came from Unmatched?,"Finance Director approval (name, date)","President approval (name, date)",Receipt number,Counted?',
    ...rows.map((row) => {
      const counted = row.seen !== 'No';
      const moved = row.from === 'Yes';
      return [
        row.number,
        '03/12/2026',
        row.for,
        'Example Ltd',
        row.amount,
        row.bank ?? `B-${row.number}`,
        row.seen ?? 'Yes',
        counted ? 'Finance One' : '',
        row.from ?? 'No',
        moved ? 'Director One' : '',
        moved ? 'President One' : '',
        row.receipt ?? '',
        counted ? 'Yes' : 'No',
      ].join();
    }),
  ],
  unmatched: (rows: Unmatched[]) => [
    'Item number,Date received,Amount (NGN),Bank reference,Status,Moved to payment number',
    ...rows.map((row) =>
      [
        row.number,
        '05/12/2026',
        row.amount,
        row.bank ?? `B-${row.number}`,
        row.movedTo ? 'Matched' : 'Open',
        row.movedTo ?? '',
      ].join(),
    ),
  ],
};
const sum = (rows: { due?: number; amount?: number }[]) =>
  rows.reduce((total, row) => total + (row.due ?? row.amount ?? 100), 0);

const open = async (reference: string, list: 'duplicate' | '' = '') =>
  (await getImport(db, support, { reference, list, page: 1 }, storage))!;
const form = async (reference: string, more: object = {}) => ({
  reference,
  version: (await open(reference)).version,
  reason,
  ...more,
});
/** Adds a sheet, matches its columns as the page suggests them, and runs the check. */
async function load(
  sheet: keyof typeof sheets,
  lines: string[],
  total: number,
  {
    by = support,
    fileDate = '2026-12-20',
    title = `Invented ${tag()}`,
  }: { by?: Actor; fileDate?: string; title?: string } = {},
) {
  const width = lines[0]!.replace(/"[^"]*"/g, '').split(',').length;
  // As the workbook saves it: a title above the headings, and a number printed in advance below the rows.
  const text = [title, ...lines, `PRINTED-1${','.repeat(width - 1)}`].join('\n');
  const upload = await receiveUpload(
    db,
    by,
    {
      kind: 'history_source',
      name: 'sheet.csv',
      bytes: new TextEncoder().encode(text),
    },
    storage,
  );
  if (!upload.ok) throw new Error(upload.problem);
  await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(upload);
  const reference = await startImport(db, by, {
    file: upload.fileId,
    source: `interim_${sheet}`,
    versionLabel: 'Invented',
    fileDate,
  });
  await check(reference, lines.length - 1, total, by);
  return reference;
}
async function check(reference: string, rows: number, total: number, by = support) {
  const { matching, unreadable } = await open(reference);
  expect(unreadable).toBeNull();
  await matchColumns(
    db,
    by,
    await form(reference, {
      ...Object.fromEntries(matching!.fields.map((one) => [`column_${one.name}`, one.chosen])),
      dateFormat: 'dmy',
      stated_rows_NGN: String(rows),
      stated_amount_NGN: total.toFixed(2),
    }),
    storage,
  );
  const [batch] = await db.select().from(importBatch).where(eq(importBatch.reference, reference));
  expect(await createImportRun(db, storage)({ importId: batch!.id })).toBe('checked');
}
async function register(
  content: { renewals: Renewal[]; payments?: Payment[]; unmatched?: Unmatched[] },
  options: Parameters<typeof load>[3] = {},
) {
  const { payments = [], unmatched = [] } = content;
  // As the workbook adds it up: what was seen on a bank statement.
  const renewals = content.renewals.map((one) => ({
    received: sum(payments.filter((row) => row.for === one.reference && row.seen !== 'No')),
    ...one,
  }));
  return {
    renewals: await load('renewals', sheets.renewals(renewals), sum(renewals), options),
    payments: await load('payments', sheets.payments(payments), sum(payments), options),
    unmatched: await load('unmatched', sheets.unmatched(unmatched), sum(unmatched), options),
  };
}
/** The smallest one that can go in: one person who paid in full. */
async function simple(who?: Known) {
  const id = tag();
  const known = who ?? (await person());
  const files = await register({
    renewals: [{ reference: `R-${id}`, who: known }],
    payments: [{ number: `P-${id}`, for: `R-${id}`, amount: 100, receipt: `X-${id}` }],
  });
  return { id, files, year: newYear(), who: known };
}
const explain = async (reference: string) => explainDifference(db, support, await form(reference));

const waiting = async () => (await getRegisterDesk(db, support)).waiting;
async function ask(year: number, by = support) {
  await requestRegister(db, by, { year: String(year), reason });
  return (await waiting())!.id;
}
const answer = (request: string, by: Actor, decision = 'approved') =>
  decideRegister(db, by, { request, decision, reason });
async function addIt(year: number) {
  const request = await ask(year);
  expect(await answer(request, finance)).toBe('waiting');
  expect(await answer(request, director)).toBe('added');
  return request;
}
const closeAny = async () => {
  const one = await waiting();
  if (one)
    await db.execute(sql`update approval_request set withdrawn_at = now()
      where id = (select approval_request_id from register_request where id = ${one.id})`);
};
/** What the live ledger and the memberships hold. The register may touch none of it. */
const live = () =>
  Promise.all([payment, receipt, invoice, membershipTerm].map((table) => db.$count(table)));
const held = () =>
  Promise.all(
    [interimRenewal, interimPayment, interimUnmatched, importCommit].map((table) =>
      db.$count(table),
    ),
  );

// --------------------------------------------------------------------------------------------------

describe('adding the January register (MIG-06)', () => {
  it('goes in whole after two directors, and every figure can be worked out by hand', async () => {
    const id = tag();
    const owner = await as('member');
    const [ada, bayo, chidi] = [await person(owner.userId), await person(), await person()];
    const stranger = { chapterId: null, fullName: `Nobody ${id}` };
    // Due 1,000 + 1,000 + 1,000 + 500 = 3,500. Counted 1,000 + 600 = 1,600. Not seen on a statement 400. No owner 150.
    const files = await register({
      renewals: [
        { reference: `R1-${id}`, who: ada, due: 1000, received: 1000 },
        { reference: `R2-${id}`, who: bayo, due: 1000, received: 600 },
        { reference: `R3-${id}`, who: chidi, due: 1000, received: 0 },
        { reference: `R4-${id}`, who: stranger, due: 500, received: 0 },
      ],
      payments: [
        { number: `P1-${id}`, for: `R1-${id}`, amount: 1000, receipt: `X1-${id}` },
        { number: `P2-${id}`, for: `R2-${id}`, amount: 600, receipt: `X2-${id}`, from: 'Yes' },
        { number: `P3-${id}`, for: `R2-${id}`, amount: 400, seen: 'No' },
      ],
      unmatched: [
        { number: `U1-${id}`, amount: 600, movedTo: `P2-${id}` },
        { number: `U2-${id}`, amount: 150 },
      ],
    });
    const year = newYear();
    const before = { live: await live(), held: await held() };

    // Somebody nobody knows, and a payment nobody saw, stay out. A person must say why first.
    expect((await getRegisterDesk(db, support)).problem).toEqual({
      code: 'difference_unexplained',
      reference: files.renewals,
    });
    expect(await refusal(ask(year))).toBe('difference_unexplained');
    await explain(files.renewals);
    await explain(files.payments);
    // Money without an owner is not a difference: it goes on its own list.
    expect((await open(files.unmatched)).money).toMatchObject({ agrees: true, waitingRows: 0 });
    expect((await getRegisterDesk(db, support)).problem).toBeNull();

    const request = await ask(year);
    expect(await refusal(ask(year))).toBe('already_asked');
    const desk = await getRegisterDesk(db, director);
    expect(desk.totals).toMatchObject({
      renewals: 4,
      full: 1,
      part: 1,
      none: 2,
      over: 0,
      due: 350_000n,
      counted: 160_000n,
      outstanding: 190_000n,
      notCounted: 40_000n,
      open: 15_000n,
      openRows: 1,
      receipts: 2,
    });
    expect(desk.waiting).toMatchObject({ year, problem: null, refusal: null, decisions: [] });
    expect(await answer(request, director)).toBe('waiting');
    // One approval changes nothing.
    expect(await held()).toEqual(before.held);
    expect(await answer(request, finance)).toBe('added');

    const renewals = await db
      .select()
      .from(interimRenewal)
      .where(eq(interimRenewal.requestId, request))
      .orderBy(interimRenewal.renewalReference);
    expect(renewals.map((one) => [one.memberId, one.amountMinor, one.renewalYear])).toEqual([
      [ada.id, 100_000n, year],
      [bayo.id, 100_000n, year],
      [chidi.id, 100_000n, year],
    ]);
    const payments = await db
      .select()
      .from(interimPayment)
      .where(eq(interimPayment.requestId, request))
      .orderBy(interimPayment.sourceReference);
    expect(
      payments.map((one) => [one.sourceReference, one.amountMinor, one.receiptNumber, one.paidOn]),
    ).toEqual([
      [`P1-${id}`, 100_000n, `X1-${id}`, '2026-12-03'],
      [`P2-${id}`, 60_000n, `X2-${id}`, '2026-12-03'],
    ]);
    expect(
      await db.select().from(interimUnmatched).where(eq(interimUnmatched.requestId, request)),
    ).toMatchObject([{ sourceReference: `U2-${id}`, amountMinor: 15_000n }]);
    // No payment, receipt, invoice or membership period came of it, and no message to a member.
    expect(await live()).toEqual(before.live);
    expect(await db.$count(notification, eq(notification.recipientUserId, owner.userId))).toBe(0);

    // Every row of the three files has an outcome, and the totals join up.
    for (const [file, outcomes, added] of [
      [files.renewals, { renewal_recorded: 3, left_out: 1 }, 300_000n],
      [files.payments, { payment_recorded: 2, left_out: 1 }, 160_000n],
      [files.unmatched, { unmatched_listed: 1, no_change: 1 }, 15_000n],
    ] as const) {
      const view = await open(file);
      expect(view.status).toBe('committed');
      expect(
        Object.fromEntries(
          view.totals!.outcomes!.filter((one) => one.count).map((one) => [one.name, one.count]),
        ),
      ).toEqual(outcomes);
      const add = (list: readonly { amountMinor: bigint }[]) =>
        list.reduce((all, one) => all + one.amountMinor, 0n);
      expect(add(view.money!.added!)).toBe(added);
      expect(add(view.money!.before) + added).toBe(add(view.money!.after!));
    }

    // Finance and the Membership Director have the list of who still owes. Single amounts stay with Finance.
    const seen = (await getRegisterDesk(db, support)).added.find((one) => one.id === request)!;
    expect(seen).toMatchObject({ renewals: 3, dueMinor: 300_000n, paidMinor: 160_000n });
    expect(seen.toDecide.map((one) => [one.name, one.state, one.dueMinor, one.paidMinor])).toEqual([
      [bayo.fullName, 'part_paid', 100_000n, 60_000n],
      [chidi.fullName, 'unpaid', 100_000n, 0n],
    ]);
    expect(seen.unmatched).toMatchObject([{ reference: `U2-${id}`, settledBy: null }]);
    const shown = (await getRegisterDesk(db, director)).added.find((one) => one.id === request)!;
    expect(shown.toDecide.map((one) => [one.name, one.dueMinor])).toEqual([
      [bayo.fullName, null],
      [chidi.fullName, null],
    ]);
    expect(shown.unmatched).toBeNull();

    // The member sees their own, with the old receipt number, and nobody else's.
    expect(await getOwnRegister(db, owner)).toMatchObject([
      {
        reference: `R1-${id}`,
        year,
        dueMinor: 100_000n,
        paidMinor: 100_000n,
        payments: [{ receiptNumber: `X1-${id}` }],
      },
    ]);
    expect(await getOwnRegister(db, await as('member'))).toEqual([]);
    expect((await getEarlierRecords(db, finance, bayo.id)).register).toMatchObject([
      { reference: `R2-${id}`, paidMinor: 60_000n },
    ]);
    const events = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, 'import'), eq(auditEvent.targetId, request)))
      .orderBy(auditEvent.id);
    expect(events.map((one) => one.action)).toEqual([
      'register.requested',
      'register.approved',
      'register.approved',
      'register.added',
    ]);
    expect(JSON.stringify(events, (_, one) => String(one))).not.toContain(ada.fullName);
  });

  it('is refused a second time, by year and by every reference', async () => {
    const { id, year, who } = await simple();
    await addIt(year);
    const before = await held();
    // The same three files are refused at once.
    const lines = sheets.renewals([{ reference: `R-${id}`, who }]);
    const title = `Kept ${id}`;
    await load('renewals', lines, 100, { title });
    expect(await refusal(load('renewals', lines, 100, { title }))).toBe('same_file');
    // Another copy of the same rows: the money is recognised, so it cannot be asked for again.
    const again = await register(
      {
        renewals: [{ reference: `R-${id}`, who, received: 100 }],
        payments: [
          { number: `P-${id}`, for: `R-${id}`, amount: 100, receipt: `X-${id}`, bank: '' },
        ],
      },
      { fileDate: '2026-12-21' },
    );
    expect(await refusal(ask(year))).toBe('already_added');
    await explain(again.payments).catch(() => {});
    // The number of the payment is known even without a bank reference. A different year does not help.
    expect(await refusal(addIt(newYear()))).not.toBe('accepted');
    await closeAny();
    expect(await held()).toEqual(before);
  });

  it('takes a person whom Membership named, and refuses the same person twice', async () => {
    const id = tag();
    const who = await person();
    const files = await register({
      renewals: [
        { reference: `R1-${id}`, who },
        { reference: `R2-${id}`, who: { chapterId: null, fullName: who.fullName } },
      ],
    });
    const { rows } = await open(files.renewals, 'duplicate');
    await decideRow(
      db,
      director,
      await form(files.renewals, { row: rows[0]!.id, choice: `same_person:${who.id}` }),
    );
    expect(await refusal(ask(newYear()))).toBe('same_member_twice');
    await decideRow(
      db,
      support,
      await form(files.renewals, { row: rows[0]!.id, choice: 'leave_out' }),
    );
    await explain(files.renewals);
    const request = await addIt(newYear());
    expect(await db.$count(interimRenewal, eq(interimRenewal.requestId, request))).toBe(1);
  });
});

describe('what stops it', () => {
  it('needs all three sheets, of one day, checked in order, that agree with each other', async () => {
    const id = tag();
    const who = await person();
    const year = newYear();
    await db
      .update(importBatch)
      .set({ status: 'cancelled' })
      .where(eq(importBatch.status, 'review'));
    expect(await refusal(ask(year))).toBe('sheets_missing');
    expect((await getRegisterDesk(db, support)).totals).toBeNull();
    const renewals = await load(
      'renewals',
      sheets.renewals([{ reference: `R-${id}`, who, received: 90 }]),
      100,
    );
    expect(await refusal(ask(year))).toBe('sheets_missing');
    const pay = sheets.payments([{ number: `P-${id}`, for: `R-${id}`, amount: 100 }]);
    await load('payments', pay, 100);
    await load('unmatched', sheets.unmatched([]), 0, { fileDate: '2026-12-19' });
    expect(await refusal(ask(year))).toBe('sheets_stale');
    await load('unmatched', sheets.unmatched([]), 0);
    // The register says 90 and its payments add up to 100.
    expect(await refusal(ask(year))).toBe('sheets_differ');
    await check(renewals, 1, 100);
    expect(await refusal(ask(year))).toBe('sheets_stale');
  });

  it('never adds counted money without its renewal, nor bills anyone twice', async () => {
    const id = tag();
    const unknown = { chapterId: null, fullName: `Nobody ${id}` };
    const files = await register({
      renewals: [{ reference: `R-${id}`, who: unknown }],
      payments: [{ number: `P-${id}`, for: `R-${id}`, amount: 100 }],
    });
    await explain(files.renewals);
    expect(await refusal(ask(newYear()))).toBe('renewal_left_out');
    await expect(requestRegister(db, support, { year: '2100', reason })).rejects.toMatchObject({
      reference: `P-${id}`,
    });
  });

  it('ends the request when anything changed after it, and adds nothing', async () => {
    const { year, files } = await simple();
    const before = await held();
    const first = await ask(year);
    await answer(first, finance);
    // A row is left out between the two approvals.
    const [row] = (await getImport(
      db,
      support,
      { reference: files.payments, list: 'ready', page: 1 },
      storage,
    ))!.rows;
    await decideRow(db, support, await form(files.payments, { row: row!.id, choice: 'leave_out' }));
    await explain(files.payments);
    expect((await waiting())!.problem).toMatchObject({ code: 'out_of_date' });
    expect(await refusal(answer(first, director))).toBe('out_of_date');
    expect(await waiting()).toBeNull();
    expect(await held()).toEqual(before);
    expect((await getRegisterDesk(db, support)).ended).toBeTruthy();
    expect(
      await db.$count(
        notification,
        and(eq(notification.kind, 'register.decided'), eq(notification.targetId, first)),
      ),
    ).toBe(2);

    // Sent back by one director is the end too.
    const second = await ask(year);
    expect(await answer(second, finance, 'returned')).toBe('returned');
    expect(await refusal(answer(second, director))).toBe('not_open');
    expect(await held()).toEqual(before);
  });

  it('is undone as a whole when the last step fails', async () => {
    const one = await simple();
    await addIt(one.year);
    // The receipt number was already used, which only the last step can see.
    const id = tag();
    const who = await person();
    const files = await register({
      renewals: [{ reference: `R-${id}`, who }],
      payments: [{ number: `P-${id}`, for: `R-${id}`, amount: 100, receipt: `x-${one.id}` }],
      unmatched: [{ number: `U-${id}`, amount: 5 }],
    });
    const before = await held();
    const request = await ask(newYear());
    await answer(request, finance);
    expect(await refusal(answer(request, director))).toContain('interim_payment_receipt');
    expect(await held()).toEqual(before);
    for (const file of Object.values(files)) expect((await open(file)).status).toBe('review');
    expect((await waiting())!.decisions).toHaveLength(1);
    await closeAny();
  });
});

describe('who may do it', () => {
  it('lets every other role neither look, ask nor approve', async () => {
    const { year } = await simple();
    for (const role of roles) {
      const actor = await as(role);
      const asks = role === 'finance_director' || role === 'finance_support';
      const approves = role === 'finance_director' || role === 'membership_director';
      if (!asks && !approves)
        expect(await refusal(getRegisterDesk(db, actor)), role).toBe('not_allowed');
      if (!asks) expect(await refusal(ask(year, actor)), role).toBe('not_allowed');
      if (!approves) expect(await refusal(answer(randomUUID(), actor)), role).toBe('not_allowed');
      if (role !== 'member' && role !== 'applicant')
        expect(await refusal(getOwnRegister(db, actor)), role).toBe('not_allowed');
    }
    const request = await ask(year);
    const other = await as('finance_support');
    expect(await refusal(withdrawRegister(db, other, { request }))).toBe('not_allowed');
    await withdrawRegister(db, support, { request });
    expect(await waiting()).toBeNull();
  });

  it('refuses whoever asked, prepared a sheet, is in it, or has decided already', async () => {
    const both = await as('finance_director', 'membership_director');
    const self = await as('membership_director');
    const mine = await person(self.userId);
    const id = tag();
    const files = await register({ renewals: [{ reference: `R-${id}`, who: mine }] });
    expect(await countWaitingRegisters(db, finance)).toBe(0);
    const request = await ask(newYear(), finance);
    expect(await countWaitingRegisters(db, finance)).toBe(1);
    expect(await refusal(answer(request, finance))).toBe('own_request');
    expect(await refusal(answer(request, self))).toBe('own_record');
    expect((await getRegisterDesk(db, self)).waiting!.refusal).toBe('own_record');
    expect(await answer(request, both)).toBe('waiting');
    // One person with both roles is still one person.
    expect(await refusal(answer(request, both))).toBe('already_decided');
    // Their approval counted as Finance, so a second Finance Director adds nothing.
    expect(await refusal(answer(request, await as('finance_director')))).toBe('already_decided');
    await withdrawRegister(db, finance, { request });

    // Whoever checks a sheet again has prepared it as well.
    const other = await as('finance_director');
    await check(files.renewals, 1, 100, other);
    await check(files.payments, 0, 0);
    await check(files.unmatched, 0, 0);
    const next = await ask(newYear());
    expect(await refusal(answer(next, other))).toBe('own_file');
    await closeAny();
  });

  it('needs a fresh confirmation, an open setting, and is locked in production', async () => {
    const { year } = await simple();
    const request = await ask(year);
    const old = { ...finance, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    expect(await refusal(answer(request, old))).toBe('confirmation_needed');
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'closed' };
    expect(await refusal(answer(request, finance))).toBe('closed');
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open', APP_ENV: 'production' };
    expect(await refusal(answer(request, finance))).toBe('needs_migration');
    expect(await refusal(ask(year))).toBe('needs_migration');
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' };
    await closeAny();
  });

  it('adds it once when the last approval is given twice at the same moment', async () => {
    const { year } = await simple();
    const request = await ask(year);
    await answer(request, finance);
    const others = [director, await as('membership_director')];
    const tried = await Promise.all(others.map((actor) => refusal(answer(request, actor))));
    expect(tried.sort()).toEqual(['accepted', 'not_open']);
    expect(await db.$count(interimRenewal, eq(interimRenewal.requestId, request))).toBe(1);
  });

  it('gives no way around it through one file', async () => {
    const { files } = await simple();
    for (const reference of Object.values(files))
      expect(await refusal(approveImport(db, finance, await form(reference)))).toBe('later_step');
  });
});

describe('nothing is billed or counted twice', () => {
  const memberWithAccount = async () => {
    const actor = await as('member');
    const row = await person(actor.userId);
    await db.insert(globalStatusCheck).values({
      memberId: row.id,
      status: 'expired',
      source: 'Invented report',
      recordedBy: director.userId,
      recordedAt: new Date(),
    });
    return { actor, row };
  };
  /** An open renewal year with invented fees. */
  async function openYear(year: number) {
    const schedule = await createSchedule(db, finance, {
      name: `Invented ${tag()}`,
      effectiveFrom: day(0),
      dueDays: '14',
      renewalYear: String(year),
      termStartsOn: day(-20),
      termEndsOn: day(300),
    });
    await addFee(db, finance, {
      schedule,
      code: 'ONE',
      purpose: 'renewal',
      description: 'Invented dues',
      amount: '100',
      tierCode: 'ONE',
      tierName: 'Tier one',
      globalStatuses: ['valid', 'expired', 'not_claimed'],
    });
    await submitSchedule(db, finance, { schedule, reason });
    const { requestId } = (await getSchedule(db, president, schedule))!;
    await decideSchedule(db, president, {
      schedule,
      request: requestId,
      decision: 'approved',
      reason,
    });
    const cycle = await saveCycle(db, director, {
      schedule,
      opensOn: day(-10),
      graceEndsOn: day(20),
      remindOn: day(-1),
    });
    await submitCycle(db, director, { cycle, reason });
    const { approvalRequestId } = (await listCycles(db, president)).find(
      (one) => one.id === cycle,
    )!;
    await decideCycle(db, president, {
      cycle,
      request: approvalRequestId,
      decision: 'approved',
      reason,
    });
    return { schedule, cycle };
  }

  it('sends no invoice, reminder or unpaid line to somebody in the register', async () => {
    settings.current = {
      ...settings.current,
      INVOICES_MODE: 'open',
      RENEWALS_MODE: 'open',
    };
    // Other tests may have left a year open.
    for (const one of (await listCycles(db, president)).filter((c) => c.state === 'approved'))
      await stopCycle(db, president, { cycle: one.id, reason });
    const year = newYear();
    const [known, other] = [await memberWithAccount(), await memberWithAccount()];
    const id = tag();
    // Part paid, so the old way of thinking would ask for the rest.
    await register({
      renewals: [{ reference: `R-${id}`, who: known.row }],
      payments: [{ number: `P-${id}`, for: `R-${id}`, amount: 40 }],
    });
    const { schedule, cycle } = await openYear(year);
    const offer = await getOwnRenewal(db, known.actor);
    const dues = { member: known.row.id, kind: 'dues', schedule };
    const drawn = await previewInvoice(db, finance, dues);
    expect(offer.step).toBe('confirm');
    expect(drawn.holds).toEqual([]);

    await addIt(year);
    // Both were ready before the register went in. Neither works now.
    expect(
      await refusal(confirmDues(db, known.actor, { token: (offer as { token: string }).token })),
    ).toBe('not_open');
    expect((await previewInvoice(db, finance, dues)).holds).toContain('in_register');
    expect(await refusal(issueInvoice(db, finance, { ...dues, token: drawn.token }))).toBe('held');
    expect((await getOwnRenewal(db, known.actor)).step).toBe('interim');
    expect((await getOwnRenewal(db, other.actor)).step).toBe('confirm');
    const states = await db
      .select()
      .from(renewalStatus)
      .where(
        and(
          eq(renewalStatus.cycleId, cycle),
          inArray(renewalStatus.memberId, [known.row.id, other.row.id]),
        ),
      );
    expect(Object.fromEntries(states.map((one) => [one.memberId, one.state]))).toEqual({
      [known.row.id]: 'interim',
      [other.row.id]: 'not_started',
    });

    await queueReminders(db);
    const reminded = async (userId: string) =>
      db.$count(
        notification,
        and(eq(notification.kind, 'renewal.reminder'), eq(notification.recipientUserId, userId)),
      );
    // Reminders start at eight in the morning in Lagos.
    if (new Date().getUTCHours() >= 7) expect(await reminded(other.actor.userId)).toBe(1);
    expect(await reminded(known.actor.userId)).toBe(0);
    const { body } = await exportUnpaid(db, director, { cycle, who: 'members', reason });
    expect(body).toContain(other.row.fullName);
    expect(body).not.toContain(known.row.fullName);
    expect(
      (
        await listRenewals(db, director, {
          q: known.row.fullName,
          status: 'In the January register',
          page: 1,
        })
      ).total,
    ).toBe(1);
    expect(await db.$count(invoice, eq(invoice.memberId, known.row.id))).toBe(0);

    // The database refuses the invoice by itself.
    const [bill] = await db
      .insert(invoice)
      .values({
        reference: `INV-${id}`,
        memberId: known.row.id,
        feeScheduleId: schedule,
        currency: 'NGN',
        totalMinor: 10_000n,
        dueOn: day(10),
        createdBy: finance.userId,
        beneficiaryName: known.row.fullName,
        payerName: known.row.fullName,
        renewalYear: year,
        periodLabel: 'Invented',
        termStartsOn: day(-20),
        termEndsOn: day(300),
        tierCode: 'ONE',
        tierName: 'Tier one',
        globalStatus: 'expired',
      })
      .returning();
    const issue = db
      .update(invoice)
      .set({ status: 'issued', issuedAt: new Date(), issuedBy: finance.userId })
      .where(eq(invoice.id, bill!.id));
    expect(await refusal(issue)).toMatch(/January register|invoice/);

    await stopCycle(db, president, { cycle, reason });
  });

  it('refuses a register with somebody who already has an invoice for that year', async () => {
    settings.current = { ...settings.current, INVOICES_MODE: 'open', RENEWALS_MODE: 'open' };
    const year = newYear();
    const { actor, row } = await memberWithAccount();
    const { cycle } = await openYear(year);
    const offer = await getOwnRenewal(db, actor);
    const reference = await confirmDues(db, actor, { token: (offer as { token: string }).token });
    await register({ renewals: [{ reference: `R-${tag()}`, who: row }] });
    await expect(
      requestRegister(db, support, { year: String(year), reason }),
    ).rejects.toMatchObject({ code: 'already_billed', reference });
    await stopCycle(db, president, { cycle, reason });
  });

  it('does not count a bank line that the register counted', async () => {
    settings.current = { ...settings.current, TRANSFERS_MODE: 'open' };
    const one = await simple();
    await addIt(one.year);
    const bytes = new TextEncoder().encode(
      `Date,Description,Reference,Money in,Money out\n${day(-1)},Dues,b-p-${one.id.toLowerCase()},100.00,`,
    );
    const file = await newFile(
      support.userId,
      'clean',
      'bank_statement',
      createHash('sha256').update(bytes).digest('hex'),
    );
    await importStatement(
      db,
      support,
      {
        file,
        account: 'Invented register account',
        startsOn: day(-2),
        endsOn: day(-1),
        opening: '0',
        closing: '100.00',
      },
      { put: async () => {}, get: async () => bytes, delete: async () => {} },
    );
    const [line] = await db
      .select()
      .from(bankEntry)
      .where(eq(bankEntry.bankReference, `b-p-${one.id.toLowerCase()}`));
    expect((await getTransfer(db, finance, line!.id))!.state).toBe('register');
    expect(
      await refusal(
        proposeMatch(db, support, {
          transfer: line!.id,
          version: 0,
          payerKind: 'person',
          payerName: 'Somebody',
          shares: [{ invoice: 'INV-1', amount: '100.00' }],
          evidence: [randomUUID()],
          explanation: reason,
          reason,
        }),
      ),
    ).toBe('in_register');
    const direct = db.insert(payment).values({
      reference: `T-${one.id}`,
      channel: 'bank_transfer',
      provider: 'bank',
      externalReference: line!.externalKey,
      bankEntryId: line!.id,
      amountMinor: line!.amountMinor,
      currency: 'NGN',
      paidAt: new Date(),
      verifiedAt: new Date(),
    });
    expect(await refusal(direct)).toContain('already counted');
  });
});

describe('the database itself', () => {
  it('refuses every shortcut', async () => {
    const { year, files, id } = await simple();
    const request = await ask(year);
    const [asked] = await db.select().from(registerRequest).where(eq(registerRequest.id, request));
    const [batch] = await db
      .select()
      .from(importBatch)
      .where(eq(importBatch.reference, files.renewals));
    const [row] = (await getImport(
      db,
      support,
      { reference: files.renewals, list: 'ready', page: 1 },
      storage,
    ))!.rows;
    const undo = new Error('undo');
    // Approvals written straight into the database, and all of it undone at the end.
    await db
      .transaction(async (outer) => {
        /** One step on its own, so that the next one can still be tried. */
        const attempt = (work: (tx: Transaction) => Promise<unknown>) =>
          refusal(
            outer.transaction(async (tx) => {
              await work(tx);
              await tx.execute(sql`set constraints all immediate`);
            }),
          );
        const commit = (by: Actor) =>
          attempt((tx) =>
            tx.insert(importCommit).values({
              importId: batch!.id,
              checkId: asked!.renewalsCheckId,
              reason,
              approvedBy: by.userId,
            }),
          );
        const decide = (by: Actor, role: Role) =>
          attempt((tx) =>
            tx.insert(approvalDecision).values({
              requestId: asked!.approvalRequestId,
              decidedBy: by.userId,
              actingRole: role,
              decision: 'approved',
              reason,
            }),
          );
        expect(await commit(finance)).toContain('approval is not complete');
        expect(await decide(president, 'president')).toContain('only the Finance Director');
        expect(await decide(support, 'finance_support')).toMatch(/own request/);
        expect(await decide(finance, 'finance_director')).toBe('accepted');
        expect(await commit(finance)).toContain('approval is not complete');
        expect(await decide(director, 'membership_director')).toBe('accepted');
        // Approved, but by somebody who did not decide, or one sheet alone.
        expect(await commit(president)).toContain('only a director who approved');
        expect(await commit(finance)).toContain('added together');
        expect(
          await attempt((tx) =>
            tx.insert(interimRenewal).values({
              rowId: row!.id,
              requestId: request,
              amountMinor: 1n,
              currency: 'NGN',
              memberId: row!.matched!.id,
              renewalYear: year,
              renewalReference: `Z-${id}`,
              confirmedOn: '2026-12-01',
            }),
          ),
        ).toContain('approved sheet');
        throw undo;
      })
      .catch((error: unknown) => {
        if (error !== undo) throw error;
      });
    for (const table of [registerRequest, interimRenewal, interimPayment, interimUnmatched]) {
      expect(await refusal(db.update(table).set({ createdAt: new Date() }))).not.toBe('accepted');
      expect(await refusal(db.delete(table))).not.toBe('accepted');
    }
    await closeAny();
  });
});
