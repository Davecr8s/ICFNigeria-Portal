import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getInbox } from '@/modules/notifications';
import { getDatabase, type Transaction } from '@/platform/database/client';
import { auditEvent, notification, rateLimit, storedFile, user } from '@/platform/database/schema';
import { decideFile, readFileFor } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import { fileKinds, type FileKind } from '@/platform/files/kinds';
import { createFileErase, filesPastPeriod, keepDays, removeFile } from '@/platform/files/retention';
import { createScanner } from '@/platform/files/scanner';
import { quarantineKey, receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { createSampleAccounts, createSampleRecords } from '../../scripts/sample-data';
import { actorWith } from '../actor';
import { jpg, pdf, png, program, testVirus } from '../sample-files';
import { createPerson } from './people';

const db = getDatabase();
let folder: string;
let storage: PrivateStorage;
let check: ReturnType<typeof createFileCheck>;
const scanner = createScanner({ SCAN_MODE: 'local' });

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-files-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  check = createFileCheck(db, storage, scanner);
  await createSampleAccounts(db, 'not-a-usable-hash');
  await createSampleRecords(db);
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const newActor = async (role: Role) =>
  actorWith([role], { userId: (await createPerson(role)).id, sessionId: randomUUID() });
const row = async (id: string) =>
  (await db.select().from(storedFile).where(eq(storedFile.id, id)))[0]!;
const send = (actor: Actor, kind: FileKind, name: string, bytes: Uint8Array) =>
  receiveUpload(db, actor, { kind, name, bytes }, storage);
async function added(actor: Actor, kind: FileKind, name: string, bytes: Uint8Array) {
  const result = await send(actor, kind, name, bytes);
  if (!result.ok) throw new Error(result.problem);
  return result.fileId;
}
const jobsFor = async (fileId: string, queue = 'file.check') =>
  (
    await db.execute<{ data: object }>(
      sql`select data from pgboss.job where name = ${queue} and data->>'fileId' = ${fileId}`,
    )
  ).rows;

describe('adding a file', () => {
  it('is closed to every role that may not add that kind', async () => {
    const may: Record<FileKind, Role[]> = {
      credential: ['applicant', 'member', 'membership_director', 'membership_support'],
      headshot: ['applicant', 'member'],
      minutes: ['secretary'],
      finance_evidence: ['finance_director', 'finance_support'],
      receipt: [],
      certificate: [],
      import_source: ['membership_director', 'membership_support'],
      history_source: ['finance_director', 'finance_support'],
      bank_statement: ['finance_director', 'finance_support'],
      event_image: ['education_director', 'education_team'],
      payout_report: ['finance_director'],
      attendance_report: ['education_director', 'education_team'],
      certificate_signature: ['education_director', 'education_team'],
      credit_evidence: ['education_director'],
      handover_evidence: ['president', 'membership_director', 'secretary'],
      member_resource: ['membership_director', 'membership_support'],
      website_picture: ['it_admin'],
    };
    for (const kind of fileKinds)
      for (const role of roles) {
        if (may[kind].includes(role)) continue;
        expect(await send(actorWith([role]), kind, 'a.pdf', pdf()), `${role} ${kind}`).toEqual({
          ok: false,
          problem: 'not_allowed',
        });
      }
  });

  it('refuses disguised, empty and oversized files before storing anything', async () => {
    const actor = await newActor('member');
    const before = await readdir(folder);
    const problems = [
      ['credential', 'cv.pdf', program, 'wrong_type'],
      ['credential', 'cv.exe', program, 'wrong_type'],
      ['credential', 'cv.pdf.exe', pdf(), 'wrong_type'],
      ['credential', 'cv.pdf', await png(), 'wrong_type'],
      ['headshot', 'me.pdf', pdf(), 'wrong_type'],
      ['credential', 'cv.pdf', new Uint8Array(), 'empty'],
      ['credential', 'cv.pdf', new Uint8Array(10 * 1024 * 1024 + 1), 'too_large'],
      ['headshot', 'me.jpg', new Uint8Array(5 * 1024 * 1024 + 1), 'too_large'],
    ] as const;
    for (const [kind, name, bytes, problem] of problems)
      expect(await send(actor, kind, name, bytes), name).toEqual({ ok: false, problem });
    expect(await readdir(folder)).toEqual(before);
    expect(
      await db.select().from(storedFile).where(eq(storedFile.uploadedBy, actor.userId)),
    ).toEqual([]);
  });

  it('stops after thirty in an hour', async () => {
    const actor = await newActor('member');
    for (let i = 0; i < 30; i += 1) await send(actor, 'credential', 'a.pdf', program);
    expect(await send(actor, 'credential', 'a.pdf', pdf())).toEqual({
      ok: false,
      problem: 'too_many',
    });
    expect((await db.select().from(rateLimit)).some(({ key }) => key.includes(actor.userId))).toBe(
      false,
    );
  });

  it('keeps the file closed in quarantine, with a job that holds only its reference', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', '..\\Ada Example.pdf', pdf());
    const file = await row(id);
    expect(file).toMatchObject({ scanStatus: 'pending', originalName: 'Ada Example.pdf' });
    expect(file.storageKey).toMatch(/^files\/credential\/[0-9a-f-]{36}$/);
    expect(await storage.get(quarantineKey(id))).not.toBeNull();
    expect(await storage.get(file.storageKey)).toBeNull();
    expect((await decideFile(db, actor, id)).decision).toBe('denied');
    expect(await jobsFor(id)).toEqual([{ data: { fileId: id } }]);
  });

  it('leaves nothing behind when the record cannot be saved', async () => {
    const actor = actorWith(['member'], { userId: 'nobody' });
    await expect(send(actor, 'credential', 'a.pdf', pdf())).rejects.toThrow();
    const left = await readdir(path.join(folder, 'quarantine'));
    for (const id of left) expect(await row(id)).toBeDefined();
  });
});

