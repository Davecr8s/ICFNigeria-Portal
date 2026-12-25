import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addEvidence,
  assignTransfer,
  checkPayment,
  countTransfersToAllocate,
  decideMatch,
  decidePlan,
  discardStatementFile,
  findOpenInvoices,
  getInvoice,
  getOwnHistory,
  getTransfer,
  importStatement,
  listEvidence,
  listOwnInvoices,
  listPlans,
  listPreparers,
  listStatementFiles,
  listStatements,
  listTransfers,
  listWaitingMatches,
  markPayout,
  MockPaymentGateway,
  openInvoicesFor,
  proposeMatch,
  requestPlan,
  startPayment,
  unmarkPayout,
  voidInvoice,
  withdrawMatch,
} from '@/modules/finance';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  allocation,
  approvalDecision,
  auditEvent,
  bankEntry,
  bankStatement,
  notification,
  payment,
  paymentAttempt,
  paymentBalance,
  paymentMatch,
  payer,
  receipt,
  roleAssignment,
  storedFile,
  transferEvidence,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { stopSender } from '@/platform/jobs/client';
import { decide, type Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { newFile } from './applicants';
import { approvedWorkshop, memberPerson, workshopInvoice } from './payments';
import { createPerson } from './people';

// Every price, person, company, bank line and document is invented. Who proposes and who approves is a draft (D08, D27).
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const owner = new Client({ connectionString: process.env.DATABASE_MIGRATION_URL });
const fee = 150_050n;
const reason = 'A good reason';
const company = 'Example Holdings Ltd';
const day = (offset: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
/** A name without digits, because the portal refuses anything like an account number. */
const letters = () => randomUUID().replace(/[\d-]/g, (one) => 'ghijklmnop'[Number(one)] ?? '');
const code = () => randomUUID().slice(0, 13).toUpperCase();
const typed = (minor: bigint) => `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`;
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );
const detailOf = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { detail?: string }) => error.detail,
  );

let root: string;
let gateway: MockPaymentGateway;
let support: Actor;
let finance: Actor;
let president: Actor;
let rule: string;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'icf-transfers-'));
  gateway = new MockPaymentGateway(root);
  await owner.connect();
  support = await as('finance_support');
  finance = await as('finance_director');
  president = await as('president');
  rule = await approvedWorkshop(finance, president);
});
beforeEach(() => {
  settings.current = {
    INVOICES_MODE: 'open',
    PAYMENTS_MODE: 'mock',
    CORRECTIONS_MODE: 'open',
    TRANSFERS_MODE: 'open',
  };
});
afterAll(async () => {
  await stopSender();
  await owner.end();
  await db.$client.end();
  await rm(root, { recursive: true, force: true });
});

// Statements ------------------------------------------------------------------------------------

type Line = { on?: string; words?: string; reference?: string; in?: bigint; out?: bigint };
const kept = new Map<string, Uint8Array>();
const storage = {
  put: async () => {},
  get: async (key: string) => kept.get(key) ?? null,
  delete: async () => {},
};
const csvOf = (lines: Line[]) =>
  [
    'Date,Description,Reference,Money in,Money out',
    ...lines.map((line) =>
      [
        line.on ?? day(-1),
        line.words ?? 'Invented transfer',
        line.reference ?? '',
        line.in ? typed(line.in) : '',
        line.out ? typed(line.out) : '',
      ].join(','),
    ),
  ].join('\n');
async function fileWith(text: string, by = support, state: 'clean' | 'pending' = 'clean') {
  const bytes = new TextEncoder().encode(text);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const id = randomUUID();
  const storageKey = `files/test/${id}`;
  kept.set(storageKey, bytes);
  await db.insert(storedFile).values({
    id,
    kind: 'bank_statement',
    storageKey,
    originalName: 'statement.csv',
    contentType: 'text/csv',
    byteSize: bytes.length,
    sha256,
    uploadedBy: by.userId,
    scanStatus: state,
    ...(state === 'clean' && {
      checkedAt: new Date(),
      releasedType: 'text/csv',
      releasedSize: bytes.length,
      releasedSha256: sha256,
    }),
  });
  return id;
}
const sumOf = (lines: Line[]) =>
  lines.reduce((sum, line) => sum + (line.in ?? 0n) - (line.out ?? 0n), 0n);
async function add(lines: Line[], more: Record<string, unknown> = {}, by = support) {
  return importStatement(
    db,
    by,
    {
      file: await fileWith(csvOf(lines), by),
      account: `Invented ${letters()}`,
      startsOn: day(-3),
      endsOn: day(-1),
      opening: '0',
      closing: typed(sumOf(lines)),
      ...more,
    },
    storage,
  );
}
const lineBy = async (reference: string) =>
  (await db.select().from(bankEntry).where(eq(bankEntry.bankReference, reference)))[0]!;
/** One incoming bank line on its own statement. Returns its ID. */
async function transfer(amount: bigint, more: Line = {}) {
  const reference = more.reference ?? code();
  await add([{ in: amount, words: `Transfer ${code()}`, ...more, reference }]);
  return (await lineBy(reference)).id;
}

// Evidence, invoices and matches ----------------------------------------------------------------

