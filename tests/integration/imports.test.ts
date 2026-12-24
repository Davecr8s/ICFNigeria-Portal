import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approveImport,
  cancelImport,
  createImportRun,
  decideRow,
  exportImport,
  getImport,
  listImports,
  matchColumns,
  startImport,
  type RowList,
} from '@/modules/membership';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  affiliationClaim,
  auditEvent,
  chapterStatusChange,
  globalStatusCheck,
  importBatch,
  importCommit,
  importRow,
  importRowOutcome,
  invoice,
  member,
  membershipTerm,
  notification,
  storedFile,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { keepHouse } from '@/worker/housekeeping';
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
let director: Actor;
let support: Actor;
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-imports-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
});
beforeEach(async () => {
  settings.current = { IMPORTS_MODE: 'open' };
  [director, support] = await Promise.all([as('membership_director'), as('membership_support')]);
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

/** Different for each call, so that tests never share a person. */
const tag = () => randomUUID().slice(0, 8).toUpperCase();
const csv = (...rows: (readonly string[])[]) => rows.map((row) => row.join(',')).join('\n');

async function upload(text: string, actor = support) {
  const result = await receiveUpload(
    db,
    actor,
    { kind: 'import_source', name: 'list.csv', bytes: new TextEncoder().encode(text) },
    storage,
  );
  if (!result.ok) throw new Error(result.problem);
  await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(result);
  return result.fileId;
}
type Source = 'master_list' | 'global_report';
const start = async (source: Source, text: string, more: object = {}, actor = support) =>
  startImport(db, actor, {
    file: await upload(text, actor),
    source,
    versionLabel: 'Test version',
    fileDate: '2026-11-01',
    ...more,
  });
const open = async (reference: string, list: RowList | '' = '', actor = director) =>
  (await getImport(db, actor, { reference, list, page: 1 }, storage))!;
const form = async (reference: string, more: object = {}) => ({
  reference,
  version: (await open(reference)).version,
  reason: 'A good reason',
  ...more,
});
const idOf = async (reference: string) =>
  (await db.select().from(importBatch).where(eq(importBatch.reference, reference)))[0]!.id;
const check = async (reference: string) =>
  createImportRun(db, storage)({ importId: await idOf(reference) });
const masterColumns = {
  column_chapterId: 'Chapter ID',
  column_fullName: 'Name',
  column_email: 'Email',
  column_globalId: 'Global ID',
};
const reportColumns = {
  column_globalId: 'Global ID',
  column_fullName: 'Name',
  column_email: 'Email',
  column_expiresOn: 'Expires',
  dateFormat: 'dmy',
};
const heads = {
  master_list: ['Chapter ID', 'Name', 'Email', 'Global ID', 'Secret notes'],
  global_report: ['Global ID', 'Name', 'Email', 'Expires', 'Other'],
};
/** Uploads, matches the columns and runs the check. */
async function checked(source: Source, rows: string[][], more: object = {}, actor = support) {
  const text = csv(heads[source], ...rows.map((row) => [...row, 'private words']));
  const reference = await start(source, text, more, actor);
  const columns = source === 'master_list' ? masterColumns : reportColumns;
  await matchColumns(db, actor, await form(reference, columns), storage);
  expect(await check(reference)).toBe('checked');
  return reference;
}
const results = async (reference: string) =>
  (
    await db
      .select({ row: importRow })
      .from(importRow)
      .innerJoin(importBatch, eq(importBatch.reference, reference))
      .where(
        sql`${importRow.checkId} = (select id from import_check c where c.import_id = ${importBatch.id} order by c.number desc limit 1)`,
      )
      .orderBy(importRow.rowNumber)
  ).map(({ row }) => row);
const approve = async (reference: string, actor = director) =>
  approveImport(db, actor, await form(reference));
const memberBy = async (chapterId: string) =>
  (await db.select().from(member).where(eq(member.chapterId, chapterId)))[0];
async function newMember(more: Partial<typeof member.$inferInsert> = {}, globalId?: string) {
  const [row] = await db
    .insert(member)
    .values({ fullName: `Person ${tag()}`, ...more })
    .returning();
  await db
    .insert(chapterStatusChange)
    .values({ memberId: row!.id, toStatus: 'pending', reason: 'test' });
  if (globalId)
    await db.insert(verifiedGlobalId).values({
      memberId: row!.id,
      globalId,
      evidence: 'test',
      verifiedBy: director.userId,
    });
  // Read again: the status change above also touches the record.
  return (await db.select().from(member).where(eq(member.id, row!.id)))[0]!;
}
/** Every member record and what hangs from it, to show that nothing moved. */
const snapshot = async () =>
  JSON.stringify(
    await Promise.all(
      [
        member,
        chapterStatusChange,
        affiliationClaim,
        verifiedGlobalId,
        globalStatusCheck,
        invoice,
        membershipTerm,
      ].map((table) =>
        db
          .select()
          .from(table)
          .orderBy(sql`1`),
      ),
    ),
    (_, value) => (typeof value === 'bigint' ? String(value) : value),
  );
const refused = (code: string) => expect.objectContaining({ code });

describe('a Master List', () => {
  it('sorts every kind of row, changes nothing before approval, and then adds only what is clear', async () => {
    const [a, b, c, d, e] = [tag(), tag(), tag(), tag(), tag()];
    const known = await newMember({
      chapterId: `T-${a}`,
      fullName: `Known ${a}`,
      contactEmail: `${a}@example.test`,
    });
    const other = await newMember({ chapterId: `T-${b}`, fullName: `Other ${b}` });
    const twin = await newMember({ chapterId: `T-${c}`, fullName: `Twin ${c}` });
    const before = await snapshot();
    const reference = await checked('master_list', [
      [`T-${a}`, `Known ${a}`, `${a}@example.test`, ''],
      [`T-${b}`, `Changed ${b}`, 'new@example.test', ''],
      [`T-${d}`, `Twin ${c}`, '', ''],
      [`T-${e}`, `New ${e}`, `NEW-${e}@example.test`, `g-${e}`],
      ['', `Nobody ${e}`, '', ''],
      [`T-R${e}`, 'First copy', '', ''],
      [`t-r${e}`, 'Second copy', '', ''],
      [`T-X${e}`, '', '', ''],
    ]);
    expect(
      (await results(reference)).map((row) => [row.rowNumber, row.result, ...row.reasons]),
    ).toEqual([
      [2, 'no_change'],
      [3, 'conflict', 'name_differs', 'email_differs'],
      [4, 'duplicate', 'may_be_known'],
      [5, 'ready', 'new_person'],
      [6, 'held', 'no_chapter_id'],
      [7, 'rejected', 'repeated_chapter_id'],
      [8, 'rejected', 'repeated_chapter_id'],
      [9, 'rejected', 'no_name'],
    ]);
    expect(JSON.stringify(await results(reference))).not.toContain('private words');
    expect(await snapshot()).toBe(before);

    await approve(reference);
    const { totals, status, approval } = await open(reference);
    expect(status).toBe('committed');
    expect(approval).toMatchObject({ reason: 'A good reason' });
    expect(Object.fromEntries(totals!.outcomes!.map((one) => [one.name, one.count]))).toEqual({
      member_created: 1,
      chapter_id_added: 0,
      global_id_linked: 0,
      status_recorded: 0,
      no_change: 1,
      left_out: 6,
    });
    expect(totals!.rows).toBe(8);

    const added = (await memberBy(`T-${e}`))!;
    expect(added).toMatchObject({
      fullName: `New ${e}`,
      contactEmail: `new-${e.toLowerCase()}@example.test`,
      chapterStatus: 'pending',
      userId: null,
    });
    // The Global ID in the list is only a claim, and nothing else was given.
    expect(
      await db.select().from(affiliationClaim).where(eq(affiliationClaim.memberId, added.id)),
    ).toMatchObject([{ globalId: `G-${e}`, submittedBy: null }]);
    expect(await db.$count(verifiedGlobalId, eq(verifiedGlobalId.memberId, added.id))).toBe(0);
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, added.id))).toBe(0);
    expect(await db.$count(invoice, eq(invoice.memberId, added.id))).toBe(0);
    for (const one of [known, other, twin]) expect(await memberBy(one.chapterId!)).toEqual(one);
  });

  it('changes nothing when the same people are imported again, and refuses the same file', async () => {
    const rows = Array.from({ length: 3 }, () => [
      `T-${tag()}`,
      `Person ${tag()}`,
      '',
      `G${tag()}`,
    ]);
    const first = await checked('master_list', rows);
    await approve(first);
    const after = await snapshot();
    await expect(checked('master_list', rows)).rejects.toMatchObject({
      code: 'same_file',
      reference: first,
    });
    // The second copy is not kept.
    const [copy] = await db
      .select()
      .from(storedFile)
      .where(eq(storedFile.uploadedBy, support.userId))
      .orderBy(sql`created_at desc`)
      .limit(1);
    expect(copy!.removedAt).not.toBeNull();

    const again = await checked('master_list', [...rows].reverse());
    expect((await results(again)).map((row) => row.result)).toEqual([
      'no_change',
      'no_change',
      'no_change',
    ]);
    await approve(again);
    expect(await snapshot()).toBe(after);
  });

  it('adds a Chapter ID to a known person only when the Director says who it is', async () => {
    const id = tag();
    const name = `Pending ${id}`;
    const pending = await newMember({ fullName: name });
    const reference = await checked('master_list', [
      [`T-${id}`, name, '', ''],
      [`T-Z${id}`, name, '', ''],
    ]);
    const { rows } = await open(reference, 'duplicate');
    expect(rows[0]).toMatchObject({
      candidates: [{ memberId: pending.id, reasons: ['name'], confidence: 'low' }],
      choices: { samePerson: [pending.id], newPerson: true, leaveOut: true },
    });
    const say = async (row: number, choice: string, actor = director) =>
      decideRow(db, actor, await form(reference, { row: rows[row]!.id, choice }));
    // Support may only leave a row out.
    for (const choice of ['new_person', `same_person:${pending.id}`])
      await expect(say(0, choice, support)).rejects.toEqual(refused('not_allowed'));
    await say(1, 'leave_out', support);
    await expect(say(0, `same_person:${randomUUID()}`)).rejects.toEqual(refused('not_possible'));
    await expect(say(0, 'same_person')).rejects.toEqual(refused('invalid_input'));
    await say(0, `same_person:${pending.id}`);
    await say(1, `same_person:${pending.id}`);
    const before = await snapshot();
    await expect(approve(reference)).rejects.toEqual(refused('same_member_twice'));
    expect(await snapshot()).toBe(before);
    expect(await db.$count(importCommit, eq(importCommit.importId, await idOf(reference)))).toBe(0);
    await say(1, 'new_person');
    await approve(reference);
    expect(await memberBy(`T-${id}`)).toMatchObject({ id: pending.id, chapterStatus: 'pending' });
    expect((await memberBy(`T-Z${id}`))!.id).not.toBe(pending.id);
  });

  it('cannot be committed in production before the authorised migration', async () => {
    const reference = await checked('master_list', [[`T-${tag()}`, `Person ${tag()}`, '', '']]);
    settings.current = { IMPORTS_MODE: 'open', APP_ENV: 'production' };
    await expect(approve(reference)).rejects.toEqual(refused('needs_migration'));
    expect((await open(reference)).status).toBe('review');
  });
});