describe('checking a file', () => {
  it('releases a sound file once, however often the job runs', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', pdf());
    expect(await Promise.all([check({ fileId: id }), check({ fileId: id })])).toContain('released');
    expect(await check({ fileId: id })).toBe('already_checked');
    expect(await storage.get(quarantineKey(id))).toBeNull();
    const answer = await decideFile(db, actor, id);
    if (answer.decision !== 'allowed') throw new Error(answer.decision);
    expect(Buffer.from((await readFileFor(db, actor, answer, storage))!.body)).toEqual(pdf());
    const events = await db.select().from(auditEvent).where(eq(auditEvent.targetId, id));
    expect(events.map((event) => event.action).sort()).toEqual([
      'file.opened',
      'file.released',
      'file.uploaded',
    ]);
    const messages = await db.select().from(notification).where(eq(notification.targetId, id));
    expect(messages).toMatchObject([{ kind: 'file.ready', byEmail: false, status: 'sent' }]);
  });

  it.each([
    ['the test virus', () => Buffer.concat([pdf(), Buffer.from(testVirus)]), 'unsafe'],
    ['a script', () => pdf('/JavaScript 1 0 R'), 'active_content'],
    ['a damaged file', () => pdf().subarray(0, 30), 'damaged'],
  ])('erases %s and tells the person why', async (_name, bytes, refusal) => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', bytes());
    expect(await check({ fileId: id })).toBe(refusal);
    const file = await row(id);
    expect(file).toMatchObject({ scanStatus: 'rejected', refusal });
    expect(file.removedAt).not.toBeNull();
    expect(await storage.get(quarantineKey(id))).toBeNull();
    expect(await storage.get(file.storageKey)).toBeNull();
    expect((await decideFile(db, actor, id)).decision).toBe('denied');
    const [message] = await getInbox(db, actor);
    expect(message).toMatchObject({ fileName: 'cv.pdf', detail: expect.any(String) });
  });

  it('releases a headshot as a new picture without hidden details', async () => {
    const actor = await newActor('applicant');
    const id = await added(actor, 'headshot', 'me.jpg', await jpg());
    await check({ fileId: id });
    const file = await row(id);
    expect(file.releasedSha256).not.toBe(file.sha256);
    expect(Buffer.from((await storage.get(file.storageKey))!).includes('SAMPLE CAMERA')).toBe(
      false,
    );
  });

  it('keeps the file closed while the scanner is down, then carries on', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', pdf());
    const broken = createFileCheck(db, storage, {
      scan: () => Promise.reject(new Error('scanner down')),
    });
    await expect(broken({ fileId: id })).rejects.toThrow();
    expect((await row(id)).scanStatus).toBe('pending');
    expect(await check({ fileId: id })).toBe('released');
  });

  it('refuses a file that changed while it waited, and one that changed later', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', pdf());
    await storage.put(quarantineKey(id), pdf(' '));
    await expect(check({ fileId: id })).rejects.toThrow('file_changed');
    await storage.put(quarantineKey(id), pdf());
    await check({ fileId: id });
    await storage.put((await row(id)).storageKey, program);
    const answer = await decideFile(db, actor, id);
    if (answer.decision !== 'allowed') throw new Error(answer.decision);
    expect(await readFileFor(db, actor, answer, storage)).toBeNull();
  });

  it('cannot be undone in the database', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', pdf('/JS 1'));
    await check({ fileId: id });
    const release = db
      .update(storedFile)
      .set({
        scanStatus: 'clean',
        refusal: null,
        releasedType: 'application/pdf',
        releasedSize: 1,
        releasedSha256: '0'.repeat(64),
      })
      .where(eq(storedFile.id, id));
    await expect(release).rejects.toThrow();
  });
});

