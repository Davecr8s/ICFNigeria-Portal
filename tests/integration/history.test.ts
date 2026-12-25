import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccount, listAccounts } from '@/modules/finance';
import { getOwnProfile } from '@/modules/identity';
import {
  approveImport,
  cancelImport,
  createImportRun,
  decideRow,
  explainDifference,
  exportImport,
  getEarlierRecords,
  getImport,
  getRegister,
  listImports,
  matchColumns,
  startImport,
  type RowList,
} from '@/modules/membership';
import { importFields, guessColumn, type ImportSource } from '@/modules/membership/import-rows';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  affiliationClaim,
  auditEvent,
  earlierPayment,
  importBatch,
  importExplanation,
  importReport,
  importTotal,
  invoice,
  member,
  memberProfile,
  membershipTerm,
  notification,
  openingBalance,
  payment,
  receipt,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
let folder: string;
let storage: PrivateStorage;
let membership: { director: Actor; support: Actor };
let finance: { director: Actor; support: Actor };
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
const refused = (code: string) => expect.objectContaining({ code });
const isPeople = (source: ImportSource) =>
  ['master_list', 'global_report', 'historic_form'].includes(source);

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-history-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  membership = {
    director: await as('membership_director'),
    support: await as('membership_support'),
  };
  finance = { director: await as('finance_director'), support: await as('finance_support') };
});
beforeEach(() => {
  settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' };
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const fixture = (name: string) => readFile(`tests/fixtures/migration/${name}.csv`, 'utf8');
const open = async (reference: string, list: RowList | '' = '', actor = finance.director) =>
  (await getImport(db, actor, { reference, list, page: 1 }, storage))!;
const ownerOf = async (reference: string) => {
  const [batch] = await db.select().from(importBatch).where(eq(importBatch.reference, reference));
  return { batch: batch!, team: isPeople(batch!.source) ? membership : finance };
};
const form = async (reference: string, more: object = {}) => {
  const { team } = await ownerOf(reference);
  return {
    reference,
    version: (await open(reference, '', team.support)).version,
    reason: 'A good reason for this',
    ...more,
  };
};
async function add(source: ImportSource, text: string, more: object = {}, actor?: Actor) {
  const who = actor ?? (isPeople(source) ? membership : finance).support;
  const kind = isPeople(source) ? 'import_source' : 'history_source';
  const bytes = new TextEncoder().encode(text);
  const file = await receiveUpload(db, who, { kind, name: 'file.csv', bytes }, storage);
  if (!file.ok) throw new Error(file.problem);
  await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(file);
  return startImport(db, who, {
    file: file.fileId,
    source,
    versionLabel: 'Invented',
    fileDate: '2026-11-30',
    ...more,
  });
}
/** Matches the columns as the page suggests them, and runs the check. */
async function check(reference: string, stated: object = {}) {
  const { batch, team } = await ownerOf(reference);
  const { matching } = await open(reference, '', team.support);
  const columns = Object.fromEntries(
    matching!.fields.map((field) => [`column_${field.name}`, field.chosen]),
  );
  await matchColumns(
    db,
    team.support,
    await form(reference, { ...columns, dateFormat: 'dmy', ...stated }),
    storage,
  );
  expect(await createImportRun(db, storage)({ importId: batch.id })).toBe('checked');
  return reference;
}
const load = async (source: ImportSource, text: string, stated: object = {}, more: object = {}) =>
  check(await add(source, text, more), stated);
const approve = async (reference: string) => {
  const { team } = await ownerOf(reference);
  return approveImport(db, team.director, await form(reference));
};
const explain = async (reference: string, actor = finance.support) =>
  explainDifference(db, actor, await form(reference));
const naira = (rows: number, amount: string) => ({
  stated_rows_NGN: String(rows),
  stated_amount_NGN: amount,
});
type Sum = { period?: string; currency: string; rows: number; amountMinor: bigint };
/** Without 2023, the year of the sample records that every test database starts with. */
const sums = (list: readonly Sum[]) =>
  list
    .filter((one) => one.period !== '2023')
    .map((one) => [one.currency, one.rows, one.amountMinor]);
const memberId = async (chapterId: string) =>
  (await db.select().from(member).where(eq(member.chapterId, chapterId)))[0]!.id;
/** What the live ledger and memberships hold. An earlier record may touch none of it. */
const live = async () =>
  Promise.all([payment, receipt, invoice, membershipTerm].map((table) => db.$count(table)));
const mine = and(sql`${member.chapterId} like 'MIG-%'`);

describe('the invented migration, in order', () => {
  let payments: string;

  it('adds the people, then only the empty details of old forms', async () => {
    const list = await load('master_list', await fixture('master-list'));
    const { totals, report } = await open(list, '', membership.support);
    expect(totals!.results.map((one) => one.count)).toEqual([5, 0, 0, 0, 1, 1]);
    expect(report).toMatchObject({ headingRow: 1, rows: 7, emptyRows: 0 });
    await approve(list);
    expect(await db.$count(member, mine)).toBe(5);

    const forms = await load('historic_form', await fixture('old-forms'));
    const { rows } = await open(forms, 'duplicate', membership.director);
    expect(rows).toHaveLength(1);
    const dami = await memberId('MIG-004');
    await decideRow(
      db,
      membership.director,
      await form(forms, { row: rows[0]!.id, choice: `same_person:${dami}` }),
    );
    await approve(forms);
    const done = await open(forms, '', membership.director);
    expect(done.totals!.outcomes!.filter((one) => one.count)).toEqual([
      { name: 'details_added', count: 3 },
      { name: 'left_out', count: 2 },
    ]);
    const [bayo] = await db.select().from(member).where(eq(member.chapterId, 'MIG-002'));
    expect(bayo).toMatchObject({ contactEmail: 'bayo.mig@example.test', chapterStatus: 'pending' });
    // A disagreement replaces nothing, and an ID on an old form is only a claim.
    const [chidi] = await db.select().from(member).where(eq(member.chapterId, 'MIG-003'));
    expect(chidi!.contactEmail).toBe('chidi.mig@example.test');
    const claims = await db
      .select()
      .from(affiliationClaim)
      .where(eq(affiliationClaim.memberId, bayo!.id));
    expect(claims).toMatchObject([{ globalId: 'GMIG002', credential: 'ACC', submittedBy: null }]);
    const phones = await db
      .select({ phone: memberProfile.phone, shown: memberProfile.showPhone })
      .from(memberProfile)
      .where(inArray(memberProfile.memberId, [await memberId('MIG-001'), dami]));
    expect(phones.map((one) => one.phone).sort()).toEqual(['+2348030000001', '+2348030000004']);
    expect(phones.some((one) => one.shown)).toBe(false);
  });

  it('accounts for every row and amount of the payments, and changes nothing before approval', async () => {
    const before = await live();
    const earlier = await db.$count(earlierPayment);
    payments = await load('payment_history', await fixture('earlier-payments'), {
      ...naira(10, '55,000.50'),
      stated_rows_USD: '1',
      stated_amount_USD: '100.00',
    });
    const { totals, money } = await open(payments);
    expect(totals!.results.map((one) => [one.name, one.count])).toEqual([
      ['ready', 4],
      ['no_change', 0],
      ['duplicate', 1],
      ['conflict', 2],
      ['held', 3],
      ['rejected', 2],
    ]);
    // Read: everything with a plain amount, whatever happens to it.
    expect(sums(money!.read)).toEqual([
      ['NGN', 10, 5500050n],
      ['USD', 1, 10000n],
    ]);
    expect(money!.stated).toEqual(money!.read);
    expect(
      money!.inFile.map((one) => [one.period, one.currency, one.rows, one.amountMinor]),
    ).toEqual([
      ['2024', 'NGN', 1, 1000000n],
      ['2025', 'NGN', 8, 4000050n],
      ['2025', 'USD', 1, 10000n],
      ['unknown', 'NGN', 1, 500000n],
    ]);
    expect(sums(money!.adding)).toEqual([
      ['NGN', 3, 2800050n],
      ['USD', 1, 10000n],
    ]);
    expect(sums(money!.waiting)).toEqual([['NGN', 7, 2700000n]]);
    expect(money).toMatchObject({
      unreadable: 1,
      waitingRows: 8,
      agrees: false,
      explanation: null,
    });
    expect(await db.$count(earlierPayment)).toBe(earlier);
    expect(await live()).toEqual(before);
  });

  it('shows Membership who the people are and none of the money', async () => {
    const view = await open(payments, 'duplicate', membership.director);
    expect(view.money).toBeNull();
    expect(view.matching).toBeNull();
    expect(view.canExport).toBe(false);
    expect(view.rows[0]!.data).toEqual({
      chapterId: '',
      fullName: 'Efe Testrun',
      email: undefined,
    });
    const text = JSON.stringify(view, (_, one) => (typeof one === 'bigint' ? String(one) : one));
    for (const secret of ['7,000', 'OLD-7', 'R-0007']) expect(text).not.toContain(secret);
    expect(view.rows[0]!.choices).toMatchObject({ newPerson: false, leaveOut: false });
    expect((await decideFile(db, membership.director, view.file.id)).decision).toBe('denied');
    expect((await decideFile(db, finance.director, view.file.id)).decision).toBe('allowed');
  });

  it('needs the person named by Membership, then an explanation that still fits, then approval', async () => {
    const { rows } = await open(payments, 'duplicate');
    const efe = await memberId('MIG-005');
    const who = { row: rows[0]!.id, choice: `same_person:${efe}` };
    await expect(approve(payments)).rejects.toEqual(refused('difference_unexplained'));
    await explain(payments);
    expect((await open(payments)).money!.explanation).toMatchObject({
      reason: 'A good reason for this',
    });
    for (const actor of [finance.director, finance.support, membership.support])
      await expect(decideRow(db, actor, await form(payments, who))).rejects.toEqual(
        refused('not_allowed'),
      );
    await decideRow(db, membership.director, await form(payments, who));
    // The decision changed what stays out, so the old explanation no longer covers it.
    expect((await open(payments)).money!.explanation).toBeNull();
    await expect(approve(payments)).rejects.toEqual(refused('difference_unexplained'));
    await explain(payments);

    const before = await live();
    await approve(payments);
    const { money, totals } = await open(payments);
    expect(sums(money!.added!)).toEqual([
      ['NGN', 1, 1000000n],
      ['NGN', 3, 2500050n],
      ['USD', 1, 10000n],
    ]);
    expect(sums(money!.before)).toEqual([]);
    expect(sums(money!.after!)).toEqual(sums(money!.added!));
    expect(totals!.outcomes!.filter((one) => one.count)).toEqual([
      { name: 'payment_recorded', count: 5 },
      { name: 'left_out', count: 7 },
    ]);
    const kept = await db
      .select()
      .from(earlierPayment)
      .where(sql`${earlierPayment.paidOn} >= '2024-01-01'`)
      .orderBy(earlierPayment.sourceReference);
    expect(kept.map((one) => [one.sourceReference, one.receiptNumber, one.paidOn])).toEqual([
      ['OLD-1', 'R-0001', '2024-01-15'],
      ['OLD-2', 'R-0002', '2025-01-20'],
      ['OLD-3', 'R-0003', '2025-02-05'],
      ['OLD-4', null, '2025-02-06'],
      ['OLD-7', 'R-0007', '2025-03-11'],
    ]);
    // No payment, receipt, invoice or membership came of it.
    expect(await live()).toEqual(before);
    expect(await db.$count(member, and(mine, sql`${member.chapterStatus} <> 'pending'`))).toBe(0);
  });

  it('gives identical results for the same rows, and a later file adds only what is new', async () => {
    const again = (await fixture('later-payments')).trim();
    const first = await load('payment_history', again, naira(5, '41,500.00'));
    const { batch } = await ownerOf(first);
    await check(first, naira(5, '41,500.00'));
    const reports = await db
      .select({ sha: importReport.resultSha256 })
      .from(importReport)
      .where(
        sql`${importReport.checkId} in (select id from import_check where import_id = ${batch.id})`,
      );
    expect(reports).toHaveLength(2);
    expect(new Set(reports.map((one) => one.sha)).size).toBe(1);

    const { totals, money } = await open(first);
    expect(totals!.results.map((one) => one.count)).toEqual([2, 2, 0, 1, 0, 0]);
    expect(sums(money!.already)).toEqual([['NGN', 2, 2200000n]]);
    expect(sums(money!.adding)).toEqual([['NGN', 2, 1300000n]]);
    await explain(first);
    await approve(first);
    const after = await open(first);
    expect(sums(after.money!.before)).toEqual([
      ['NGN', 1, 1000000n],
      ['NGN', 3, 2500050n],
      ['USD', 1, 10000n],
    ]);
    expect(sums(after.money!.after!)).toEqual([
      ['NGN', 1, 1000000n],
      ['NGN', 4, 3000050n],
      ['USD', 1, 10000n],
      ['NGN', 1, 800000n],
    ]);

    // The same file again is refused, and the same rows in another file add nothing.
    await expect(add('payment_history', again)).rejects.toMatchObject({
      code: 'same_file',
      reference: first,
    });
    const rows = again.split('\n');
    const mixed = [rows[0], ...rows.slice(1).reverse()].join('\n');
    const third = await load('payment_history', mixed, naira(5, '41,500.00'));
    const seven = await db.$count(earlierPayment);
    expect((await open(third)).totals!.results[0]!.count).toBe(0);
    await explain(third);
    await approve(third);
    expect(await db.$count(earlierPayment)).toBe(seven);
  });

  it('records verified balances for one day, and shows it all apart from the account', async () => {
    const text = await fixture('opening-balances');
    const reference = await add('opening_balance', text);
    for (const stated of [
      {},
      naira(3, '2,500.00'),
      { ...naira(3, '2,500.00'), fileCurrency: 'NGN' },
      { positiveMeans: 'owes', fileCurrency: 'NGN' },
      { positiveMeans: 'owes', fileCurrency: 'NGN', ...naira(3, 'many') },
    ])
      await expect(check(reference, stated)).rejects.toMatchObject({
        code: expect.stringMatching(/^(columns|totals)_needed$/),
      });
    await check(reference, {
      positiveMeans: 'owes',
      fileCurrency: 'ngn',
      ...naira(3, '2,500.00'),
    });
    expect(sums((await open(reference)).money!.read)).toEqual([['NGN', 3, 250000n]]);
    await explain(reference);
    await approve(reference);
    expect(
      (
        await db
          .select()
          .from(openingBalance)
          .where(eq(openingBalance.asAt, '2026-11-30'))
          .orderBy(openingBalance.amountMinor)
      ).map((one) => [one.amountMinor, one.asAt]),
    ).toEqual([
      [-150000n, '2026-11-30'],
      [0n, '2026-11-30'],
      [400000n, '2026-11-30'],
    ]);

    const bayo = await memberId('MIG-002');
    const records = await getEarlierRecords(db, finance.director, bayo);
    expect(records.payments).toMatchObject([{ sourceReference: 'OLD-3', amountMinor: 600050n }]);
    expect(records.balances).toMatchObject([{ amountMinor: 400000n }]);
    expect(await getAccount(db, finance.director, bayo)).toMatchObject({
      invoices: [],
      payments: [],
      sums: [],
    });
    const found = await listAccounts(db, finance.director, {
      q: 'MIG-002',
      status: 'Settled',
      page: 1,
    });
    expect(found.rows).toMatchObject([{ id: bayo, owedMinor: 0n }]);
    for (const actor of [finance.support, membership.director])
      await expect(getEarlierRecords(db, actor, bayo)).rejects.toEqual(refused('not_allowed'));
  });

  it('compares the January register and never commits it', async () => {
    const on = { fileDate: '2026-12-20' };
    const before = [await live(), await db.$count(earlierPayment)];
    const renewals = await load(
      'interim_renewals',
      await fixture('register-renewals'),
      naira(4, '40,000.00'),
      on,
    );
    await load('interim_payments', await fixture('register-payments'), naira(4, '22,000.00'), on);
    await load('interim_unmatched', await fixture('register-unmatched'), naira(2, '7,500.00'), on);
    const register = await getRegister(db, finance.support);
    expect(register).toMatchObject({
      stale: false,
      receipts: 2,
      notCountedRows: 2,
      openRows: 1,
      differences: [],
      paid: { full: 1, part: 1, none: 2, over: 0 },
      total: {
        due: 4000000n,
        counted: 1600000n,
        outstanding: 2400000n,
        over: 0n,
        notCounted: 600000n,
        open: 150000n,
      },
    });
    expect(JSON.stringify(register, (_, one) => String(one))).not.toMatch(
      /Rehearsal|Dryrun|Throwaway|Example/i,
    );
    await explain(renewals);
    await expect(approve(renewals)).rejects.toEqual(refused('later_step'));
    const { batch } = await ownerOf(renewals);
    await expect(
      db.execute(sql`insert into import_commit (import_id, check_id, reason, approved_by)
        select ${batch.id}, max(id::text)::uuid, 'x', ${finance.director.userId} from import_check where import_id = ${batch.id}`),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining('only as a whole') } });
    expect([await live(), await db.$count(earlierPayment)]).toEqual(before);
    // A new check of the first sheet makes the others out of date.
    await check(renewals, naira(4, '40,000.00'));
    expect((await getRegister(db, finance.support)).stale).toBe(true);
    await expect(getRegister(db, membership.director)).rejects.toEqual(refused('not_allowed'));
  });

  it('asks an imported member for what is still missing, and fills in nothing (MEM-18)', async () => {
    const actor = await as('member');
    const dami = await memberId('MIG-004');
    await db.update(member).set({ userId: actor.userId }).where(eq(member.id, dami));
    const profile = await getOwnProfile(db, actor);
    const missing = profile!.tasks.map((task) => task.field);
    // The old form had a phone number, and nothing else that a profile asks for.
    expect(missing).toEqual(expect.arrayContaining(['biography', 'coachingNiche', 'city']));
    expect(missing).not.toContain('phone');
    const [kept] = await db.select().from(memberProfile).where(eq(memberProfile.memberId, dami));
    expect(kept).toMatchObject({ biography: null, coachingNiche: null, city: null });
  });
});