const newSha = () => createHash('sha256').update(randomUUID()).digest('hex');
async function document(more: Record<string, unknown> = {}, by = support, sha = newSha()) {
  const reference = await addEvidence(db, by, {
    file: await newFile(by.userId, 'clean', 'finance_evidence', sha),
    kind: 'payer_letter',
    payerName: company,
    amount: typed(fee),
    paidOn: day(-1),
    ...more,
  });
  return (
    await db.select().from(transferEvidence).where(eq(transferEvidence.reference, reference))
  )[0]!;
}
async function owes() {
  const who = await memberPerson();
  return { who, bill: await workshopInvoice(finance, rule, who.id) };
}
type Shares = readonly (readonly [reference: string, amount: bigint])[];
async function propose(
  id: string,
  shares: Shares,
  more: Record<string, unknown> = {},
  by = support,
) {
  const seen = (await getTransfer(db, finance, id))?.versions.length ?? 0;
  return proposeMatch(db, by, {
    transfer: id,
    version: seen,
    payerKind: 'organisation',
    payerName: company,
    shares: shares.map(([invoice, amount]) => ({ invoice, amount: typed(amount) })),
    evidence: more.evidence ?? [(await document()).id],
    explanation: 'The letter names both the payer and the invoice',
    reason,
    ...more,
  });
}
const viewOf = async (id: string) => (await getTransfer(db, finance, id))!;
const newest = async (id: string) => (await viewOf(id)).versions.at(-1)!;
const answer = async (id: string, by: Actor, decision = 'approved') =>
  decideMatch(db, by, { match: (await newest(id)).id, decision, reason });
/** Nothing was recorded for this bank line. */
const isClean = async (id: string) =>
  expect(await db.$count(payment, eq(payment.bankEntryId, id))).toBe(0);
const paymentOf = async (id: string) =>
  db.select().from(payment).where(eq(payment.bankEntryId, id));
const billOf = async (reference: string) => (await getInvoice(db, finance, reference))!;
async function arrange(billId: string, ...amounts: bigint[]) {
  const parts = amounts.map((amount, index) => ({ amount: typed(amount), dueOn: day(index * 10) }));
  await requestPlan(db, finance, { invoice: billId, reason, parts });
  const plan = (await listPlans(db, finance, billId)).find((one) => one.state === 'waiting');
  await decidePlan(db, president, { plan: plan!.id, decision: 'approved', reason });
}
/** One company paid for several members. */
async function shared(count = 2) {
  const people = [];
  for (let at = 0; at < count; at += 1) people.push(await owes());
  const id = await transfer(fee * BigInt(count), { words: `Example Holdings ${code()}` });
  const shares = people.map(({ bill }) => [bill.reference, fee] as const);
  return { id, people, shares };
}

describe('adding a bank statement (FIN-08)', () => {
  it('adds every line once, and leaves each one unallocated', async () => {
    const [first, second] = [code(), code()];
    const before = await countTransfersToAllocate(db, finance);
    expect(
      await add([
        { in: fee, reference: first },
        { in: 500n, reference: second },
        { out: 100n, words: 'Bank charge' },
      ]),
    ).toEqual({ added: 3, incoming: 2, alreadyKnown: 0 });
    expect(await countTransfersToAllocate(db, finance)).toBe(before + 2);
    const item = await viewOf((await lineBy(first)).id);
    expect(item).toMatchObject({ state: 'unallocated', amountMinor: fee, versions: [] });
    await isClean(item.id);
  });

  it('adds nothing at all when the balances or the days do not fit', async () => {
    const reference = code();
    const lines = [{ in: fee, reference }];
    for (const [more, expected] of [
      [{ closing: typed(fee + 1n) }, 'statement_balance'],
      [{ opening: '0.01' }, 'statement_balance'],
      [{ closing: '' }, 'invalid_input'],
      [{ startsOn: day(-3), endsOn: day(-2) }, 'statement_days'],
      [{ startsOn: day(-1), endsOn: day(-2) }, 'statement_days'],
      [{ endsOn: day(0) }, 'statement_days'],
      [{ account: 'Account 0123456789' }, 'invalid_input'],
      [{ account: 'Account 01234 56-789' }, 'invalid_input'],
    ] as const)
      expect(await refusal(add([...lines], more)), JSON.stringify(more)).toBe(expected);
    expect(await lineBy(reference)).toBeUndefined();
    expect(
      await refusal(
        add([
          { in: fee, reference },
          { in: 5n, words: '' },
        ]),
      ),
    ).toBe('statement_row');
    expect(await lineBy(reference)).toBeUndefined();
  });

  it('refuses the same file twice, and adds an overlap once', async () => {
    const [first, second, third] = [code(), code(), code()];
    const account = 'Invented overlap';
    const early = [{ in: fee, reference: first, on: day(-6) }];
    const both = [...early, { in: 700n, reference: second, on: day(-4) }];
    await add(early, { account, startsOn: day(-7), endsOn: day(-5) });
    expect(await refusal(add(early, { account, startsOn: day(-7), endsOn: day(-5) }))).toBe(
      'same_statement',
    );
    expect(
      await add(both, { account: '  INVENTED   overlap ', startsOn: day(-7), endsOn: day(-4) }),
    ).toEqual({ added: 1, incoming: 1, alreadyKnown: 1 });
    // Other bytes, and still nothing new.
    const again = [...both].reverse();
    expect(await refusal(add(again, { account, startsOn: day(-7), endsOn: day(-4) }))).toBe(
      'nothing_new',
    );
    // A covered day that now reads differently is a conflict, not a new transfer.
    const changed = [
      { ...early[0]!, in: fee + 1n },
      { in: 1n, reference: third, on: day(-3) },
    ];
    const work = () => add(changed, { account, startsOn: day(-6), endsOn: day(-3) });
    expect(await refusal(work())).toBe('statement_conflict');
    expect(await detailOf(work())).toBe(day(-6));
    expect(await lineBy(third)).toBeUndefined();
    expect(await db.$count(bankEntry, eq(bankEntry.bankReference, first))).toBe(1);
  });

  it('adds one of two overlapping statements that arrive together', async () => {
    const reference = code();
    const account = 'Invented together';
    const line = { in: fee, reference };
    const results = await Promise.all([
      refusal(add([line], { account, startsOn: day(-2) })),
      refusal(add([line], { account, startsOn: day(-3), endsOn: day(-1) })),
      refusal(
        add([line], { account, startsOn: day(-1), opening: '1', closing: typed(fee + 100n) }),
      ),
    ]);
    expect(results.filter((one) => one === 'accepted')).toHaveLength(1);
    expect(await db.$count(bankEntry, eq(bankEntry.bankReference, reference))).toBe(1);
  });

  it('needs a file that this person added, that passed its check and that did not change', async () => {
    const other = await as('finance_support');
    const text = csvOf([{ in: fee, reference: code() }]);
    const send = (file: string, by = support) =>
      refusal(
        importStatement(
          db,
          by,
          {
            file,
            account: 'Invented files',
            startsOn: day(-3),
            endsOn: day(-1),
            opening: '0',
            closing: typed(fee),
          },
          storage,
        ),
      );
    expect(await send(await fileWith(text, support, 'pending'))).toBe('file_not_ready');
    const mine = await fileWith(text);
    expect(await send(mine, other)).toBe('invalid_file');
    expect(await send(await newFile(support.userId, 'clean', 'finance_evidence'))).toBe(
      'invalid_file',
    );
    kept.set(`files/test/${mine}`, new TextEncoder().encode(`${text}\n`));
    expect(await send(mine)).toBe('invalid_file');
    expect((await listStatementFiles(db, support)).map((one) => one.id)).toContain(mine);
    expect(await refusal(discardStatementFile(db, other, { file: mine }))).toBe('invalid_file');
    await discardStatementFile(db, support, { file: mine });
    expect((await listStatementFiles(db, support)).map((one) => one.id)).not.toContain(mine);
  });
});

