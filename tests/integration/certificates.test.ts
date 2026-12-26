import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as openAsGuest } from '@/app/api/guest-certificate/route';
import {
  askChange,
  countFailedCertificates,
  createCertificateMaker,
  decideCertificateChange,
  decideDesign,
  decideList,
  drawSample,
  getCertificate,
  listAllDesigns,
  certificatePageSize,
  countCertificates,
  listCertificates,
  listDesigns,
  listGuestCertificates,
  listOwnCertificates,
  listWaitingChanges,
  listWaitingDesigns,
  listWaitingLists,
  proposeDesign,
  readGuestCertificate,
  retryCertificate,
  withdrawCertificateChange,
  withdrawDesign,
} from '@/modules/education';
import { createGuestToken } from '@/platform/auth/links';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  certificate,
  chapterStatusChange,
  eventGuest,
  member,
  membershipTerm,
  notification,
  storedFile,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import type { FileKind } from '@/platform/files/kinds';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { actorWith } from '../actor';
import { approvedDesign } from '../approved-design';
import { approvedRule } from '../approved-rule';
import { attendedEvent, sendAttended, type Attendee } from '../attended-event';
import { pdfText } from '../pdf-text';
import { createPerson } from './people';

// Every event, name, address, design and credit here is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
let folder: string;
let storage: PrivateStorage;
let team: Actor;
let head: Actor;
let director: Actor;
let president: Actor;
let rule: string;
let design: string;
const open = {
  EVENTS_MODE: 'open',
  ATTENDANCE_MODE: 'open',
  ELIGIBILITY_MODE: 'open',
  CERTIFICATES_MODE: 'open',
  ZOOM_MODE: 'disabled',
} as const;
beforeAll(async () => {
  settings.current = open;
  folder = await mkdtemp(path.join(tmpdir(), 'icf-certificates-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  [team, head, director, president] = (await Promise.all([
    as('education_team'),
    as('education_director'),
    as('membership_director'),
    as('president'),
  ])) as [Actor, Actor, Actor, Actor];
  rule = await approvedRule(db, team, director);
  design = await approvedDesign(db, team, director);
});
beforeEach(() => {
  settings.current = open;
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const why = 'A good reason';
const refusal = async (work: Promise<unknown>) =>
  work.then(
    () => 'accepted',
    (error: { code?: string; cause?: Error; message: string }) =>
      error.cause?.message ?? error.code ?? error.message,
  );
const add = async (by: Actor, kind: FileKind, bytes: Buffer, name: string) => {
  const sent = await receiveUpload(db, by, { kind, name, bytes }, storage);
  if (!sent.ok) throw new Error(sent.problem);
  await createFileCheck(
    db,
    storage,
    createScanner({ SCAN_MODE: 'local' }),
  )({ fileId: sent.fileId });
  return sent.fileId;
};
/** An invented scribble. */
const scribble = () =>
  sharp({ create: { width: 200, height: 60, channels: 3, background: '#ffffff' } })
    .composite([
      {
        input: Buffer.from(
          `<svg width="200" height="60"><path d="M5 40 Q50 0 90 40 T195 ${Math.ceil(Math.random() * 50)}" stroke="black" fill="none"/></svg>`,
        ),
      },
    ])
    .png()
    .toBuffer();

/** A member with an account, in a term that covers today unless told otherwise. */
async function newMember(name = 'Mina Example', hasTerm = true) {
  const person = await createPerson('member');
  const [row] = await db
    .insert(member)
    .values({
      fullName: `Certificate ${randomUUID()}`,
      userId: person.id,
      chapterId: `T-${randomUUID().slice(0, 8)}`,
    })
    .returning();
  const memberId = row!.id;
  await db.insert(chapterStatusChange).values({ memberId, toStatus: 'active', reason: why });
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  if (hasTerm)
    await db
      .insert(membershipTerm)
      .values({ memberId, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
  return { memberId, name, actor: actorWith(['member'], { userId: person.id }) };
}
const newGuest = (eventId: string, name: string) =>
  db
    .insert(eventGuest)
    .values({
      eventId,
      fullName: name,
      email: `${randomUUID()}@example.test`,
      confirmedAt: new Date(),
    })
    .returning()
    .then(([row]) => row!);
const send = (eventId: string, by = team, more: Record<string, string> = {}) =>
  sendAttended(db, by, eventId, { design, ...more });
const listOf = async (eventId: string) =>
  (await listWaitingLists(db, director)).find((one) => one.eventId === eventId)!;
const approve = async (eventId: string, by = director, more = {}) =>
  decideList(db, by, {
    request: (await listOf(eventId)).request.id,
    decision: 'approved',
    reason: why,
    ...more,
  });
const issuedFor = (eventId: string) => listCertificates(db, team, eventId);
const make = (documentId: string, by = storage) => createCertificateMaker(db, by)({ documentId });
const makeAll = async (eventId: string) => {
  for (const one of await issuedFor(eventId)) await make(one.id);
};
/** An event with an approved list and finished PDFs. */
async function issued(attendees: Parameters<typeof attendedEvent>[2]) {
  const event = await attendedEvent(db, { team, director, rule }, attendees);
  await send(event.eventId);
  await approve(event.eventId);
  await makeAll(event.eventId);
  return event;
}
const single = async (attendee: Partial<Attendee> = {}) => {
  const event = await issued([{ name: 'Ada Example', minutes: 60, ...attendee }]);
  const [one] = await issuedFor(event.eventId);
  return { ...event, one: one! };
};
const jobsFor = async (id: string) =>
  (
    await db.execute(
      sql`select id from pgboss.job where name = 'document.create' and data->>'documentId' = ${id}`,
    )
  ).rows.length;
const messagesAbout = async (id: string) =>
  (
    await db
      .select({ kind: notification.kind })
      .from(notification)
      .where(eq(notification.targetId, id))
      .orderBy(notification.createdAt)
  ).map((row) => row.kind);
const wordsOf = async (fileId: string) => {
  const [file] = await db.select().from(storedFile).where(eq(storedFile.id, fileId));
  return pdfText((await storage.get(file!.storageKey))!);
};
const ask = (id: string, more: Record<string, string> = {}, by = team) =>
  askChange(db, by, { kind: 'withdraw', certificate: id, reason: why, ...more });
const settle = async (change: string, by = director, more = {}) =>
  decideCertificateChange(db, by, {
    request: (await listWaitingChanges(db, director)).find((one) => one.id === change)!.request,
    decision: 'approved',
    reason: why,
    ...more,
  });

describe('issuing', () => {
  it('gives each listed person one certificate that matches them, the event and a number', async () => {
    const mina = await newMember();
    const { eventId, title } = await issued([
      { name: 'Mina Example', minutes: 60, memberId: mina.memberId },
      { name: 'Ọláwálé Ńkẹ́m Example', minutes: 45 },
      { name: 'Short Example', minutes: 44 }, // Not eligible.
      { name: 'Absent Example', minutes: 0.01 },
    ]);
    const rows = await issuedFor(eventId);
    expect(rows.map((one) => [one.name, one.status]).sort()).toEqual([
      ['Mina Example', 'ready'],
      ['Ọláwálé Ńkẹ́m Example', 'ready'],
    ]);
    expect(new Set(rows.map((one) => one.number)).size).toBe(2);
    for (const one of rows) {
      const words = await wordsOf(one.fileId!);
      expect(words).toEqual([
        'Invented certificate',
        'This invented paper says that',
        one.name.normalize('NFC'),
        'came to',
        title,
        '14 March 2026',
        expect.stringMatching(/^Issued on /),
        `Certificate ${one.number}`,
      ]);
      const audit = await db
        .select({ action: auditEvent.action, by: auditEvent.actorId })
        .from(auditEvent)
        .where(eq(auditEvent.targetId, one.id))
        .orderBy(auditEvent.id);
      expect(audit).toEqual([
        { action: 'certificate.issued', by: director.userId },
        { action: 'certificate.made', by: null },
      ]);
    }
    const own = rows.find((one) => one.name === 'Mina Example')!;
    expect(await messagesAbout(own.id)).toEqual(['certificate.ready']);
  });

  it('makes nothing while a list waits, is returned, or was withdrawn from the approver', async () => {
    const { eventId } = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    await send(eventId);
    expect(await issuedFor(eventId)).toEqual([]);
    expect(await approve(eventId, director, { decision: 'returned' })).toEqual({
      decision: 'returned',
      issued: 0,
    });
    expect(await issuedFor(eventId)).toEqual([]);
    await send(eventId);
    expect(await approve(eventId)).toEqual({ decision: 'approved', issued: 1 });
    expect(await issuedFor(eventId)).toHaveLength(1);
  });

  it('issues once when two approvers answer together', async () => {
    const { eventId } = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    await send(eventId);
    // Both have the page open before either answers.
    const answer = {
      request: (await listOf(eventId)).request.id,
      decision: 'approved',
      reason: why,
    };
    const answers = await Promise.all([
      refusal(decideList(db, director, answer)),
      refusal(decideList(db, president, { ...answer, away: 'On leave this week' })),
    ]);
    expect(answers.sort()).toEqual(['accepted', 'not_open']);
    const [one, ...more] = await issuedFor(eventId);
    expect(more).toEqual([]);
    expect(await jobsFor(one!.id)).toBe(1);
  });

  it('needs an approved design, and refuses everything while certificates are closed', async () => {
    const { eventId } = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    expect(await refusal(sendAttended(db, team, eventId))).toBe('no_design');
    const waiting = await proposeDesign(db, team, {
      name: `Waiting ${randomUUID()}`,
      title: 'Not approved',
      lead: 'This says',
      statement: 'came to',
      minutes: 'hide',
      reason: why,
    });
    expect(await refusal(send(eventId, team, { design: waiting }))).toBe('no_design');
    await send(eventId);
    settings.current = { ...open, CERTIFICATES_MODE: 'closed' };
    expect(await refusal(approve(eventId))).toBe('certificates_closed');
    expect((await listOf(eventId)).request.state).toBe('waiting');
    expect(await refusal(proposeDesign(db, team, {}))).toBe('certificates_closed');
    expect(await refusal(ask(randomUUID()))).toBe('certificates_closed');
  });

  it('prints minutes only when the approved design says so', async () => {
    const shown = await approvedDesign(db, team, director, { minutes: 'show' });
    const { eventId } = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 50 },
    ]);
    await send(eventId, team, { design: shown });
    await approve(eventId);
    await makeAll(eventId);
    const [one] = await issuedFor(eventId);
    expect(await wordsOf(one!.fileId!)).toContain('14 March 2026. Attended for 50 minutes');
  });
});

describe('the job', () => {
  const waiting = async (name = 'Ada Example') => {
    const mina = await newMember(name);
    const event = await attendedEvent(db, { team, director, rule }, [
      { name, minutes: 60, memberId: mina.memberId },
    ]);
    await send(event.eventId);
    await approve(event.eventId);
    return { ...event, one: (await issuedFor(event.eventId))[0]! };
  };
  const now = async (id: string) =>
    (await db.select().from(certificate).where(eq(certificate.id, id)))[0]!;

  it('leaves one PDF and one message, however often and however many run', async () => {
    const { one } = await waiting();
    const outcomes = await Promise.all([make(one.id), make(one.id), make(one.id)]);
    expect(outcomes.sort()).toEqual(['made', 'nothing_to_do', 'nothing_to_do']);
    expect(await make(one.id)).toBe('nothing_to_do');
    expect(await messagesAbout(one.id)).toEqual(['certificate.ready']);
    const key = `files/certificate/${one.id}`;
    expect(await db.$count(storedFile, eq(storedFile.storageKey, key))).toBe(1);
    expect(await make(randomUUID())).toBe('nothing_to_do');
  });

  it('starts again cleanly after it stopped between the file and the record', async () => {
    const { one } = await waiting();
    const stopped = {
      ...storage,
      put: async (key: string, body: Uint8Array) => {
        await storage.put(key, body);
        throw new Error('The worker stopped');
      },
    };
    expect(await refusal(make(one.id, stopped))).toBe('not_made');
    expect(await now(one.id)).toMatchObject({ status: 'waiting', attempts: 1, fileId: null });
    expect(await messagesAbout(one.id)).toEqual([]);
    const before = await readdir(path.join(folder, 'files', 'certificate'));
    expect(await make(one.id)).toBe('made');
    expect(await readdir(path.join(folder, 'files', 'certificate'))).toEqual(before);
  });

  it('gives up after three failures, shows it, and works after someone tries again', async () => {
    const { eventId, one } = await waiting();
    const broken = { ...storage, put: () => Promise.reject(new Error('No room')) };
    const failures = await countFailedCertificates(db, team);
    expect(await refusal(make(one.id, broken))).toBe('not_made');
    expect(await refusal(retryCertificate(db, team, { certificate: one.id }))).toBe('not_open');
    expect(await refusal(make(one.id, broken))).toBe('not_made');
    expect(await make(one.id, broken)).toBe('failed');
    expect(await countFailedCertificates(db, team)).toBe(failures + 1);
    expect((await issuedFor(eventId))[0]).toMatchObject({ status: 'failed', error: 'not_made' });
    await retryCertificate(db, head, { certificate: one.id });
    expect(await jobsFor(one.id)).toBe(2);
    expect(await make(one.id)).toBe('made');
    expect(await refusal(retryCertificate(db, team, { certificate: one.id }))).toBe('not_open');
  });

  it('stops at a letter it cannot print, until the name is corrected', async () => {
    const { eventId, one } = await waiting('李 Example');
    expect(await make(one.id)).toBe('failed');
    expect(await now(one.id)).toMatchObject({
      status: 'failed',
      lastError: 'letters',
      attempts: 1,
    });
    expect(await messagesAbout(one.id)).toEqual([]);
    const correction = { kind: 'correct', name: '李 Li', design };
    expect(await refusal(ask(one.id, correction))).toBe('letters');
    await settle(await ask(one.id, { ...correction, name: 'Li Example' }));
    await makeAll(eventId);
    const [valid] = (await issuedFor(eventId)).filter((row) => !row.revokedAt);
    expect(valid).toMatchObject({ name: 'Li Example', status: 'ready' });
    expect((await now(one.id)).fileId).toBeNull();
  });

  it('makes nothing for a certificate that was withdrawn before its turn', async () => {
    const { one } = await waiting();
    await settle(await ask(one.id));
    expect(await make(one.id)).toBe('nothing_to_do');
    expect((await now(one.id)).fileId).toBeNull();
  });
});

describe('corrections and withdrawals', () => {
  it('replaces a certificate with a new one, linked both ways', async () => {
    const mina = await newMember();
    const { eventId, one } = await single({ name: 'Mna Example', memberId: mina.memberId });
    const change = await ask(one.id, { kind: 'correct', name: 'Mina Example', design });
    expect((await issuedFor(eventId)).map((row) => row.revokedAt)).toEqual([null]);
    expect(await refusal(ask(one.id))).toBe('change_open');
    await settle(change);
    const rows = await issuedFor(eventId);
    expect(rows).toHaveLength(2);
    const [old, next] = [
      rows.find((row) => row.id === one.id)!,
      rows.find((row) => row.id !== one.id)!,
    ];
    expect(old).toMatchObject({ name: 'Mna Example', replacedBy: next.number, revokeReason: why });
    expect(next).toMatchObject({ name: 'Mina Example', replaces: old.number, revokedAt: null });
    expect(next.number).not.toBe(old.number);
    await make(next.id);
    expect(await messagesAbout(next.id)).toEqual(['certificate.corrected']);
    // From either one, Education reaches the other, and who asked for what.
    for (const id of [old.id, next.id]) {
      const detail = (await getCertificate(db, head, id))!;
      expect(detail.versions.map((row) => row.id)).toEqual([old.id, next.id]);
      expect(detail.changes).toMatchObject([
        { kind: 'correct', state: 'approved', number: old.number },
      ]);
    }
    expect(await refusal(ask(old.id))).toBe('not_open');

    // The owner sees both, and opens only the valid one.
    const { fileId } = (await getCertificate(db, team, next.id))!;
    const own = await listOwnCertificates(db, mina.actor);
    expect(own.map((row) => [row.state, row.fileId])).toEqual([
      ['valid', fileId],
      ['replaced', null],
    ]);
    expect(JSON.stringify(own)).not.toContain(why);
  });

  it('withdraws a certificate and puts nothing in its place', async () => {
    const mina = await newMember();
    const { eventId, one } = await single({ memberId: mina.memberId });
    await settle(await ask(one.id));
    expect(await issuedFor(eventId)).toMatchObject([{ id: one.id, replacedBy: null }]);
    expect(await listOwnCertificates(db, mina.actor)).toMatchObject([
      { state: 'withdrawn', fileId: null },
    ]);
    const told = (await messagesAbout(one.id)).filter((kind) => kind.startsWith('certificate'));
    expect(told).toEqual(['certificate.ready', 'certificate.withdrawn']);
  });

  it('changes nothing when it is returned or taken back', async () => {
    const { eventId, one } = await single();
    await settle(await ask(one.id), director, { decision: 'returned' });
    const change = await ask(one.id);
    await withdrawCertificateChange(db, head, { change });
    expect(await refusal(withdrawCertificateChange(db, team, { change }))).toBe('not_open');
    expect(await issuedFor(eventId)).toMatchObject([{ revokedAt: null }]);
    const same = { kind: 'correct', name: 'Ada Example', design };
    expect(await refusal(ask(one.id, same))).toBe('nothing_new');
  });

  it('is applied once when two approvers answer together', async () => {
    const { eventId, one } = await single();
    const change = await ask(one.id, { kind: 'correct', name: 'Ada B. Example', design });
    const { request } = (await listWaitingChanges(db, director)).find((row) => row.id === change)!;
    const answers = await Promise.all(
      [director, president].map((by) =>
        refusal(
          decideCertificateChange(db, by, {
            request,
            decision: 'approved',
            reason: why,
            away: 'On leave this week',
          }),
        ),
      ),
    );
    expect(answers.sort()).toEqual(['accepted', 'not_open']);
    expect(await issuedFor(eventId)).toHaveLength(2);
  });

  it('is never asked for or decided by the person on the certificate, or decided by who asked', async () => {
    const both = await createPerson('education_team', 'membership_director');
    const self = actorWith(['education_team', 'membership_director'], { userId: both.id });
    // Registered as a guest, with the address of their account.
    const { one } = await single({ email: both.email });
    expect(await refusal(ask(one.id, {}, self))).toBe('own_certificate');
    const change = await ask(one.id);
    expect(await refusal(settle(change, self))).toBe('own_request');
    const other = await single();
    expect(await refusal(settle(await ask(other.one.id, {}, self), self))).toBe('own_request');
  });

  it('needs a stand-in to say why, and a fresh confirmation', async () => {
    const { one } = await single();
    const change = await ask(one.id);
    expect(await refusal(settle(change, president))).toBe('reason_away');
    expect(await refusal(settle(change, { ...director, confirmedAt: null }))).toBe(
      'confirmation_needed',
    );
    await settle(change, president, { away: 'On leave this week' });
  });
});

describe('designs', () => {
  const proposal = (more: Record<string, string> = {}) => ({
    name: `Design ${randomUUID()}`,
    title: 'Invented certificate',
    lead: 'This says that',
    statement: 'came to',
    minutes: 'hide',
    reason: why,
    ...more,
  });
  const stateOf = async (id: string) =>
    (await listAllDesigns(db, team)).find((one) => one.id === id)!;

  it('come in versions, and only the newest approved one is offered', async () => {
    const name = `Design ${randomUUID()}`;
    const first = await approvedDesign(db, team, director, { name });
    const second = await proposeDesign(db, team, proposal({ name: name.toUpperCase() }));
    expect(await stateOf(second)).toMatchObject({ name, version: 2, state: 'waiting' });
    expect(await refusal(proposeDesign(db, team, proposal({ name })))).toBe('change_open');
    const offered = async () =>
      (await listDesigns(db, team)).filter((one) => one.name === name).map((one) => one.id);
    expect(await offered()).toEqual([first]);
    const { request } = (await listWaitingDesigns(db, director)).find((one) => one.id === second)!;
    await decideDesign(db, director, { request, decision: 'approved', reason: why });
    expect(await offered()).toEqual([second]);
    const third = await proposeDesign(db, team, proposal({ name }));
    await withdrawDesign(db, head, { design: third });
    expect((await stateOf(third)).state).toBe('withdrawn');
  });

  it('may not promise credit, print an unknown letter or name half a signatory', async () => {
    for (const [more, problem] of [
      [{ statement: 'earned 2 CCE units at' }, 'credit_words'],
      [{ title: '证书 of attendance' }, 'letters'],
      [{ signatoryName: 'Bola Example' }, 'invalid_input'],
      [{ signature: randomUUID() }, 'invalid_input'],
      [{ title: '' }, 'invalid_input'],
    ] as const)
      expect(await refusal(proposeDesign(db, team, proposal(more)))).toBe(problem);
  });

  it('take a signature that the same person added and that passed its checks', async () => {
    const signed = { signatoryName: 'Bola Example', signatoryRole: 'Education Director' };
    const file = await add(team, 'certificate_signature', await scribble(), 'scribble.png');
    expect(await refusal(proposeDesign(db, head, proposal({ ...signed, signature: file })))).toBe(
      'invalid_input',
    );
    const id = await approvedDesign(db, team, director, { ...signed, signature: file });
    const { eventId } = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    await send(eventId, team, { design: id });
    await approve(eventId);
    await makeAll(eventId);
    const [one] = await issuedFor(eventId);
    expect((await wordsOf(one!.fileId!)).slice(-2)).toEqual(['Bola Example', 'Education Director']);
    // A signature that went missing stops the certificate. It is not left out.
    const missing = { ...storage, get: async () => null };
    const later = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    await send(later.eventId, team, { design: id });
    await approve(later.eventId);
    const [next] = await issuedFor(later.eventId);
    expect(await refusal(make(next!.id, missing))).toBe('not_made');
  });

  it('give a sample that is marked and names nobody real', async () => {
    const event = await attendedEvent(db, { team, director, rule }, [
      { name: 'Ada Example', minutes: 60 },
    ]);
    await send(event.eventId);
    const { id } = await listOf(event.eventId);
    for (const by of [team, director]) {
      const words = pdfText((await drawSample(db, by, { list: id }, storage))!);
      expect(words).toContain('Certificate SAMPLE');
      expect(words).toContain(event.title);
      expect(words.join(' ')).not.toContain('Ada');
    }
    expect(await drawSample(db, team, { design: randomUUID() }, storage)).toBeNull();
    expect(await drawSample(db, team, { design: 'x' }, storage)).toBeNull();
    expect(await db.$count(certificate, eq(certificate.number, 'SAMPLE'))).toBe(0);
  });
});

describe('credit', () => {
  const credit = async (by = head) => ({
    creditType: 'Invented type',
    creditWording: 'Invented words about one hour',
    creditAuthority: 'Nobody Example, 1 March 2026',
    creditEvidence: await add(by, 'credit_evidence', await scribble(), `proof-${randomUUID()}.png`),
  });
  const ready = () =>
    attendedEvent(db, { team, director, rule }, [{ name: 'Ada Example', minutes: 60 }]);

  it('is printed only as the Education Director entered it and the approver saw it', async () => {
    settings.current = { ...open, CERTIFICATES_MODE: 'with_credit' };
    const { eventId } = await ready();
    const words = await credit();
    await send(eventId, head, words);
    const list = await listOf(eventId);
    expect(list.credit).toEqual({
      type: words.creditType,
      wording: words.creditWording,
      authority: words.creditAuthority,
      evidenceId: words.creditEvidence,
    });
    expect((await decideFile(db, director, words.creditEvidence)).decision).toBe('allowed');
    expect(
      (await decideFile(db, await as('finance_director'), words.creditEvidence)).decision,
    ).toBe('denied');
    await approve(eventId);
    await makeAll(eventId);
    const [one] = await issuedFor(eventId);
    expect(await wordsOf(one!.fileId!)).toContain('Invented type: Invented words about one hour');
  });

  it('is refused from anyone else, in part, without proof, or while it is closed', async () => {
    settings.current = { ...open, CERTIFICATES_MODE: 'with_credit' };
    const { eventId } = await ready();
    const words = await credit();
    expect(await refusal(send(eventId, team, words))).toBe('not_allowed');
    for (const part of ['creditType', 'creditWording', 'creditAuthority', 'creditEvidence'])
      expect(await refusal(send(eventId, head, { ...words, [part]: '' })), part).toBe(
        'invalid_input',
      );
    expect(await refusal(send(eventId, head, { ...words, creditEvidence: randomUUID() }))).toBe(
      'invalid_input',
    );
    settings.current = open;
    expect(await refusal(send(eventId, head, words))).toBe('credit_closed');
    // Switched off after the list was sent: the approval waits, and nothing is issued.
    settings.current = { ...open, CERTIFICATES_MODE: 'with_credit' };
    await send(eventId, head, words);
    settings.current = open;
    expect(await refusal(approve(eventId))).toBe('credit_closed');
    expect(await issuedFor(eventId)).toEqual([]);
  });
});

describe('a long list', () => {
  it('comes in pages that together hold every certificate once', async () => {
    const more = 3;
    const { eventId } = await attendedEvent(
      db,
      { team, director, rule },
      Array.from({ length: certificatePageSize + more }, (_, i) => ({
        name: `Guest ${i} Example`,
        minutes: 60,
      })),
    );
    await send(eventId);
    await approve(eventId);
    const first = await listCertificates(db, team, eventId);
    const second = await listCertificates(db, team, eventId, 2);
    expect([first.length, second.length]).toEqual([certificatePageSize, more]);
    expect(new Set([...first, ...second].map((one) => one.id)).size).toBe(
      certificatePageSize + more,
    );
    expect(await listCertificates(db, team, eventId, 3)).toEqual([]);
    expect(await countCertificates(db, team, eventId)).toEqual({
      total: certificatePageSize + more,
      failed: 0,
    });
  });
});

describe('who can open what', () => {
  it('refuses every command and list to every other role', async () => {
    const { one } = await single();
    for (const role of roles) {
      const actor = actorWith([role]);
      if (role !== 'education_director' && role !== 'education_team')
        for (const work of [
          () => listCertificates(db, actor),
          () => getCertificate(db, actor, one.id),
          () => countCertificates(db, actor),
          () => countFailedCertificates(db, actor),
          () => retryCertificate(db, actor, {}),
          () => askChange(db, actor, {}),
          () => withdrawCertificateChange(db, actor, {}),
          () => listAllDesigns(db, actor),
          () => listDesigns(db, actor),
          () => proposeDesign(db, actor, {}),
          () => withdrawDesign(db, actor, {}),
        ])
          expect(await refusal(work()), role).toBe('not_allowed');
      if (role !== 'membership_director' && role !== 'president') {
        for (const work of [
          () => listWaitingChanges(db, actor),
          () => listWaitingDesigns(db, actor),
          () => decideDesign(db, actor, {}),
          () => decideCertificateChange(db, actor, {}),
        ])
          expect(await refusal(work()), role).toBe('not_allowed');
        if (role !== 'education_director' && role !== 'education_team')
          expect(await refusal(drawSample(db, actor, { design }, storage)), role).toBe(
            'not_allowed',
          );
      }
      if (role !== 'member')
        expect(await refusal(listOwnCertificates(db, actor)), role).toBe('not_allowed');
    }
  });

  it('lets a current member open their own valid file, and nobody else', async () => {
    const [mina, other] = [await newMember(), await newMember()];
    const lapsed = await newMember('Lara Example', false);
    const { one } = await single({ memberId: mina.memberId });
    const { fileId } = one;
    const decision = async (actor: Actor | null) => (await decideFile(db, actor, fileId!)).decision;
    expect(await decision(null)).toBe('unauthenticated');
    expect(await decision(mina.actor)).toBe('allowed');
    expect(await decision(other.actor)).toBe('denied');
    for (const staff of [team, head]) expect(await decision(staff)).toBe('allowed');
    for (const role of ['finance_director', 'secretary', 'membership_support', 'it_admin'] as const)
      expect(await decision(await as(role)), role).toBe('denied');
    expect(await listOwnCertificates(db, other.actor)).toEqual([]);
    const old = await single({ memberId: lapsed.memberId });
    // As the portal works now: someone who is not a current member cannot (to be decided by ICF Nigeria).
    expect((await decideFile(db, lapsed.actor, old.one.fileId!)).decision).toBe('denied');
    await settle(await ask(one.id));
    expect(await decision(mina.actor)).toBe('denied');
    for (const staff of [team, head]) expect(await decision(staff)).toBe('allowed');
  });

  it('gives a guest their own certificate by their private link, and no other', async () => {
    const guests: Awaited<ReturnType<typeof newGuest>>[] = [];
    const { eventId } = await issued(async (id) => {
      guests.push(await newGuest(id, 'Gina Example'), await newGuest(id, 'Hugo Example'));
      return guests.map((one) => ({
        name: one.fullName,
        minutes: 60,
        guestId: one.id,
        email: one.email,
      }));
    });
    const [gina, hugo] = guests.map((one) => createGuestToken(one.id)) as [string, string];
    const [own, ...more] = await listGuestCertificates(db, gina);
    expect(more).toEqual([]);
    expect(own).toMatchObject({ name: 'Gina Example', state: 'valid', canOpen: true });
    expect(own).not.toHaveProperty('fileId');
    const words = pdfText((await readGuestCertificate(db, gina, storage))!.body);
    expect(words).toContain('Gina Example');
    expect(pdfText((await readGuestCertificate(db, hugo, storage))!.body)).toContain(
      'Hugo Example',
    );
    expect(await messagesAbout(own!.id)).toEqual(['certificate.ready']);
    expect(
      await db.$count(
        auditEvent,
        and(eq(auditEvent.targetId, own!.id), eq(auditEvent.action, 'certificate.opened_by_guest')),
      ),
    ).toBe(1);

    // Another guest's number with this signature, a changed one, and none.
    const mixed = `${guests[1]!.id}.${gina.split('.')[1]}`;
    for (const token of [mixed, `${gina}x`, '', null, undefined, guests[0]!.id]) {
      expect(await listGuestCertificates(db, token)).toEqual([]);
      expect(await readGuestCertificate(db, token, storage)).toBeNull();
      const form = JSON.stringify({ token });
      const answer = await openAsGuest(
        new Request('http://localhost/api/guest-certificate', {
          method: 'POST',
          body: form,
          headers: {
            origin: process.env.APP_URL!,
            'content-length': String(form.length),
            'x-forwarded-for': `10.${randomBytes(3).join('.')}`,
          },
        }),
      );
      expect(answer.status).toBe(404);
    }

    const row = (await issuedFor(eventId)).find((one) => one.name === 'Gina Example')!;
    await settle(await ask(row.id));
    expect(await readGuestCertificate(db, gina, storage)).toBeNull();
    expect(await listGuestCertificates(db, gina)).toMatchObject([
      { state: 'withdrawn', canOpen: false },
    ]);
    expect(await readGuestCertificate(db, hugo, storage)).not.toBeNull();
  });

  it('counts how often one private link is opened', async () => {
    let token = '';
    await issued(async (id) => {
      const guest = await newGuest(id, 'Gina Example');
      token = createGuestToken(guest.id);
      return [{ name: guest.fullName, minutes: 60, guestId: guest.id, email: guest.email }];
    });
    for (let count = 0; count < 60; count += 1)
      expect(await readGuestCertificate(db, token, storage)).not.toBeNull();
    expect(await readGuestCertificate(db, token, storage)).toBeNull();
  });
});