const tag = () => randomUUID().slice(0, 8).toUpperCase();
/** One known person with one payment that is ready. */
async function ready(more: { rows?: string[]; stated?: object; userId?: string } = {}) {
  const id = tag();
  const [person] = await db
    .insert(member)
    .values({ chapterId: `H-${id}`, fullName: `Person ${id}`, userId: more.userId })
    .returning();
  const text = [
    'Reference,Date,Amount,Currency,Chapter ID',
    `X-${id},01/02/2025,100.00,NGN,H-${id}`,
    ...(more.rows ?? []),
  ].join('\n');
  const reference = await load('payment_history', text, more.stated ?? naira(1, '100.00'));
  return { reference, person: person!, id };
}

describe('protection', () => {
  it('lets nobody else in: every role, and the person who added the file', async () => {
    const { reference } = await ready();
    const view = { reference, list: '', page: 1 } as const;
    for (const role of roles) {
      const actor = await as(role);
      const sees = ['finance_director', 'finance_support'].includes(role);
      const people = ['membership_director', 'membership_support'].includes(role);
      if (sees || people)
        expect((await getImport(db, actor, view, storage))!.whole, role).toBe(sees);
      else
        await expect(getImport(db, actor, view, storage), role).rejects.toEqual(
          refused('not_allowed'),
        );
      if (sees)
        expect(
          (await listImports(db, actor, { q: '', status: '', page: 1 }, 'finance')).total,
        ).toBeGreaterThan(0);
      else {
        await expect(
          listImports(db, actor, { q: '', status: '', page: 1 }, 'finance'),
          role,
        ).rejects.toEqual(refused('not_allowed'));
        await expect(explain(reference, actor), role).rejects.toEqual(refused('not_allowed'));
        await expect(cancelImport(db, actor, await form(reference)), role).rejects.toEqual(
          refused('not_allowed'),
        );
      }
      if (role === 'finance_director') continue;
      await expect(approveImport(db, actor, await form(reference)), role).rejects.toEqual(
        refused('not_allowed'),
      );
      await expect(
        exportImport(db, actor, { reference, reason: 'A good reason' }),
        role,
      ).rejects.toEqual(refused('not_allowed'));
    }
    // Finance works with money files only.
    const list = await load('master_list', `Chapter ID,Name\nH-${tag()},Somebody New`);
    await expect(
      getImport(db, finance.director, { ...view, reference: list }, storage),
    ).rejects.toEqual(refused('not_allowed'));
    await expect(approveImport(db, finance.director, await form(list))).rejects.toEqual(
      refused('not_allowed'),
    );

    const own = await add(
      'payment_history',
      `Reference,Date,Amount,Currency\nX-${tag()},01/02/2025,1,NGN`,
      {},
      finance.director,
    );
    await check(own, naira(1, '1'));
    await explain(own);
    await expect(approve(own)).rejects.toEqual(refused('own_file'));
  });

  it('refuses an old confirmation, an old screen, a closed setting and production', async () => {
    const { reference } = await ready();
    const current = await form(reference);
    const later = { ...finance.director, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    await expect(approveImport(db, later, current)).rejects.toEqual(refused('confirmation_needed'));
    await expect(approveImport(db, finance.director, { ...current, version: '1' })).rejects.toEqual(
      refused('changed'),
    );
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'closed' };
    await expect(approveImport(db, finance.director, current)).rejects.toEqual(refused('closed'));
    await expect(add('payment_history', 'a,b\n1,2')).rejects.toThrow('unavailable');
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open', APP_ENV: 'production' };
    await expect(approveImport(db, finance.director, current)).rejects.toEqual(
      refused('needs_migration'),
    );
    settings.current = { IMPORTS_MODE: 'open', HISTORY_MODE: 'open' };
    await approveImport(db, finance.director, current);
  });

  it('keeps a person from approving their own payments', async () => {
    const { reference, person, id } = await ready({ userId: finance.director.userId });
    await expect(approve(reference)).rejects.toEqual(refused('own_record'));
    expect(await db.$count(earlierPayment, eq(earlierPayment.memberId, person.id))).toBe(0);
    const other = await as('finance_director');
    await approveImport(db, other, await form(reference));
    const [kept] = await db
      .select()
      .from(earlierPayment)
      .where(eq(earlierPayment.sourceReference, `X-${id}`));
    expect(kept!.memberId).toBe(person.id);
  });

  it('is all or nothing when two people approve at once, and when it fails half way', async () => {
    const one = await ready();
    const current = await form(one.reference);
    const others = [finance.director, await as('finance_director')];
    const tried = await Promise.allSettled(
      others.map((actor) => approveImport(db, actor, current)),
    );
    expect(tried.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await db.$count(earlierPayment, eq(earlierPayment.memberId, one.person.id))).toBe(1);

    // Membership points two rows at a person who would then hold the same payment twice.
    const two = await ready({ rows: [], stated: naira(1, '100.00') });
    const name = two.person.fullName;
    const repeated = await load(
      'payment_history',
      [
        'Reference,Date,Amount,Currency,Chapter ID,Name',
        `Y-${two.id},02/02/2025,50.00,NGN,H-${two.id},${name}`,
        `Z-${two.id},02/02/2025,50.00,NGN,,${name}`,
      ].join('\n'),
      naira(2, '100.00'),
    );
    const { rows } = await open(repeated, 'duplicate');
    await decideRow(
      db,
      membership.director,
      await form(repeated, { row: rows[0]!.id, choice: `same_person:${two.person.id}` }),
    );
    const before = await db.$count(earlierPayment);
    await expect(approve(repeated)).rejects.toEqual(refused('same_payment_twice'));
    expect(await db.$count(earlierPayment)).toBe(before);
    expect((await open(repeated)).status).toBe('review');
    expect(
      await db.$count(
        importTotal,
        and(
          eq(importTotal.stage, 'after'),
          sql`${importTotal.checkId} in (select id from import_check where import_id = ${(await ownerOf(repeated)).batch.id})`,
        ),
      ),
    ).toBe(0);
  });

  it('stops when something changed after the check', async () => {
    const { reference, person } = await ready();
    const text = (id: string) =>
      `Reference,Date,Amount,Currency,Chapter ID\n${id},01/02/2025,100.00,NGN,${person.chapterId}`;
    const same = await load('payment_history', text(`W-${tag()}`), naira(1, '100.00'));
    await approve(reference);
    // The other file was checked before this payment was there.
    await expect(approve(same)).rejects.toEqual(refused('out_of_date'));
  });

  it('gives the Finance Director a log that can be added up and names nobody', async () => {
    const { reference, person, id } = await ready({
      rows: ['BAD,01/02/2025,,NGN,'],
      stated: naira(2, '150.00'),
    });
    await explain(reference);
    await expect(exportImport(db, finance.director, { reference, reason: '' })).rejects.toEqual(
      refused('invalid_input'),
    );
    const { body } = await exportImport(db, finance.director, {
      reference,
      reason: 'For the rehearsal',
    });
    expect(body).toContain('Stated by the owner of the file,NGN,2,150.00');
    expect(body).toContain('Read from the file,NGN,1,100.00');
    expect(body).toContain('Rows without a plain amount,,1');
    expect(body).toContain('Agrees,No');
    expect(body).toContain('A good reason for this');
    expect(body).toContain('file,2025,NGN,1,100.00');
    expect(body).not.toContain(person.fullName);
    expect(body).not.toContain(`X-${id}`);
  });

  it('tells Finance, and Membership only when a file has people in it', async () => {
    const { reference } = await ready();
    const { batch } = await ownerOf(reference);
    const told = await db
      .select({ to: notification.recipientUserId })
      .from(notification)
      .where(and(eq(notification.kind, 'import.checked'), eq(notification.targetId, batch.id)));
    const who = told.map((one) => one.to);
    for (const actor of [finance.support, finance.director, membership.director])
      expect(who).toContain(actor.userId);
    expect(who).not.toContain(membership.support.userId);
  });
});