describe('evidence', () => {
  it('has its own number, and the same document is refused twice', async () => {
    const sha = newSha();
    const first = await document({}, support, sha);
    const second = await document();
    expect(first.reference).toMatch(/^EVD-\d{6}$/);
    expect(second.reference).not.toBe(first.reference);
    const again = () => document({}, support, sha);
    expect(await refusal(again())).toBe('same_evidence');
    expect(await detailOf(again())).toBe(first.reference);
    const twice = await Promise.all(
      [newSha()].flatMap((one) => [
        refusal(document({}, support, one)),
        refusal(document({}, support, one)),
      ]),
    );
    expect(twice.sort()).toEqual(['accepted', 'same_evidence']);
  });

  it('refuses a day to come, no amount, and the file of somebody else', async () => {
    expect(await refusal(document({ paidOn: day(1) }))).toBe('invalid_day');
    expect(await refusal(document({ amount: '0' }))).toBe('invalid_amount');
    expect(await refusal(document({ kind: 'hearsay' }))).toBe('invalid_input');
    const file = await newFile(finance.userId, 'clean', 'finance_evidence', newSha());
    expect(await refusal(document({ file }))).toBe('invalid_file');
  });

  it('keeps the older version, and offers only the newest', async () => {
    const old = await document();
    const next = await document({ replaces: old.id });
    const offered = (await listEvidence(db, support)).map((one) => one.reference);
    expect(offered).toContain(next.reference);
    expect(offered).not.toContain(old.reference);
    expect(await refusal(document({ replaces: old.id }))).toBe('evidence_changed');
    expect(await refusal(document({ replaces: randomUUID() }))).toBe('evidence_changed');
    const { who, bill } = await owes();
    const id = await transfer(fee);
    expect(await refusal(propose(id, [[bill.reference, fee]], { evidence: [old.id] }))).toBe(
      'evidence_changed',
    );
    expect(who.id).toBeTruthy();
  });

  it('opens to Finance, and to the President once it supports a proposal', async () => {
    const proof = await document();
    const mayOpen = async (role: Role) =>
      (await decideFile(db, actorWith([role]), proof.fileId)).decision === 'allowed';
    for (const role of roles)
      expect(await mayOpen(role), role).toBe(
        role === 'finance_director' || role === 'finance_support',
      );
    const { who, bill } = await owes();
    await propose(await transfer(fee), [[bill.reference, fee]], { evidence: [proof.id] });
    for (const role of roles)
      expect(await mayOpen(role), role).toBe(
        ['finance_director', 'finance_support', 'president'].includes(role),
      );
    expect((await decideFile(db, who.actor, proof.fileId)).decision).toBe('denied');
  });
});