describe('opening a file', () => {
  const undo = new Error('undo');
  /** Links a ready file to a record of each sort, asks, then undoes everything. */
  async function linked(
    kind: FileKind | null,
    link: string,
    ask: (tx: Transaction, id: string) => Promise<void>,
  ) {
    const id = randomUUID();
    await db
      .transaction(async (tx) => {
        const [uploader] = await tx
          .insert(user)
          .values({ id: randomUUID(), name: 'Uploader', email: `${id}@example.test` })
          .returning();
        await tx.insert(storedFile).values({
          id,
          kind,
          storageKey: `files/test/${id}`,
          originalName: 'a.pdf',
          contentType: 'application/pdf',
          byteSize: 1,
          sha256: '0'.repeat(64),
          uploadedBy: uploader!.id,
          scanStatus: 'clean',
          checkedAt: new Date(),
          releasedType: 'application/pdf',
          releasedSize: 1,
          releasedSha256: '0'.repeat(64),
        });
        for (const statement of link.split(';').filter(Boolean))
          expect((await tx.execute(sql.raw(statement.replaceAll('$file', id)))).rowCount).toBe(1);
        await ask(tx, id);
        throw undo;
      })
      .catch((error: unknown) => {
        if (error !== undo) throw error;
      });
  }
  /** The draft application belongs to an invented applicant of its own. */
  const draftOwner = 'applicant-1@example.test';
  const email = (role: Role) => `${role.replaceAll('_', '-')}@example.test`;
  const idOf = (role: Role) => `(select id from "user" where email = '${email(role)}')`;
  const ada = `(select id from member where chapter_id = 'SAMPLE-0001')`;

  const minutesDraft = `insert into minutes_version (minutes_id, version, file_id, drafted_by) select id, 99, '$file', ${idOf('secretary')} from minutes limit 1`;
  const boardMinutes = minutesDraft
    .replace('drafted_by)', 'drafted_by, audience)')
    .replace(' from minutes', `, 'board' from minutes`);
  const minutesRequest = '00000000-0000-4000-8000-0000000000a1';
  const sendMinutes = `insert into approval_request (id, kind, required_approvals, requested_by, reason) values ('${minutesRequest}', 'minutes', 1, ${idOf('secretary')}, 'x');update minutes_version set approval_request_id = '${minutesRequest}' where version = 99`;
  const approveMinutes = `insert into approval_decision (request_id, decided_by, acting_role, decision, reason) values ('${minutesRequest}', ${idOf('president')}, 'president', 'approved', 'x');update minutes_version set approved_at = now() where version = 99`;

  // Written by hand from docs/role-matrix.md. The first name is the owner of the record.
  const cases: [string, FileKind, string, Role[]][] = [
    [
      'application evidence',
      'credential',
      `insert into application_evidence (application_id, file_id, kind, submitted_by) select id, '$file', 'x', applicant_user_id from application where reference = 'SAMPLE-APP-1'`,
      ['applicant', 'membership_director', 'membership_support'],
    ],
    [
      'a verified credential',
      'credential',
      `insert into verified_credential (member_id, evidence, evidence_file_id, verified_by, credential) values (${ada}, 'x', '$file', ${idOf('membership_director')}, 'another')`,
      ['member', 'membership_director', 'membership_support'],
    ],
    [
      'Global ID evidence',
      'credential',
      `insert into verified_global_id (member_id, evidence, evidence_file_id, verified_by, global_id) values ((select id from member where chapter_id = 'SAMPLE-0002'), 'x', '$file', ${idOf('membership_director')}, 'SAMPLE-G9')`,
      ['membership_director', 'membership_support'],
    ],
    [
      'a headshot',
      'headshot',
      `update member_profile set photo_file_id = '$file' where member_id = ${ada}`,
      ['member', 'membership_director', 'membership_support'],
    ],
    // Drafts are the Secretary's alone. The President reads a version once it was sent.
    ['minutes, a draft', 'minutes', minutesDraft, ['secretary']],
    [
      'minutes that were sent',
      'minutes',
      `${minutesDraft};${sendMinutes}`,
      ['secretary', 'president', 'membership_director'],
    ],
    [
      'approved minutes for the officers',
      'minutes',
      `${minutesDraft};${sendMinutes};${approveMinutes}`,
      ['secretary', 'president'],
    ],
    [
      'approved minutes for the Board',
      'minutes',
      `${boardMinutes};${sendMinutes};${approveMinutes}`,
      ['secretary', 'president', 'vice_president', 'board_member'],
    ],
    [
      'minutes for the Board that wait for approval',
      'minutes',
      `${boardMinutes};${sendMinutes}`,
      ['secretary', 'president', 'membership_director'],
    ],
    [
      'minutes that were closed to the Board',
      'minutes',
      `${boardMinutes};${sendMinutes};${approveMinutes};insert into minutes_closure (minutes_version_id, reason, closed_by) select id, 'x', drafted_by from minutes_version where version = 99`,
      ['secretary', 'president'],
    ],
    [
      'a bank statement',
      'finance_evidence',
      `insert into bank_statement (file_sha256, file_id, account_label, currency, starts_on, ends_on, opening_minor, closing_minor, imported_by) values (repeat('1', 64), '$file', 'x', 'NGN', '2025-01-01', '2025-01-02', 0, 0, ${idOf('finance_director')})`,
      ['finance_director', 'finance_support'],
    ],
    [
      'a receipt',
      'receipt',
      `update receipt set file_id = '$file' where reference = 'SAMPLE-RCT-PAID-1'`,
      ['member', 'finance_director'],
    ],
    [
      'a certificate',
      'certificate',
      `update certificate set file_id = '$file', status = 'ready' where id = (select c.id from certificate c join registration r on r.id = c.registration_id where r.member_id = ${ada} and c.file_id is null and c.revoked_at is null limit 1)`,
      ['member', 'education_director', 'education_team'],
    ],
  ];

  const askAs = async (tx: Transaction, role: Role, id: string, more: Partial<Actor> = {}) => {
    const [person] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, role === 'applicant' ? draftOwner : email(role)));
    return (await decideFile(tx, actorWith([role], { userId: person!.id, ...more }), id)).decision;
  };

  it.each(cases)('%s: only its owner and the staff who need it', async (_name, kind, link, may) => {
    await linked(kind, link, async (tx, id) => {
      expect((await decideFile(tx, null, id)).decision).toBe('unauthenticated');
      for (const role of roles)
        expect(await askAs(tx, role, id), role).toBe(may.includes(role) ? 'allowed' : 'denied');
      // Holding the owner's role is not enough: it must be this person's own record.
      for (const role of ['applicant', 'member'] as const)
        expect(await askAs(tx, role, id, { userId: 'someone-else' }), role).toBe('denied');
      const staff = may.find((role) => role !== 'applicant' && role !== 'member')!;
      expect(await askAs(tx, staff, id, { mfaVerified: false })).toBe('mfa_required');
    });
  });

  it('covers match evidence, for the Finance Director and the President', async () => {
    const requestId = randomUUID();
    const link = `insert into approval_request (id, kind, required_approvals, requested_by, reason) values ('${requestId}', 'payment_match', 2, ${idOf('membership_support')}, 'x');insert into bank_entry (statement_id, line_number, external_key, booked_on, amount_minor, currency, narration) select id, 999, 'TEST-MATCH', '2025-01-15', 100, 'NGN', 'x' from bank_statement limit 1;insert into payment_match (bank_entry_id, currency, approval_request_id, evidence, evidence_file_id) select id, currency, '${requestId}', 'x', '$file' from bank_entry where external_key = 'TEST-MATCH'`;
    await linked('finance_evidence', link, async (tx, id) => {
      for (const role of roles)
        expect(await askAs(tx, role, id), role).toBe(
          ['finance_director', 'president'].includes(role) ? 'allowed' : 'denied',
        );
    });
  });

  it('is refused for a file of the wrong kind, an old file and an unattached one', async () => {
    const photo = `update member_profile set photo_file_id = '$file' where member_id = ${ada}`;
    for (const [kind, link] of [
      ['minutes', photo],
      [null, photo],
      ['credential', ''],
      ['receipt', ''],
    ] as const)
      await linked(kind, link, async (tx, id) => {
        for (const role of roles)
          expect(await askAs(tx, role, id), `${kind} ${role}`).toBe('denied');
      });
  });

  it('is refused for a made-up reference', async () => {
    const actor = await newActor('member');
    for (const id of [randomUUID(), 'x', "' or 1=1 --"])
      expect((await decideFile(db, actor, id)).decision).toBe('denied');
  });

  it('gives the person who added it no way in once it belongs to someone else', async () => {
    await linked('credential', cases[0]![2], async (tx, id) => {
      const [file] = await tx.select().from(storedFile).where(eq(storedFile.id, id));
      const uploader = actorWith(['applicant'], { userId: file!.uploadedBy! });
      expect((await decideFile(tx, uploader, id)).decision).toBe('denied');
    });
  });
});