describe('an ICF Global report', () => {
  const findings = (memberId: string) =>
    db
      .select()
      .from(globalStatusCheck)
      .where(eq(globalStatusCheck.memberId, memberId))
      .orderBy(globalStatusCheck.recordedAt);

  it('records valid, expired and unclear, and never touches membership or billing', async () => {
    const ids = [tag(), tag(), tag()];
    const people = await Promise.all(
      ids.map((id) => newMember({ chapterId: `T-${id}`, fullName: `Known ${id}` }, `G${id}`)),
    );
    const stranger = tag();
    const reference = await checked('global_report', [
      [`G${ids[0]}`, `Known ${ids[0]}`, '', '31/03/2027'],
      [`g${ids[1]}`, `Known ${ids[1]}`, '', '31/10/2026'],
      [`G${ids[2]}`, `Known ${ids[2]}`, '', ''],
      [`G${stranger}`, `Stranger ${stranger}`, '', '31/03/2027'],
    ]);
    const { totals } = await open(reference);
    expect(totals).toMatchObject({ rows: 4, withoutChapterMembership: 2 });
    expect(totals!.missingFromReport).toBeGreaterThanOrEqual(0);
    expect((await open(reference, 'no_chapter_membership')).rows.map((row) => row.number)).toEqual([
      2, 5,
    ]);
    const billing = async () => JSON.stringify(await db.$count(invoice));
    const before = await billing();
    await approve(reference);
    const status = async (at: number) => (await findings(people[at]!.id))[0];
    expect(await status(0)).toMatchObject({
      status: 'valid',
      validUntil: '2027-03-31',
      reportDate: '2026-11-01',
      recordedBy: director.userId,
    });
    expect(await status(1)).toMatchObject({ status: 'expired', validUntil: '2026-10-31' });
    expect(await status(2)).toMatchObject({ status: 'unclear', validUntil: null });
    for (const one of people) expect(await memberBy(one.chapterId!)).toEqual(one);
    expect(await billing()).toBe(before);
    // A stranger stays in the holding area: whether they get a record is not decided (D06).
    expect(await db.$count(member, eq(member.fullName, `Stranger ${stranger}`))).toBe(0);
  });

  it('shows a changed date for review, ignores an older report and repeats nothing', async () => {
    const id = tag();
    const one = await newMember({ fullName: `Known ${id}` }, `G${id}`);
    const report = async (expires: string, fileDate: string, extra = tag()) =>
      checked(
        'global_report',
        [
          [`G${id}`, `Known ${id}`, '', expires],
          [`G${extra}`, `Filler ${extra}`, '', ''],
        ],
        { fileDate },
      );
    const first = await report('31/03/2027', '2026-10-01');
    await approve(first);
    const changed = await report('31/03/2028', '2026-11-01');
    expect((await results(changed))[0]).toMatchObject({
      result: 'ready',
      reasons: ['date_changed'],
    });
    expect(await findings(one.id)).toHaveLength(1);
    await approve(changed);
    const same = await report('31/03/2028', '2026-11-15');
    expect((await results(same))[0]).toMatchObject({ result: 'no_change', reasons: [] });
    const older = await report('31/01/2026', '2026-09-01');
    expect((await results(older))[0]).toMatchObject({
      result: 'no_change',
      reasons: ['newer_known'],
    });
    await approve(older);
    expect((await findings(one.id)).map((row) => row.validUntil)).toEqual([
      '2027-03-31',
      '2028-03-31',
    ]);
  });

  it('links a Global ID only after a decision, and keeps who said so and why', async () => {
    const id = tag();
    const one = await newMember({ fullName: `Claimed ${id}`, chapterId: `T-${id}` });
    await db.insert(affiliationClaim).values({ memberId: one.id, globalId: `G${id}` });
    const undecided = await checked('global_report', [
      [`G${id}`, `Claimed ${id}`, '', '31/03/2027'],
    ]);
    await approve(undecided);
    expect(await db.$count(verifiedGlobalId, eq(verifiedGlobalId.memberId, one.id))).toBe(0);

    const reference = await checked('global_report', [
      [`G${id}`, `Claimed ${id}`, 'x@example.test', '31/03/2027'],
    ]);
    const [row] = (await open(reference, 'duplicate')).rows;
    expect(row!.candidates).toMatchObject([
      { memberId: one.id, reasons: ['claimed_global_id', 'name'], confidence: 'high' },
    ]);
    await decideRow(
      db,
      director,
      await form(reference, {
        row: row!.id,
        choice: `same_person:${one.id}`,
        reason: 'Certificate seen',
      }),
    );
    await approve(reference);
    const [linked] = await db
      .select()
      .from(verifiedGlobalId)
      .where(eq(verifiedGlobalId.memberId, one.id));
    expect(linked).toMatchObject({
      globalId: `G${id}`,
      verifiedBy: director.userId,
      evidence: `ICF Global report ${reference}, row 2. Certificate seen`,
    });
    expect((await findings(one.id))[0]).toMatchObject({ status: 'valid' });
    expect((await memberBy(`T-${id}`))!.id).toBe(one.id);
  });

  it('holds back a different name until the Director confirms it', async () => {
    const id = tag();
    const one = await newMember({ fullName: `Before ${id}` }, `G${id}`);
    const reference = await checked('global_report', [
      [`G${id}`, 'After Marriage', '', '31/03/2027'],
    ]);
    const [row] = (await open(reference, 'conflict')).rows;
    expect(row).toMatchObject({ reasons: ['name_differs'], choices: { samePerson: [one.id] } });
    await decideRow(
      db,
      director,
      await form(reference, { row: row!.id, choice: `same_person:${one.id}` }),
    );
    await approve(reference);
    expect(await findings(one.id)).toHaveLength(1);
    const [now] = await db.select().from(member).where(eq(member.id, one.id));
    expect(now!.fullName).toBe(`Before ${id}`);
  });
});