describe('proposing whose money it is', () => {
  it('records nothing, and tells both approvers', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    expect(await propose(id, [[bill.reference, fee]])).toBe(1);
    const item = await viewOf(id);
    expect(item).toMatchObject({ state: 'waiting', payment: null });
    expect(item.versions[0]).toMatchObject({
      payerName: company,
      amountMinor: fee,
      reason,
      lines: [{ invoice: bill.reference, amountMinor: fee, balanceMinor: fee }],
      decisions: [],
    });
    expect((await billOf(bill.reference)).balanceMinor).toBe(fee);
    await isClean(id);
    const told = await db.select().from(notification).where(eq(notification.targetId, id));
    const people = told.map((one) => one.recipientUserId);
    expect(people).toEqual(expect.arrayContaining([finance.userId, president.userId]));
    expect(people).not.toContain(support.userId);
    expect(await refusal(propose(id, [[bill.reference, fee]]))).toBe('not_open');
  });

  it.each([
    [
      'too little',
      'unbalanced',
      (a: string, b: string) => [
        [a, fee],
        [b, fee - 1n],
      ],
    ],
    [
      'too much',
      'unbalanced',
      (a: string, b: string) => [
        [a, fee],
        [b, fee + 1n],
      ],
    ],
    [
      'one invoice twice',
      'invalid_input',
      (a: string) => [
        [a, fee],
        [a, fee],
      ],
    ],
    [
      'a share above what is owed',
      'share_too_much',
      (a: string, b: string) => [
        [a, fee + 1n],
        [b, fee - 1n],
      ],
    ],
    [
      'an empty share',
      'invalid_amount',
      (a: string, b: string) => [
        [a, fee * 2n],
        [b, 0n],
      ],
    ],
    [
      'an unknown invoice',
      'invoice_not_open',
      (a: string) => [
        [a, fee],
        ['INV-NONE', fee],
      ],
    ],
    ['no invoice', 'no_lines', () => []],
  ] as [string, string, (a: string, b: string) => Shares][])(
    'refuses a split with %s',
    async (_, expected, split) => {
      const { id, people } = await shared();
      const [a, b] = people.map(({ bill }) => bill.reference);
      expect(await refusal(propose(id, split(a!, b!)))).toBe(expected);
      expect(await viewOf(id)).toMatchObject({ state: 'unallocated', versions: [] });
      await isClean(id);
    },
  );

  it('says how much is still without a place', async () => {
    const { id, shares } = await shared();
    expect(await detailOf(propose(id, [shares[0]!]))).toContain('1,500.50');
  });

  it('refuses a cancelled invoice, and a part that nobody approved', async () => {
    const { bill } = await owes();
    const part = await transfer(50_000n);
    expect(await refusal(propose(part, [[bill.reference, 50_000n]]))).toBe('part_not_agreed');
    const whole = await transfer(fee);
    await voidInvoice(db, finance, { invoice: bill.id, reason });
    expect(await refusal(propose(whole, [[bill.reference, fee]]))).toBe('invoice_not_open');
  });

  it('refuses an invoice in another currency', async () => {
    const { bill } = await owes();
    const reference = `INV-USD-${code()}`;
    // The portal issues only in naira, so the owner of the test database copies an open invoice.
    await owner.query('begin');
    await owner.query('alter table invoice disable trigger user');
    const copy = await owner.query(
      `insert into invoice select (jsonb_populate_record(i, jsonb_build_object(
         'id', gen_random_uuid(), 'reference', $1::text, 'currency', 'USD'))).* from invoice i where i.id = $2`,
      [reference, bill.id],
    );
    await owner.query('alter table invoice enable trigger user');
    await owner.query('commit');
    expect(copy.rowCount).toBe(1);
    expect(await billOf(reference)).toMatchObject({ currency: 'USD', balanceMinor: fee });
    const id = await transfer(fee);
    expect(await refusal(propose(id, [[reference, fee]]))).toBe('invoice_not_open');
  });

  it('needs evidence, an explanation and a payer', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    const shares = [[bill.reference, fee]] as const;
    expect(await refusal(propose(id, shares, { evidence: [] }))).toBe('evidence_needed');
    expect(await refusal(propose(id, shares, { evidence: [randomUUID()] }))).toBe(
      'evidence_changed',
    );
    for (const more of [{ explanation: '' }, { payerName: '' }, { reason: '' }, { payerKind: '' }])
      expect(await refusal(propose(id, shares, more))).toBe('invalid_input');
    expect(await refusal(propose(id, shares, { version: 3 }))).toBe('changed');
    expect(await refusal(propose(randomUUID(), shares, { version: 0 }))).toBe('not_found');
  });

  it('never offers a match by itself, even when the name and the amount fit', async () => {
    const { who, bill } = await owes();
    const named = await transfer(fee, { words: `Transfer from ${who.name}` });
    expect(await viewOf(named)).toMatchObject({ state: 'unallocated', versions: [], named: [] });
    // An invoice number in the bank text is a hint, and nothing more.
    const hinted = await transfer(fee, { words: `Payment ${bill.reference} thanks` });
    expect(await viewOf(hinted)).toMatchObject({
      state: 'unallocated',
      versions: [],
      named: [bill.reference],
    });
    expect((await billOf(bill.reference)).balanceMinor).toBe(fee);
  });

  it('leaves an unknown transfer unallocated for as long as nobody knows', async () => {
    const id = await transfer(fee, { words: 'Cash deposit', reference: code() });
    expect(await refusal(proposeMatch(db, support, { transfer: id, version: 0 }))).toBe(
      'invalid_input',
    );
    await isClean(id);
    const listed = await listTransfers(db, support, {
      q: (await viewOf(id)).bankReference!,
      status: 'To allocate',
      page: 1,
    });
    expect(listed).toMatchObject({ total: 1, rows: [{ id, state: 'unallocated' }] });
  });

  it('asks for an answer when another line has the same reference or looks the same', async () => {
    const { bill } = await owes();
    const reference = code();
    const words = `Twice ${code()}`;
    const first = await transfer(fee, { reference, words });
    expect((await viewOf(first)).lookalikes).toEqual([]);
    await add([{ in: fee + 5n, reference: reference.toLowerCase(), words: 'Other words' }]);
    expect((await viewOf(first)).lookalikes).toEqual([
      { bookedOn: day(-1), reference: reference.toLowerCase(), sameAmount: false },
    ]);
    const shares = [[bill.reference, fee]] as const;
    expect(await refusal(propose(first, shares))).toBe('lookalike');
    expect(await propose(first, shares, { duplicateNote: 'The bank confirmed two' })).toBe(1);
    expect((await newest(first)).duplicateNote).toBe('The bank confirmed two');
  });

  it('finds invoices only by what a person types, and never their own', async () => {
    const { who, bill } = await owes();
    expect(await findOpenInvoices(db, support, ' ')).toEqual([]);
    expect(await findOpenInvoices(db, support, '%%')).toEqual([]);
    expect((await findOpenInvoices(db, support, who.name)).map((one) => one.reference)).toEqual([
      bill.reference,
    ]);
    const self = actorWith(['member', 'finance_support'], { userId: who.actor.userId });
    expect(await findOpenInvoices(db, self, who.name)).toEqual([]);
    expect(await openInvoicesFor(db, self, [bill.reference])).toEqual([]);
    const id = await transfer(fee);
    expect(await refusal(propose(id, [[bill.reference, fee]], {}, self))).toBe('own_record');
  });
});