describe('the database itself', () => {
  it('refuses to change or invent an earlier record', async () => {
    const { reference, person } = await ready();
    const { batch } = await ownerOf(reference);
    const [row] = (await open(reference, 'ready')).rows;
    const values = {
      memberId: person.id,
      amountMinor: 1n,
      currency: 'NGN',
      rowId: row!.id,
      sourceReference: `V-${tag()}`,
      paidOn: '2025-01-01',
    };
    const problem = (text: string) =>
      expect.objectContaining({
        cause: expect.objectContaining({ message: expect.stringContaining(text) }),
      });
    // No approval yet, so there is nothing to record.
    await expect(db.insert(earlierPayment).values(values)).rejects.toEqual(
      problem('approved file'),
    );
    await approve(reference);
    await expect(db.insert(earlierPayment).values(values)).rejects.toEqual(
      problem('approved file'),
    );
    for (const table of [earlierPayment, importTotal, importExplanation])
      await expect(db.update(table).set({ currency: 'USD' } as never)).rejects.toThrow();
    await expect(db.delete(earlierPayment)).rejects.toThrow();
    await expect(
      db.insert(importExplanation).values({
        checkId: (
          await db.execute<{ id: string }>(
            sql`select id from import_check where import_id = ${batch.id}`,
          )
        ).rows[0]!.id,
        difference: 'a'.repeat(64),
        reason: 'late',
        explainedBy: finance.support.userId,
      }),
    ).rejects.toEqual(problem('newest check'));
  });

  it('keeps files with money apart from files with people', async () => {
    const text = `Chapter ID,Name\nH-${tag()},Somebody New`;
    const list = await add('master_list', text);
    const { batch } = await ownerOf(list);
    await expect(
      db.insert(importBatch).values({
        ...batch,
        id: undefined,
        reference: `T-${tag()}`,
        source: 'payment_history',
      }),
    ).rejects.toThrow();
  });

  it('writes who did what, without names or amounts', async () => {
    const { reference, person } = await ready({ stated: naira(1, '99.00') });
    await explain(reference);
    const { batch } = await ownerOf(reference);
    const events = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, 'import'), eq(auditEvent.targetId, batch.id)));
    expect(events.map((one) => one.action).sort()).toEqual([
      'import.checked',
      'import.columns_matched',
      'import.difference_explained',
      'import.started',
    ]);
    expect(JSON.stringify(events, (_, one) => String(one))).not.toContain(person.fullName);
  });
});

it('recognises the headings of every invented file', async () => {
  for (const [name, source, needed] of [
    ['earlier-payments', 'payment_history', ['sourceReference', 'paidOn', 'amount', 'currency']],
    ['opening-balances', 'opening_balance', ['amount', 'chapterId']],
    ['old-forms', 'historic_form', ['fullName', 'phone', 'credential']],
  ] as const) {
    const headings = (await fixture(name)).split('\n')[0]!.split(',');
    for (const field of needed)
      expect(guessColumn(importFields[source][field]!, headings), `${name} ${field}`).not.toBe('');
  }
});