describe('approval', () => {
  it('never comes from the person who uploaded the file, in the portal or the database', async () => {
    const rows = [[`T-${tag()}`, `Person ${tag()}`, '', '']];
    const reference = await checked('master_list', rows, {}, director);
    await expect(approve(reference)).rejects.toEqual(refused('own_file'));
    const { id } = (
      await db.select().from(importBatch).where(eq(importBatch.reference, reference))
    )[0]!;
    await expect(
      db.execute(sql`insert into import_commit (import_id, check_id, reason, approved_by)
        select ${id}::uuid, c.id, 'x', ${director.userId} from import_check c where c.import_id = ${id}::uuid`),
    ).rejects.toMatchObject({ cause: { message: 'a person cannot approve a file they uploaded' } });
    await expect(
      db.update(importBatch).set({ status: 'committed' }).where(eq(importBatch.id, id)),
    ).rejects.toMatchObject({
      cause: { message: 'an import needs an approval before it is committed' },
    });
    await approve(reference, await as('membership_director'));
    expect((await open(reference)).status).toBe('committed');
  });

  it('needs a recent confirmation, a reason and the version on screen', async () => {
    const reference = await checked('master_list', [[`T-${tag()}`, `Person ${tag()}`, '', '']]);
    const input = await form(reference);
    const late = { ...director, confirmedAt: new Date(Date.now() - 11 * 60_000) };
    await expect(approveImport(db, late, input)).rejects.toEqual(refused('confirmation_needed'));
    await expect(approveImport(db, director, { ...input, reason: ' ' })).rejects.toEqual(
      refused('invalid_input'),
    );
    await expect(approveImport(db, director, { ...input, version: '1' })).rejects.toEqual(
      refused('changed'),
    );
  });

  it('happens once when two Directors approve at the same moment', async () => {
    const id = tag();
    const reference = await checked('master_list', [[`T-${id}`, `Person ${id}`, '', '']]);
    const second = await as('membership_director');
    const input = await form(reference);
    const answers = await Promise.allSettled(
      [director, second, director].map((actor) => approveImport(db, actor, input)),
    );
    expect(answers.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(await db.$count(member, eq(member.chapterId, `T-${id}`))).toBe(1);
  });

  it('gives one ID to one person when two files are approved together', async () => {
    const id = tag();
    const make = (extra: string) =>
      checked('master_list', [
        [`T-${id}`, `Person ${id}`, '', ''],
        [`T-${extra}`, `Extra ${extra}`, '', ''],
      ]);
    const [first, second] = [await make(tag()), await make(tag())];
    const answers = await Promise.allSettled([approve(first), approve(second)]);
    expect(answers.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(answers.find((answer) => answer.status === 'rejected')).toMatchObject({
      reason: { code: 'out_of_date' },
    });
    expect(await db.$count(member, eq(member.chapterId, `T-${id}`))).toBe(1);
  });

  it('stops when a record has changed since the check, until it is checked again', async () => {
    const id = tag();
    const reference = await checked('master_list', [[`T-${id}`, `Person ${id}`, '', '']]);
    await newMember({ fullName: `Person ${id}` });
    await expect(approve(reference)).rejects.toEqual(refused('out_of_date'));
    expect(await memberBy(`T-${id}`)).toBeUndefined();
    await matchColumns(db, support, await form(reference, masterColumns), storage);
    await check(reference);
    expect((await results(reference))[0]!.result).toBe('duplicate');
  });

  it("leaves out the approver's own record", async () => {
    const id = tag();
    const own = await newMember({ fullName: `Self ${id}`, userId: director.userId });
    const another = await as('membership_director');
    await db.insert(verifiedGlobalId).values({
      memberId: own.id,
      globalId: `G${id}`,
      evidence: 'test',
      verifiedBy: another.userId,
    });
    const reference = await checked('global_report', [[`G${id}`, `Self ${id}`, '', '31/03/2027']]);
    await approve(reference);
    const [row] = await results(reference);
    expect(
      (await db.select().from(importRowOutcome).where(eq(importRowOutcome.rowId, row!.id)))[0],
    ).toMatchObject({ outcome: 'left_out', why: 'own_record' });
    expect(await db.$count(globalStatusCheck, eq(globalStatusCheck.memberId, own.id))).toBe(0);
  });
});

describe('files and steps', () => {
  it('runs a check once, however often the job repeats, and starts a lost one again', async () => {
    const reference = await start(
      'master_list',
      csv(heads.master_list, [`T-${tag()}`, 'Ada', '', '', '']),
    );
    await matchColumns(db, support, await form(reference, masterColumns), storage);
    const answers = await Promise.all([check(reference), check(reference)]);
    expect(answers.sort()).toEqual(['checked', 'nothing_to_check']);
    expect(await results(reference)).toHaveLength(1);
    const notices = await db
      .select()
      .from(notification)
      .where(
        and(
          eq(notification.targetId, await idOf(reference)),
          eq(notification.kind, 'import.checked'),
        ),
      );
    const told = notices.map((row) => row.recipientUserId);
    expect(told).toEqual(expect.arrayContaining([support.userId, director.userId]));
    expect(new Set(told).size).toBe(told.length);

    const lost = await start(
      'master_list',
      csv(heads.master_list, [`T-${tag()}`, 'Ada', '', '', '']),
    );
    await matchColumns(db, support, await form(lost, masterColumns), storage);
    const id = await idOf(lost);
    await db.execute(sql`update pgboss.job set state = 'completed', completed_on = now()
      where name = 'import.run' and data->>'importId' = ${id}`);
    await db
      .update(importBatch)
      .set({ updatedAt: new Date(Date.now() - 120_000) })
      .where(eq(importBatch.id, id));
    await keepHouse(db, { email: false, files: false });
    const { rows } = await db.execute(sql`select 1 from pgboss.job
      where name = 'import.run' and state = 'created' and data->>'importId' = ${id}`);
    expect(rows).toHaveLength(1);
  });

  it('refuses a file that is not a table, and lets the person cancel it', async () => {
    const reference = await start('master_list', 'Name,Name\nAda,1');
    expect((await open(reference)).unreadable).toBe('repeated_heading');
    await expect(
      matchColumns(db, support, await form(reference, masterColumns), storage),
    ).rejects.toEqual(refused('unreadable_file'));
    await cancelImport(db, support, await form(reference));
    const item = await open(reference);
    expect(item.status).toBe('cancelled');
    expect(item.file.removedAt).not.toBeNull();
    for (const step of [
      async () => cancelImport(db, support, await form(reference)),
      async () => matchColumns(db, support, await form(reference, masterColumns), storage),
      () => approve(reference),
    ])
      await expect(step()).rejects.toEqual(refused('not_open'));
  });

  it('refuses programs, other formats and text that is not UTF-8', async () => {
    const send = (bytes: Uint8Array, name = 'list.csv') =>
      receiveUpload(db, support, { kind: 'import_source', name, bytes }, storage);
    const wrong = { ok: false, problem: 'wrong_type' };
    expect(await send(new TextEncoder().encode('MZ\u0000\u0001'))).toEqual(wrong);
    expect(await send(new TextEncoder().encode('%PDF-1.7'))).toEqual(wrong);
    expect(await send(new Uint8Array([0x4e, 0x61, 0xef, 0x0a, 0x41]))).toEqual(wrong);
    expect(await send(new TextEncoder().encode('Name\nAda'), 'list.xlsx')).toEqual(wrong);
    expect(await send(new TextEncoder().encode('x'.repeat(5 * 1024 * 1024 + 1)))).toEqual({
      ok: false,
      problem: 'too_large',
    });
  });

  it('needs its columns, an order for dates and a real past date', async () => {
    const text = csv(heads.global_report, [`G${tag()}`, 'Ada', '', '01/02/2027', '']);
    await expect(start('global_report', text, { fileDate: '2999-01-01' })).rejects.toEqual(
      refused('future_date'),
    );
    const reference = await start('global_report', text);
    for (const columns of [
      { ...reportColumns, dateFormat: undefined },
      { ...reportColumns, column_globalId: '' },
      { ...reportColumns, column_globalId: 'Not there' },
      { ...reportColumns, column_globalId: 'Name' },
    ])
      await expect(
        matchColumns(db, support, await form(reference, columns), storage),
        JSON.stringify(columns),
      ).rejects.toEqual(refused('columns_needed'));
  });

  it("cannot start from someone else's file, twice from one file, or while closed", async () => {
    const file = await upload(csv(heads.master_list, [tag(), 'Ada', '', '', '']));
    const input = { file, source: 'master_list', versionLabel: 'v', fileDate: '2026-11-01' };
    await expect(startImport(db, director, input)).rejects.toEqual(refused('invalid_file'));
    await startImport(db, support, input);
    await expect(startImport(db, support, input)).rejects.toEqual(refused('invalid_file'));
    settings.current = { IMPORTS_MODE: 'closed' };
    await expect(startImport(db, support, input)).rejects.toEqual(refused('closed'));
    await expect(upload('a\n1')).rejects.toThrow('unavailable');
  });

  it('is open to the approver only once it belongs to an import', async () => {
    const reference = await checked('master_list', [[`T-${tag()}`, 'Ada', '', '']]);
    const { file } = await open(reference);
    for (const role of roles)
      expect((await decideFile(db, actorWith([role]), file.id)).decision, role).toBe(
        role === 'membership_director' ? 'allowed' : 'denied',
      );
    expect((await decideFile(db, support, file.id)).decision).toBe('denied');
  });
});

it('is closed to every other role and to a session without two-step verification', async () => {
  const reference = await checked('master_list', [[`T-${tag()}`, `Person ${tag()}`, '', '']]);
  const input = await form(reference, { row: randomUUID(), choice: 'leave_out' });
  const prepare = ['membership_director', 'membership_support'];
  const commands = {
    start: [startImport, prepare],
    columns: [matchColumns, prepare],
    row: [decideRow, prepare],
    cancel: [cancelImport, prepare],
    approve: [approveImport, ['membership_director']],
    export: [exportImport, ['membership_director']],
  } as const;
  for (const [name, [command, may]] of Object.entries(commands))
    for (const role of roles) {
      if ((may as readonly string[]).includes(role)) {
        const weak = actorWith([role], { mfaVerified: false });
        await expect(command(db, weak, input), `${role} ${name}`).rejects.toEqual(
          refused('not_allowed'),
        );
      } else
        await expect(command(db, actorWith([role]), input), `${role} ${name}`).rejects.toEqual(
          refused('not_allowed'),
        );
    }
  for (const role of roles.filter((one) => !prepare.includes(one))) {
    const actor = actorWith([role]);
    await expect(listImports(db, actor, { q: '', status: '', page: 1 }), role).rejects.toEqual(
      refused('not_allowed'),
    );
    await expect(open(reference, '', actor), role).rejects.toEqual(refused('not_allowed'));
  }
  expect(
    (await listImports(db, support, { q: reference, status: 'In review', page: 1 })).total,
  ).toBe(1);
  expect((await listImports(db, support, { q: '%', status: '', page: 1 })).total).toBe(0);
});

it('exports the columns and the log, without names or emails, and records the download', async () => {
  const id = tag();
  await newMember({ fullName: `Twin ${id}` });
  const reference = await checked('master_list', [
    [`T-${id}`, `Zed ${id}`, `zed-${id}@example.test`, ''],
    [`T-A${id}`, `Twin ${id}`, '', ''],
  ]);
  const [row] = (await open(reference, 'duplicate')).rows;
  await decideRow(
    db,
    support,
    await form(reference, { row: row!.id, choice: 'leave_out', reason: '=HYPERLINK("x")' }),
  );
  await approve(reference);
  const input = { reference, reason: 'For the handover' };
  await expect(exportImport(db, { ...director, confirmedAt: null }, input)).rejects.toEqual(
    refused('confirmation_needed'),
  );
  const { name, body } = await exportImport(db, director, input);
  expect(name).toBe(`${reference}.csv`);
  for (const text of [
    'Chapter ID,Chapter ID',
    'Ignored,Secret notes',
    `2,ready,new_person,,,,,member_created,,T-${id}`,
    `"'=HYPERLINK(""x"")",left_out,decided,`,
    'Approval reason,A good reason',
  ])
    expect(body).toContain(text);
  for (const secret of [`Zed ${id}`, `Twin ${id}`, 'zed-', 'private words'])
    expect(body).not.toContain(secret);
  const [event] = await db
    .select()
    .from(auditEvent)
    .where(and(eq(auditEvent.action, 'export.created'), eq(auditEvent.actorId, director.userId)));
  expect(event).toMatchObject({
    targetId: 'import_log',
    reason: 'For the handover',
    metadata: { import: reference, rows: 2 },
  });
});

it('checks and commits the largest file in reasonable time', async () => {
  const id = tag();
  const rows = Array.from({ length: 5000 }, (_, at) => [
    `T-${id}-${at}`,
    `Person ${id}x${at}`,
    '',
    '',
  ]);
  const begun = Date.now();
  const reference = await checked('master_list', rows);
  expect(Date.now() - begun).toBeLessThan(30_000);
  expect((await open(reference)).totals).toMatchObject({ rows: 5000 });
  await cancelImport(db, support, await form(reference));
}, 60_000);