describe('two approvals (FIN-08)', () => {
  it.each([
    ['the Finance Director first', () => [finance, president]],
    ['the President first', () => [president, finance]],
  ] as [string, () => Actor[]][])(
    'record one company payment for several members, once, with %s',
    async (_, order) => {
      const { id, people, shares } = await shared(3);
      const [first, second] = order();
      await propose(id, shares);
      expect(await answer(id, first!)).toBe('waiting');
      await isClean(id);
      for (const { bill } of people) expect((await billOf(bill.reference)).balanceMinor).toBe(fee);
      expect(await answer(id, second!)).toBe('recorded');

      const rows = await paymentOf(id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ amountMinor: fee * 3n, channel: 'bank_transfer' });
      expect(rows[0]!.reference).toMatch(/^TRF-\d{6}$/);
      const [paidBy] = await db.select().from(payer).where(eq(payer.id, rows[0]!.payerId!));
      expect(paidBy).toMatchObject({ kind: 'organisation', name: company });
      const parts = await db.select().from(allocation).where(eq(allocation.paymentId, rows[0]!.id));
      expect(parts.map((part) => part.amountMinor)).toEqual([fee, fee, fee]);
      expect(
        await db.$count(
          receipt,
          inArray(
            receipt.allocationId,
            parts.map((part) => part.id),
          ),
        ),
      ).toBe(3);
      for (const { who, bill } of people) {
        expect(await billOf(bill.reference)).toMatchObject({ balanceMinor: 0n, billing: 'paid' });
        // Each member sees their own share, and not who else the company paid for.
        const own = (await getOwnHistory(db, who.actor))!;
        const seen = JSON.stringify(own, (_key, value) =>
          typeof value === 'bigint' ? String(value) : value,
        );
        expect(seen).toContain(bill.reference);
        for (const other of people)
          if (other !== people.find((one) => one.who === who))
            expect(seen).not.toContain(other.bill.reference);
        expect(seen).not.toContain(String(fee * 3n));
      }
      expect(await viewOf(id)).toMatchObject({ state: 'recorded', payment: rows[0]!.reference });
      expect(await refusal(answer(id, second!))).toBe('not_open');
      expect(await refusal(propose(id, shares))).toBe('not_open');
      expect(await paymentOf(id)).toHaveLength(1);
    },
  );

  it('needs two people, whatever roles one person holds', async () => {
    const { bill } = await owes();
    const both = await as('finance_director', 'president');
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    expect(await answer(id, both)).toBe('waiting');
    expect(await refusal(answer(id, both))).toBe('already_decided');
    const again = await as('finance_director');
    // The first took the place of the Finance Director, so a second Finance Director is not enough.
    expect(await refusal(answer(id, again))).toBe('already_decided');
    await isClean(id);
    expect(await answer(id, president)).toBe('recorded');
  });

  it('refuses the person who proposed, and anybody whose own invoice it is', async () => {
    const all = await as('finance_support', 'finance_director', 'president');
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]], {}, all);
    expect(
      (await listWaitingMatches(db, all)).find((one) => one.transferId === id)!.mayDecide,
    ).toBe(false);
    expect(await refusal(answer(id, all))).toBe('own_request');

    const mine = await owes();
    await db
      .insert(roleAssignment)
      .values({ userId: mine.who.actor.userId, role: 'finance_director', grantReason: 'test' });
    const officer = actorWith(['member', 'finance_director'], { userId: mine.who.actor.userId });
    const own = await transfer(fee);
    await propose(own, [[mine.bill.reference, fee]]);
    expect(await refusal(answer(own, officer))).toBe('own_record');
    expect(await answer(own, finance)).toBe('waiting');
    await isClean(own);
  });

  it('refuses a role that was taken away, and a password check that is too old', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    const former = await as('president');
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokeReason: 'test' })
      .where(eq(roleAssignment.userId, former.userId));
    expect(await refusal(answer(id, former))).toBe('not_allowed');
    const tired = { ...president, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    expect(await refusal(answer(id, tired))).toBe('confirmation_needed');
    expect((await newest(id)).decisions).toEqual([]);
  });

  it('starts again after a proposal is sent back, and keeps every version', async () => {
    const { id, people, shares } = await shared();
    const wrong = await owes();
    await propose(id, [shares[0]!, [wrong.bill.reference, fee]]);
    expect(await answer(id, finance)).toBe('waiting');
    const first = (await newest(id)).id;
    expect(await answer(id, president, 'returned')).toBe('returned');
    expect(await viewOf(id)).toMatchObject({ state: 'returned' });
    await isClean(id);
    expect(await propose(id, shares)).toBe(2);
    // The approval of the first version does not count for the second.
    expect((await newest(id)).decisions).toEqual([]);
    expect(
      await refusal(decideMatch(db, finance, { match: first, decision: 'approved', reason })),
    ).toBe('not_open');
    expect(await answer(id, president)).toBe('waiting');
    expect(await answer(id, finance)).toBe('recorded');
    const { versions } = await viewOf(id);
    expect(versions.map((one) => one.decisions.map((made) => made.decision))).toEqual([
      ['approved', 'returned'],
      ['approved', 'approved'],
    ]);
    expect((await billOf(wrong.bill.reference)).balanceMinor).toBe(fee);
    expect((await billOf(people[1]!.bill.reference)).balanceMinor).toBe(0n);
    const events = await db
      .select()
      .from(auditEvent)
      .where(eq(auditEvent.targetId, id))
      .orderBy(auditEvent.id);
    expect(events.map((one) => one.action)).toEqual([
      'transfer.match_proposed',
      'transfer.match_approved',
      'transfer.match_returned',
      'transfer.match_proposed',
      'transfer.match_approved',
      'transfer.match_approved',
    ]);
    expect(events.every((one) => one.reason === reason)).toBe(true);
  });

  it('lets only the proposer withdraw, and only while it waits', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    const match = (await newest(id)).id;
    const other = await as('finance_support');
    expect(await refusal(withdrawMatch(db, other, { match }))).not.toBe('accepted');
    await answer(id, finance);
    await withdrawMatch(db, support, { match });
    expect(await refusal(answer(id, president))).toBe('not_open');
    expect(await refusal(withdrawMatch(db, support, { match }))).toBe('not_open');
    await isClean(id);
  });

  it('stops when the evidence was replaced or removed after the first approval', async () => {
    for (const change of ['replaced', 'removed'] as const) {
      const { bill } = await owes();
      const id = await transfer(fee);
      const proof = await document();
      await propose(id, [[bill.reference, fee]], { evidence: [proof.id] });
      await answer(id, finance);
      if (change === 'replaced') await document({ replaces: proof.id });
      else
        await db
          .update(storedFile)
          .set({ removedAt: new Date(), removeReason: 'test' })
          .where(eq(storedFile.id, proof.fileId));
      expect(await refusal(answer(id, president))).toBe(
        change === 'replaced' ? 'evidence_changed' : 'file_not_ready',
      );
      await isClean(id);
      expect(await answer(id, president, 'returned')).toBe('returned');
    }
  });

  it('keeps extra money as credit only when the proposal says so', async () => {
    const { bill } = await owes();
    const id = await transfer(fee + 500n);
    const shares = [[bill.reference, fee]] as const;
    expect(await refusal(propose(id, shares))).toBe('unbalanced');
    settings.current = { ...settings.current, CORRECTIONS_MODE: 'closed' };
    expect(await refusal(propose(id, shares, { credit: '5' }))).toBe('corrections_closed');
    settings.current = { ...settings.current, CORRECTIONS_MODE: 'open' };
    await propose(id, shares, { credit: '5' });
    await answer(id, finance);
    await answer(id, president);
    const [paid] = await paymentOf(id);
    const [money] = await db
      .select()
      .from(paymentBalance)
      .where(eq(paymentBalance.paymentId, paid!.id));
    expect(money).toMatchObject({ allocatedMinor: fee, creditMinor: 500n, returnedMinor: 0n });
  });

  it('takes a part of an invoice with approved instalments', async () => {
    const { who, bill } = await owes();
    await arrange(bill.id, 50_000n, 100_050n);
    const id = await transfer(50_000n);
    await propose(id, [[bill.reference, 50_000n]]);
    await answer(id, finance);
    await answer(id, president);
    expect(await billOf(bill.reference)).toMatchObject({
      balanceMinor: 100_050n,
      billing: 'part_paid',
    });
    expect((await listOwnInvoices(db, who.actor))![0]!.plan!.next!.amountMinor).toBe(100_050n);
  });
});