describe('removing a file', () => {
  it('closes it at once, erases it later and keeps the record', async () => {
    const actor = await newActor('member');
    const id = await added(actor, 'credential', 'cv.pdf', pdf());
    await check({ fileId: id });
    const erase = createFileErase(db, storage);
    expect(await erase({ fileId: id })).toBe('still_in_use');
    await expect(db.transaction((tx) => removeFile(tx, actor.userId, id, ' '))).rejects.toThrow();
    expect(await db.transaction((tx) => removeFile(tx, actor.userId, id, 'No longer needed'))).toBe(
      true,
    );
    expect(await db.transaction((tx) => removeFile(tx, actor.userId, id, 'Again'))).toBe(false);
    expect((await decideFile(db, actor, id)).decision).toBe('denied');
    expect(await jobsFor(id, 'file.erase')).toHaveLength(1);
    expect(await erase({ fileId: id })).toBe('erased');
    expect(await erase({ fileId: id })).toBe('erased');
    expect(await storage.get((await row(id)).storageKey)).toBeNull();
    const [event] = await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'file.removed')));
    expect(event).toMatchObject({ reason: 'No longer needed', actorId: actor.userId });
  });

  it('never happens on a schedule while no period is approved', async () => {
    const later = Date.now() + 3650 * 86_400_000;
    expect(await filesPastPeriod(db, keepDays, later)).toEqual([]);
    const actor = await newActor('member');
    const id = await added(actor, 'headshot', 'me.png', await png());
    const oneDay = { ...keepDays, headshot: 1 };
    expect(await filesPastPeriod(db, oneDay)).not.toContain(id);
    expect(await filesPastPeriod(db, oneDay, later)).toContain(id);
  });
});