describe('recorded once, whatever happens at the same moment', () => {
  it('when both approve together, or one approves twice', async () => {
    const { id, shares } = await shared();
    await propose(id, shares);
    const results = await Promise.all([answer(id, finance), answer(id, president)]);
    expect(results.sort()).toEqual(['recorded', 'waiting']);
    expect(await paymentOf(id)).toHaveLength(1);

    const other = await shared();
    await propose(other.id, other.shares);
    const twice = await Promise.all([
      refusal(answer(other.id, finance)),
      refusal(answer(other.id, finance)),
    ]);
    expect(twice.sort()).toEqual(['accepted', 'already_decided']);
    await isClean(other.id);
  });

  it('when two people propose together', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    const other = await as('finance_support');
    const proofs = [(await document()).id, (await document({}, other)).id];
    const results = await Promise.all([
      refusal(propose(id, [[bill.reference, fee]], { version: 0, evidence: [proofs[0]] })),
      refusal(propose(id, [[bill.reference, fee]], { version: 0, evidence: [proofs[1]] }, other)),
    ]);
    expect(results.filter((one) => one === 'accepted')).toHaveLength(1);
    expect((await viewOf(id)).versions).toHaveLength(1);
  });

  it('when two transfers are approved together for one invoice', async () => {
    const { bill } = await owes();
    const ids = [await transfer(fee), await transfer(fee)];
    for (const id of ids) {
      await propose(id, [[bill.reference, fee]]);
      await answer(id, finance);
    }
    const results = await Promise.all(ids.map((id) => refusal(answer(id, president))));
    expect(results.sort()).toEqual(['accepted', 'out_of_date']);
    expect(await billOf(bill.reference)).toMatchObject({ balanceMinor: 0n, billing: 'paid' });
    const states = await Promise.all(ids.map(async (id) => (await viewOf(id)).state));
    expect(states.sort()).toEqual(['recorded', 'returned']);
  });

  const attemptBy = async (reference: string) =>
    (
      await db.select().from(paymentAttempt).where(eq(paymentAttempt.providerReference, reference))
    )[0]!;
  const paidFor = (billId: string) =>
    db
      .select({ channel: payment.channel })
      .from(allocation)
      .innerJoin(payment, eq(payment.id, allocation.paymentId))
      .where(eq(allocation.invoiceId, billId));

  it('when the member pays online before the second approval', async () => {
    const { who, bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    await answer(id, finance);
    const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    // On its way: nobody knows yet, so the transfer waits.
    expect(await refusal(answer(id, president))).toBe('payment_waiting');
    expect((await viewOf(id)).state).toBe('waiting');
    await gateway.settle(reference, 'succeeded');
    const attempt = await attemptBy(reference);
    const [, result] = await Promise.all([
      checkPayment(db, gateway, attempt.id),
      refusal(answer(id, president)),
    ]);
    expect(['payment_waiting', 'out_of_date']).toContain(result);
    if (result === 'payment_waiting')
      expect(await refusal(answer(id, president))).toBe('out_of_date');
    expect(await viewOf(id)).toMatchObject({ state: 'returned', payment: null });
    expect(await paidFor(bill.id)).toEqual([{ channel: 'gateway' }]);
    const told = await db
      .select()
      .from(notification)
      .where(and(eq(notification.targetId, id), eq(notification.recipientUserId, support.userId)));
    // The first approval, and then the end of the proposal.
    expect(told.map((one) => one.kind)).toEqual(['transfer.decided', 'transfer.decided']);
  });

  it('when the provider confirms an old payment after the transfer was recorded', async () => {
    const { who, bill } = await owes();
    const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    await gateway.settle(reference, 'failed');
    const attempt = await attemptBy(reference);
    await checkPayment(db, gateway, attempt.id);
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    await answer(id, finance);
    await answer(id, president);
    await gateway.settle(reference, 'succeeded');
    await checkPayment(db, gateway, attempt.id);
    expect(await paidFor(bill.id)).toEqual([{ channel: 'bank_transfer' }]);
    expect((await attemptBy(reference)).holdReason).toBe('over_balance');
    expect(await billOf(bill.reference)).toMatchObject({ balanceMinor: 0n, billing: 'paid' });
  });

  it('when the bank line itself is an online payment', async () => {
    const { who, bill } = await owes();
    const other = await owes();
    const reference = await startPayment(db, gateway, who.actor, { invoice: bill.id });
    const id = await transfer(fee, { words: `Payout ${reference.toLowerCase()}` });
    expect((await viewOf(id)).online).toBe(reference);
    const work = () => propose(id, [[other.bill.reference, fee]]);
    expect(await refusal(work())).toBe('online_payment');
    expect(await detailOf(work())).toBe(reference);
    await isClean(id);
  });
});

describe('who works on a transfer', () => {
  it('only the person it was given to can propose, and every change has a reason', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    const other = await as('finance_support');
    const give = (person: string, more = {}) =>
      assignTransfer(db, finance, { transfer: id, person, reason, ...more });
    expect(await refusal(give(other.userId, { reason: '' }))).toBe('invalid_input');
    expect(await refusal(give(president.userId))).toBe('invalid_person');
    await give(other.userId);
    expect(await refusal(give(other.userId))).toBe('changed');
    expect(await refusal(propose(id, [[bill.reference, fee]]))).toBe('assigned_elsewhere');
    await give(support.userId);
    expect(await propose(id, [[bill.reference, fee]])).toBe(1);
    const item = await viewOf(id);
    expect(item.assignments.map((one) => one.reason)).toEqual([reason, reason]);
    expect(
      (await listTransfers(db, finance, { q: item.bankReference!, status: '', page: 1 })).rows[0]!
        .assigned,
    ).toBe(item.assignments[0]!.to);
    expect((await listPreparers(db, finance)).map((one) => one.id)).toEqual(
      expect.arrayContaining([support.userId, other.userId]),
    );
    expect(
      await db.$count(
        auditEvent,
        and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'transfer.assigned')),
      ),
    ).toBe(2);
  });

  it('a payout of the provider cannot be matched until somebody undoes the mark', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await markPayout(db, finance, { transfer: id, reason });
    expect((await viewOf(id)).state).toBe('payout');
    expect(await refusal(propose(id, [[bill.reference, fee]]))).toBe('not_open');
    expect(await refusal(markPayout(db, finance, { transfer: id, reason }))).toBe('not_open');
    await unmarkPayout(db, finance, { transfer: id, reason });
    expect(await refusal(unmarkPayout(db, finance, { transfer: id, reason }))).toBe('not_open');
    await propose(id, [[bill.reference, fee]]);
    expect(await refusal(markPayout(db, finance, { transfer: id, reason }))).toBe('not_open');
    expect((await viewOf(id)).marks).toHaveLength(1);
  });
});

describe('who may do what', () => {
  const nobody = randomUUID();
  const list = { q: '', status: '', page: 1 };
  const doors: [string, Parameters<typeof decide>[1], (actor: Actor) => Promise<unknown>][] = [
    ['listTransfers', 'transfer:view', (actor) => listTransfers(db, actor, list)],
    ['countTransfersToAllocate', 'transfer:view', (actor) => countTransfersToAllocate(db, actor)],
    ['getTransfer', 'transfer:view', (actor) => getTransfer(db, actor, nobody)],
    ['listEvidence', 'transfer:view', (actor) => listEvidence(db, actor)],
    ['listStatements', 'transfer:view', (actor) => listStatements(db, actor)],
    ['listStatementFiles', 'bank_file:upload', (actor) => listStatementFiles(db, actor)],
    ['importStatement', 'bank_file:upload', (actor) => importStatement(db, actor, {}, storage)],
    ['discardStatementFile', 'bank_file:upload', (actor) => discardStatementFile(db, actor, {})],
    ['addEvidence', 'transfer:propose', (actor) => addEvidence(db, actor, {})],
    ['findOpenInvoices', 'transfer:propose', (actor) => findOpenInvoices(db, actor, 'Person')],
    ['openInvoicesFor', 'transfer:propose', (actor) => openInvoicesFor(db, actor, [])],
    ['proposeMatch', 'transfer:propose', (actor) => proposeMatch(db, actor, {})],
    ['withdrawMatch', 'transfer:propose', (actor) => withdrawMatch(db, actor, {})],
    ['listPreparers', 'transfer:manage', (actor) => listPreparers(db, actor)],
    ['assignTransfer', 'transfer:manage', (actor) => assignTransfer(db, actor, {})],
    ['markPayout', 'transfer:manage', (actor) => markPayout(db, actor, {})],
    ['unmarkPayout', 'transfer:manage', (actor) => unmarkPayout(db, actor, {})],
    ['listWaitingMatches', 'transfer:approve', (actor) => listWaitingMatches(db, actor)],
    ['decideMatch', 'transfer:approve', (actor) => decideMatch(db, actor, {})],
  ];
  const holders: Partial<Record<Parameters<typeof decide>[1], readonly Role[]>> = {
    'transfer:view': ['finance_director', 'finance_support'],
    'bank_file:upload': ['finance_director', 'finance_support'],
    'transfer:propose': ['finance_support'],
    'transfer:manage': ['finance_director'],
    'transfer:approve': ['finance_director', 'president'],
  };

  it.each(doors)('%s answers only the right roles', async (_, permission, open) => {
    for (const role of roles) {
      const result = await refusal(open(actorWith([role])));
      expect(result !== 'not_allowed', role).toBe(holders[permission]!.includes(role));
    }
    expect(await refusal(open(actorWith([])))).toBe('not_allowed');
    for (const role of holders[permission]!)
      expect(await refusal(open(actorWith([role], { mfaVerified: false }))), role).toBe(
        'not_allowed',
      );
  });

  it('nobody, while the setting is closed, and what exists stays readable', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    const fresh = await transfer(fee);
    settings.current = { ...settings.current, TRANSFERS_MODE: 'closed' };
    for (const work of [
      () => add([{ in: 1n }]),
      () => document(),
      () => propose(fresh, [[bill.reference, fee]]),
      () => answer(id, finance),
      () => assignTransfer(db, finance, { transfer: fresh, person: support.userId, reason }),
      () => markPayout(db, finance, { transfer: fresh, reason }),
      () => unmarkPayout(db, finance, { transfer: fresh, reason }),
    ])
      expect(await refusal(work())).toBe('transfers_closed');
    expect((await viewOf(id)).state).toBe('waiting');
  });
});

describe('the database itself', () => {
  const approveAs = (request: string, by: Actor, role: Role) =>
    refusal(
      db.insert(approvalDecision).values({
        requestId: request,
        decidedBy: by.userId,
        actingRole: role,
        decision: 'approved',
        reason,
      }),
    );
  const requestOf = async (id: string) =>
    (await db.select().from(paymentMatch).where(eq(paymentMatch.bankEntryId, id))).at(-1)!;
  const post = async (id: string) => {
    const [entry] = await db.select().from(bankEntry).where(eq(bankEntry.id, id));
    return refusal(
      db.insert(payment).values({
        reference: `TRF-${randomUUID()}`,
        channel: 'bank_transfer',
        provider: 'bank',
        externalReference: entry!.externalKey,
        bankEntryId: id,
        matchId: (await requestOf(id)).id,
        amountMinor: entry!.amountMinor,
        currency: 'NGN',
        paidAt: new Date(),
        verifiedAt: new Date(),
      }),
    );
  };

  it('refuses a payment without both approvals, and other approvers', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    const { approvalRequestId } = await requestOf(id);
    expect(await post(id)).not.toBe('accepted');
    const secretary = await as('secretary');
    expect(await approveAs(approvalRequestId, secretary, 'secretary')).toContain(
      'only the Finance Director and the President',
    );
    expect(await approveAs(approvalRequestId, support, 'finance_director')).not.toBe('accepted');
    expect(await approveAs(approvalRequestId, finance, 'finance_director')).toBe('accepted');
    expect(await approveAs(approvalRequestId, finance, 'president')).not.toBe('accepted');
    expect(await post(id)).not.toBe('accepted');
    expect(await approveAs(approvalRequestId, president, 'president')).toBe('accepted');
    // Approved, but the shares are not written: the whole step is refused.
    expect(await post(id)).toContain('every approved share');
    await isClean(id);
  });

  it('refuses a second payment for one bank line', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await propose(id, [[bill.reference, fee]]);
    await answer(id, finance);
    await answer(id, president);
    expect(await post(id)).not.toBe('accepted');
    expect(await paymentOf(id)).toHaveLength(1);
  });

  it('keeps every line, proposal, document and assignment', async () => {
    const { bill } = await owes();
    const id = await transfer(fee);
    await assignTransfer(db, finance, { transfer: id, person: support.userId, reason });
    await propose(id, [[bill.reference, fee]]);
    for (const statement of [
      `update bank_entry set amount_minor = 1 where id = '${id}'`,
      `delete from bank_entry where id = '${id}'`,
      `update payment_match set payer_name = 'Another' where bank_entry_id = '${id}'`,
      `update payment_match_line set amount_minor = 1`,
      `delete from payment_match_evidence`,
      `update transfer_evidence set amount_minor = 1`,
      `delete from transfer_evidence`,
      `update transfer_assignment set reason = 'Another'`,
      `delete from bank_entry_mark`,
      `truncate transfer_assignment`,
    ])
      expect(await refusal(owner.query(statement)), statement).not.toBe('accepted');
  });

  it('holds no whole account number in the name of an account', async () => {
    const rows = await db
      .select({ label: bankStatement.accountLabel })
      .from(bankStatement)
      .where(isNull(bankStatement.fileId));
    expect(rows.every((row) => !/\d{5,}/.test(row.label))).toBe(true);
  });
});
