import { randomUUID } from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeToBoard,
  countWaitingMinutes,
  decideMinutes,
  decisionsAbout,
  endDecisionLink,
  exportDecisions,
  getDecision,
  getMinutes,
  linkDecision,
  listApprovals,
  listDecisions,
  listFreePapers,
  countMinutesToStandIn,
  listMinutes,
  listMinutesToStandIn,
  listMinutesToCite,
  listOpenings,
  listPossibleOwners,
  listSharedDecisions,
  listSharedMinutes,
  readFilter,
  recordDecision,
  saveMinutes,
  submitMinutes,
  withdrawMinutes,
} from '@/modules/governance';
import type { Env } from '@/platform/config/env';
import { getDatabase, type Transaction } from '@/platform/database/client';
import {
  auditEvent,
  decision,
  minutesVersion,
  notification,
  roleAssignment,
  storedFile,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { receiveUpload } from '@/platform/files/upload';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { createSampleAccounts, createSampleRecords } from '../../scripts/sample-data';
import { actorWith } from '../actor';
import { pdf } from '../sample-files';
import { createPerson } from './people';

// Every meeting, decision and name here is invented.
const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
const as = async (role: Role) => actorWith([role], { userId: (await createPerson(role)).id });
const people = {} as Record<
  'secretary' | 'president' | 'board' | 'vice' | 'member' | 'finance' | 'it' | 'membership',
  Actor
>;
const all = readFilter({}, []);
const find = (q: string, more: Record<string, string> = {}) => ({ ...all, q, ...more });

beforeEach(async () => {
  settings.current = {};
  if (people.secretary) return;
  await createSampleAccounts(db, 'x');
  await createSampleRecords(db);
  people.secretary = await as('secretary');
  people.president = await as('president');
  people.board = await as('board_member');
  people.vice = await as('vice_president');
  people.member = await as('member');
  people.finance = await as('finance_director');
  people.it = await as('it_admin');
  people.membership = await as('membership_director');
});

/** A file that has passed its check. How files are checked is tested in files.test.ts. */
async function paper(actor: Actor, clean = true) {
  const id = randomUUID();
  const sha = '0'.repeat(64);
  await db.insert(storedFile).values({
    id,
    kind: 'minutes',
    storageKey: `files/test/${id}`,
    originalName: `${id.slice(0, 6)}.pdf`,
    contentType: 'application/pdf',
    byteSize: 1,
    sha256: sha,
    uploadedBy: actor.userId,
    ...(clean && {
      scanStatus: 'clean',
      checkedAt: new Date(),
      releasedType: 'application/pdf',
      releasedSize: 1,
      releasedSha256: sha,
    }),
  });
  return id;
}
async function start(more: Record<string, unknown> = {}, actor = people.secretary) {
  const title = `Invented meeting ${randomUUID().slice(0, 8)}`;
  const file = await paper(actor);
  const id = await saveMinutes(db, actor, {
    title,
    heldOn: '2026-02-03',
    owner: actor.userId,
    audience: 'officers',
    file,
    ...more,
  });
  return { id, title, file };
}
const latest = async (id: string) =>
  (
    await db
      .select()
      .from(minutesVersion)
      .where(eq(minutesVersion.minutesId, id))
      .orderBy(desc(minutesVersion.version))
      .limit(1)
  )[0]!;
/** Everything that a form sends to make the next version, without a change. */
async function next(id: string, more: Record<string, unknown> = {}) {
  const now = (await getMinutes(db, people.secretary, id))!.latest;
  return {
    minutes: id,
    base: now.versionId,
    title: now.title,
    heldOn: now.heldOn,
    owner: now.ownerId,
    audience: now.audience,
    attachments: now.papers.map((one) => ({
      file: one.fileId,
      use: one.isPrivate ? 'private' : 'shared',
    })),
    note: 'Corrected a line',
    ...more,
  };
}
const send = async (id: string, actor = people.secretary) =>
  submitMinutes(db, actor, {
    minutes: id,
    version: (await latest(id)).id,
    reason: 'Ready to read',
  });
const answer = async (id: string, choice = 'approved', actor = people.president) =>
  decideMinutes(db, actor, {
    minutes: id,
    version: (await latest(id)).id,
    decision: choice,
    reason: 'Read and compared',
  });
async function approved(more: Record<string, unknown> = {}) {
  const made = await start(more);
  await send(made.id);
  await answer(made.id);
  return made;
}
const opens = async (actor: Actor, file: string) =>
  (await decideFile(db, actor, file)).decision === 'allowed';
const history = async (type: string, id: string) =>
  (
    await db
      .select({ action: auditEvent.action })
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, type), eq(auditEvent.targetId, id)))
      .orderBy(auditEvent.id)
  ).map((row) => row.action);

describe('minutes', () => {
  it('go from a draft to approved minutes, and keep every version and answer', async () => {
    const { id, title, file } = await start();
    // The draft belongs to the Secretary.
    expect(await getMinutes(db, people.president, id)).toBeNull();
    expect((await listMinutes(db, people.president, find(title))).total).toBe(0);
    expect(await opens(people.president, file)).toBe(false);
    expect((await listMinutes(db, people.secretary, find(title))).rows).toMatchObject([
      { state: 'draft', version: 1, shared: false },
    ]);

    await send(id);
    expect(await countWaitingMinutes(db, people.president)).toBeGreaterThan(0);
    expect(await opens(people.president, file)).toBe(true);
    await expect(saveMinutes(db, people.secretary, await next(id))).rejects.toThrow('waiting');
    await answer(id, 'returned');
    const second = await paper(people.secretary);
    await saveMinutes(db, people.secretary, await next(id, { file: second, title: `${title} B` }));
    // While the correction is a draft, the President still sees only what was sent.
    expect((await getMinutes(db, people.president, id))!.versions).toHaveLength(1);
    await send(id);
    await answer(id);

    const seen = (await getMinutes(db, people.president, id))!;
    expect(seen.versions).toMatchObject([
      {
        version: 2,
        state: 'approved',
        title: `${title} B`,
        fileId: second,
        note: 'Corrected a line',
      },
      { version: 1, state: 'returned', title, fileId: file, decideReason: 'Read and compared' },
    ]);
    expect(await opens(people.president, file)).toBe(true);
    expect(await history('minutes', id)).toEqual(
      expect.arrayContaining([
        'minutes.drafted',
        'minutes.sent',
        'minutes.returned',
        'minutes.changed',
        'minutes.approved',
        'minutes.viewed',
      ]),
    );
    const told = await db
      .select({ kind: notification.kind, to: notification.recipientUserId })
      .from(notification)
      .where(eq(notification.targetId, id));
    expect(told).toContainEqual({ kind: 'minutes.approval_waiting', to: people.president.userId });
    expect(told).toContainEqual({ kind: 'minutes.decided', to: people.secretary.userId });
  });

  it('are approved by the President, with a recent confirmation, and never by their writer', async () => {
    const { id } = await start();
    await send(id);
    for (const actor of [people.board, people.vice, people.it, people.finance, people.member])
      await expect(answer(id, 'approved', actor)).rejects.toThrow('not_allowed');
    await expect(answer(id, 'approved', people.secretary)).rejects.toThrow('own_minutes');
    await expect(
      answer(id, 'approved', { ...people.president, confirmedAt: null }),
    ).rejects.toThrow('confirmation_needed');
    // Someone who wrote the draft and became President later.
    const { id: other } = await start();
    await send(other);
    await db
      .insert(roleAssignment)
      .values({ userId: people.secretary.userId, role: 'president', grantReason: 'Test' });
    const both = { ...people.secretary, roles: ['president'] as Role[] };
    await expect(answer(other, 'approved', both)).rejects.toThrow('own_minutes');
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: people.president.userId, revokeReason: 'Test' })
      .where(
        and(
          eq(roleAssignment.userId, people.secretary.userId),
          eq(roleAssignment.role, 'president'),
        ),
      );
    // An office that ended a moment ago decides nothing, even on an open screen.
    const former = await as('president');
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: people.president.userId, revokeReason: 'Test' })
      .where(eq(roleAssignment.userId, former.userId));
    await expect(answer(id, 'approved', former)).rejects.toThrow('not_allowed');
  });

  it('refuse an old screen, a second answer, and files that are not ready or already used', async () => {
    const { id, file } = await start();
    const old = await next(id);
    await saveMinutes(db, people.secretary, await next(id));
    await expect(saveMinutes(db, people.secretary, old)).rejects.toThrow('changed');
    await expect(start({ file: await paper(people.secretary, false) })).rejects.toThrow(
      'file_not_ready',
    );
    await expect(start({ file })).rejects.toThrow('file_used');
    await expect(start({ file: await paper(people.finance) })).rejects.toThrow('invalid_input');
    await expect(start({ heldOn: '2999-01-01' })).rejects.toThrow('invalid_input');
    await expect(start({ owner: people.member.userId })).rejects.toThrow('invalid_input');
    await expect(
      saveMinutes(db, people.secretary, await next(id, { attach: file, attachLabel: 'Again' })),
    ).rejects.toThrow('file_used');

    await send(id);
    const both = await Promise.allSettled([answer(id), answer(id, 'returned')]);
    expect(both.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(send(id)).rejects.toThrow('not_open');
  });

  it('can be withdrawn, and then need a new version', async () => {
    const { id } = await start();
    await send(id);
    const version = (await latest(id)).id;
    await withdrawMinutes(db, people.secretary, { minutes: id, version });
    await expect(answer(id)).rejects.toThrow('not_open');
    await expect(send(id)).rejects.toThrow('not_open');
    await saveMinutes(db, people.secretary, await next(id));
    await send(id);
    await answer(id);
    expect((await getMinutes(db, people.president, id))!.versions.map((one) => one.state)).toEqual([
      'approved',
      'withdrawn',
    ]);
  });

  it('stay with their record when the Secretary changes', async () => {
    const before = await as('secretary');
    const { id, file, title } = await start({}, before);
    await send(id, before);
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: people.president.userId, revokeReason: 'Handover' })
      .where(eq(roleAssignment.userId, before.userId));
    const gone = { ...before, roles: [] };
    await expect(listMinutes(db, gone, all)).rejects.toThrow('not_allowed');
    expect(await opens(gone, file)).toBe(false);

    const after = await as('secretary');
    expect(await opens(after, file)).toBe(true);
    await withdrawMinutes(db, after, { minutes: id, version: (await latest(id)).id });
    // The former owner may stay. The document is kept without sending it again.
    await saveMinutes(db, after, await next(id));
    const { versions } = (await getMinutes(db, after, id))!;
    expect(versions.map((one) => [one.version, one.title, one.fileId])).toEqual([
      [2, title, file],
      [1, title, file],
    ]);
    expect(versions[0]!.ownerId).toBe(before.userId);
    expect(versions[0]!.draftedBy).not.toBe(versions[1]!.draftedBy);
  });
});

describe('standing in for the President', () => {
  const standIn = async (id: string, actor: Actor, away?: string) =>
    decideMinutes(db, actor, {
      minutes: id,
      version: (await latest(id)).id,
      decision: 'approved',
      reason: 'Read and compared',
      away,
    });
  const told = async (id: string, kind: string) =>
    (
      await db
        .select({ to: notification.recipientUserId })
        .from(notification)
        .where(and(eq(notification.targetId, id), eq(notification.kind, kind)))
    ).map((row) => row.to);
  const words = async (id: string) =>
    (await getMinutes(db, people.secretary, id))!.latest.decideReason;
  const listed = async (actor: Actor, id: string) =>
    (await listMinutesToStandIn(db, actor)).find((row) => row.id === id);

  it('the Membership Director says why, reads only what waits, and the President is told', async () => {
    const secret = await paper(people.secretary);
    const { id, file } = await start({ attach: secret, attachLabel: 'Private paper' });
    const { membership } = people;
    expect(await opens(membership, file)).toBe(false);
    expect(await listed(membership, id)).toBeUndefined();
    const before = await countMinutesToStandIn(db, membership);
    await send(id);
    expect(await countMinutesToStandIn(db, membership)).toBe(before + 1);
    expect(await told(id, 'minutes.approval_waiting')).not.toContain(membership.userId);
    // Everything that the decision covers, and nothing else of Governance.
    expect(await listed(membership, id)).toMatchObject({
      presidentCan: true,
      papers: [{ fileId: secret, isPrivate: true }],
    });
    expect(await opens(membership, file)).toBe(true);
    expect(await opens(membership, secret)).toBe(true);
    await expect(getMinutes(db, membership, id)).rejects.toThrow('not_allowed');
    await expect(listMinutes(db, membership, all)).rejects.toThrow('not_allowed');
    await expect(listDecisions(db, membership, all)).rejects.toThrow('not_allowed');

    await expect(standIn(id, membership)).rejects.toThrow('reason_away');
    await expect(
      standIn(id, { ...membership, confirmedAt: null }, 'The President travels'),
    ).rejects.toThrow('confirmation_needed');
    await standIn(id, membership, 'The President travels');
    expect((await latest(id)).approvedAt).not.toBeNull();
    expect(await words(id)).toBe(
      'Read and compared (Standing in for the President: The President travels)',
    );
    expect(await told(id, 'minutes.stand_in')).toContain(people.president.userId);
    // The reading ends with the decision.
    expect(await opens(membership, file)).toBe(false);
    expect(await opens(membership, secret)).toBe(false);
    expect(await listed(membership, id)).toBeUndefined();
  });

  it('a Secretary can, but never one who wrote or sent them', async () => {
    const { id } = await start();
    const sender = await as('secretary');
    await send(id, sender);
    for (const actor of [people.secretary, sender]) {
      expect(await listed(actor, id)).toBeUndefined();
      await expect(standIn(id, actor, 'The President travels')).rejects.toThrow('own_minutes');
    }
    const free = await as('secretary');
    const seen = (await getMinutes(db, people.secretary, id))!.deciders;
    expect(seen.others).toEqual(expect.arrayContaining([free.userId, people.membership.userId]));
    expect(seen.others).not.toContain(sender.userId);
    await standIn(id, free, 'The President travels');
    expect((await latest(id)).approvedAt).not.toBeNull();
  });

  it('needs no reason, and is asked for at once, when the President wrote them or nobody holds the office', async () => {
    const vacant = await start();
    const writer = await as('secretary');
    const own = await start({}, writer);
    const versions = { vacant: (await latest(vacant.id)).id, own: (await latest(own.id)).id };
    const undo = new Error('undo');
    const held = async (tx: Transaction, minutes: string, version: string) => {
      const inside = tx as unknown as typeof db;
      await submitMinutes(inside, people.secretary, { minutes, version, reason: 'Ready to read' });
      const asked = await tx
        .select({ to: notification.recipientUserId })
        .from(notification)
        .where(
          and(
            eq(notification.targetId, minutes),
            eq(notification.kind, 'minutes.approval_waiting'),
          ),
        );
      expect(asked.map((row) => row.to)).toContain(people.membership.userId);
      expect(asked.map((row) => row.to)).not.toContain(people.secretary.userId);
      const waiting = await listMinutesToStandIn(inside, people.membership);
      expect(waiting.find((row) => row.id === minutes)).toMatchObject({ presidentCan: false });
      const decide = { minutes, version, decision: 'approved', reason: 'Read and compared' };
      return {
        decide: (actor: Actor) => decideMinutes(inside, actor, decide),
        words: async () =>
          (await getMinutes(inside, people.secretary, minutes))!.latest.decideReason,
      };
    };
    // Undone at the end: a term of office that ended can never be given back.
    await expect(
      db.transaction(async (tx) => {
        await tx
          .update(roleAssignment)
          .set({ revokedAt: new Date(), revokedBy: people.secretary.userId, revokeReason: 'Test' })
          .where(and(eq(roleAssignment.role, 'president'), isNull(roleAssignment.revokedAt)));
        const first = await held(tx, vacant.id, versions.vacant);
        await first.decide(people.membership);
        expect(await first.words()).toContain('nobody holds the office');

        // Somebody wrote the minutes as Secretary and is President now.
        await tx
          .insert(roleAssignment)
          .values({ userId: writer.userId, role: 'president', grantReason: 'Test' });
        const second = await held(tx, own.id, versions.own);
        await expect(second.decide({ ...writer, roles: ['president'] })).rejects.toThrow(
          'own_minutes',
        );
        await second.decide(people.membership);
        expect(await second.words()).toContain('the President had a part in these minutes');
        throw undo;
      }),
    ).rejects.toBe(undo);
  });
});

describe('what the Board can read', () => {
  it('is the newest approved version that was opened to it, without private attachments', async () => {
    const [open, secret] = [await paper(people.secretary), await paper(people.secretary)];
    const { id, title, file } = await start({
      audience: 'board',
      attach: open,
      attachLabel: 'Open paper',
      attachUse: 'shared',
    });
    await saveMinutes(
      db,
      people.secretary,
      await next(id, { attach: secret, attachLabel: 'Secret paper' }),
    );
    const boardSees = async () => (await listSharedMinutes(db, people.board, find(title))).rows;
    expect(await boardSees()).toEqual([]);
    await send(id);
    expect(await boardSees()).toEqual([]);
    expect(await opens(people.board, file)).toBe(false);
    await answer(id);

    const [row] = await boardSees();
    expect(row!.papers.map((one) => one.label)).toEqual(['Open paper']);
    expect(JSON.stringify(row)).not.toContain('Secret');
    for (const actor of [people.board, people.vice]) {
      expect(await opens(actor, file)).toBe(true);
      expect(await opens(actor, open)).toBe(true);
      expect(await opens(actor, secret)).toBe(false);
    }
    expect(await opens(people.president, secret)).toBe(true);

    // A correction with another document: the Board keeps the approved one until the new one is approved.
    const corrected = await paper(people.secretary);
    await saveMinutes(db, people.secretary, await next(id, { file: corrected }));
    await send(id);
    expect([await opens(people.board, file), await opens(people.board, corrected)]).toEqual([
      true,
      false,
    ]);
    await answer(id);
    expect([await opens(people.board, file), await opens(people.board, corrected)]).toEqual([
      false,
      true,
    ]);

    // Closed at once, and opened again only by a new approval.
    await expect(
      closeToBoard(db, people.board, { minutes: id, reason: 'Not mine to do' }),
    ).rejects.toThrow('not_allowed');
    await closeToBoard(db, people.president, { minutes: id, reason: 'Names a member' });
    expect(await boardSees()).toEqual([]);
    for (const one of [file, open, corrected]) expect(await opens(people.board, one)).toBe(false);
    await expect(
      closeToBoard(db, people.secretary, { minutes: id, reason: 'Once more' }),
    ).rejects.toThrow('not_shared');
    await saveMinutes(db, people.secretary, await next(id));
    await send(id);
    await answer(id);
    expect(await boardSees()).toHaveLength(1);

    // A newer approved version for the officers alone closes it too.
    await saveMinutes(db, people.secretary, await next(id, { audience: 'officers' }));
    await send(id);
    await answer(id);
    expect(await boardSees()).toEqual([]);
    expect(await opens(people.board, corrected)).toBe(false);
  });

  it('never holds a trace of anything else, also in a search', async () => {
    const { id, title } = await approved();
    const word = randomUUID().slice(0, 8);
    await recordDecision(db, people.secretary, {
      minutes: (await latest(id)).id,
      summary: `Invented decision ${word}`,
      decidedOn: '2026-02-03',
      status: 'open',
    });
    for (const q of [title, word, 'Invented decision'])
      expect(
        (await listSharedMinutes(db, people.board, find(q))).rows.map((row) => row.id),
      ).not.toContain(id);
    expect((await listSharedDecisions(db, people.board, find(word))).total).toBe(0);
    expect((await listMinutes(db, people.secretary, find(word))).rows.map((row) => row.id)).toEqual(
      [id],
    );
  });
});

describe('access', () => {
  const calls = (actor: Actor, id: string): Record<string, () => Promise<unknown>> => ({
    listMinutes: () => listMinutes(db, actor, all),
    getMinutes: () => getMinutes(db, actor, id),
    listOpenings: () => listOpenings(db, actor, id),
    countWaiting: () => countWaitingMinutes(db, actor),
    save: () => start({}, actor),
    papers: () => listFreePapers(db, actor),
    owners: () => listPossibleOwners(db, actor),
    submit: () => send(id, actor),
    withdraw: () => withdrawMinutes(db, actor, { minutes: id, version: id }),
    decide: () => answer(id, 'approved', actor),
    close: () => closeToBoard(db, actor, { minutes: id, reason: 'For a test' }),
    listDecisions: () => listDecisions(db, actor, all),
    getDecision: () => getDecision(db, actor, 'SAMPLE-DEC-1'),
    cite: () => listMinutesToCite(db, actor),
    approvals: () => listApprovals(db, actor, all),
    record: () => recordDecision(db, actor, {}),
    link: () => linkDecision(db, actor, {}),
    unlink: () => endDecisionLink(db, actor, {}),
    export: () => exportDecisions(db, actor, { reason: 'For a test' }),
    standIns: () => listMinutesToStandIn(db, actor),
    countStandIns: () => countMinutesToStandIn(db, actor),
    boardMinutes: () => listSharedMinutes(db, actor, all),
    boardDecisions: () => listSharedDecisions(db, actor, all),
  });
  const standsIn = ['decide', 'standIns', 'countStandIns'];
  const secretary = [
    ...standsIn,
    'listMinutes',
    'getMinutes',
    'countWaiting',
    'save',
    'papers',
    'owners',
    'submit',
    'withdraw',
    'close',
    'listDecisions',
    'getDecision',
    'cite',
    'approvals',
    'record',
    'link',
    'unlink',
    'export',
  ];
  const president = [
    'listMinutes',
    'getMinutes',
    'listOpenings',
    'countWaiting',
    'decide',
    'close',
    'listDecisions',
    'getDecision',
    'approvals',
  ];
  const board = ['boardMinutes', 'boardDecisions'];
  const may: Partial<Record<Role, string[]>> = {
    secretary,
    president,
    membership_director: standsIn,
    vice_president: board,
    board_member: board,
  };

  it('is refused to everyone who is not named, for every call', async () => {
    const { file } = await approved({ audience: 'board' });
    for (const role of roles) {
      const actor = await as(role);
      // Approved minutes are closed to whoever only stands in.
      const reads = may[role] !== undefined && role !== 'membership_director';
      expect(await opens(actor, file), role).toBe(reads);
      // Without the second step of signing in, none of it opens.
      expect(await opens({ ...actor, mfaVerified: false }, file), role).toBe(false);
      // Some of these calls close the meeting, so each role gets a fresh one.
      const { id } = await approved({ audience: 'board' });
      for (const [name, call] of Object.entries(calls(actor, id))) {
        const refused = await call().then(
          () => false,
          (error: { code?: string }) => error.code === 'not_allowed',
        );
        expect(refused, `${role} ${name}`).toBe(!may[role]?.includes(name));
      }
    }
    expect(await opens(null as unknown as Actor, file)).toBe(false);
  });

  it('ends for everyone while minutes are closed', async () => {
    const { id, file } = await approved({ audience: 'board' });
    const loose = await paper(people.secretary);
    settings.current = { MINUTES_MODE: 'closed' };
    for (const actor of [people.secretary, people.president, people.board]) {
      expect(await opens(actor, file)).toBe(false);
      expect(await opens(actor, loose)).toBe(false);
    }
    await expect(listMinutes(db, people.secretary, all)).rejects.toThrow('closed');
    await expect(listSharedMinutes(db, people.board, all)).rejects.toThrow('closed');
    await expect(exportDecisions(db, people.secretary, { reason: 'For a test' })).rejects.toThrow(
      'closed',
    );
    expect(await decisionsAbout(db, people.finance, 'fee_schedule', id)).toEqual([]);
    expect(
      await receiveUpload(db, people.secretary, { kind: 'minutes', name: 'a.pdf', bytes: pdf() }),
    ).toEqual({ ok: false, problem: 'unavailable' });
  });
});

describe('decisions', () => {
  const word = () => `Invented decision ${randomUUID().slice(0, 8)}`;
  const record = async (minutes: string, more: Record<string, unknown> = {}) =>
    recordDecision(db, people.secretary, {
      minutes: (await latest(minutes)).id,
      summary: word(),
      decidedOn: '2026-02-03',
      status: 'open',
      ...more,
    });
  const idOf = async (reference: string) =>
    (
      await db
        .select({ id: decision.id })
        .from(decision)
        .where(eq(decision.reference, reference))
        .orderBy(desc(decision.version))
    )[0]!.id;

  it('come from approved minutes only, and keep their versions', async () => {
    const draft = await start();
    await expect(record(draft.id)).rejects.toThrow('needs_approved_minutes');
    const { id } = await approved();
    const reference = await record(id, { owner: people.secretary.userId, dueOn: '2026-04-01' });
    expect(reference).toMatch(/^DEC-\d{5}$/);
    const first = await idOf(reference);
    const change = { decision: first, status: 'done', note: 'It was carried out' };
    await record(id, change);
    await expect(record(id, change)).rejects.toThrow('changed');
    await expect(record(id, { decision: await idOf(reference), status: 'done' })).rejects.toThrow(
      'invalid_input',
    );
    const found = (await getDecision(db, people.president, reference))!;
    expect(found.versions.map((one) => [one.version, one.status, one.note])).toEqual([
      [2, 'done', 'It was carried out'],
      [1, 'open', null],
    ]);
    expect(await history('decision', reference)).toEqual([
      'decision.recorded',
      'decision.changed',
      'decision.viewed',
    ]);
  });

  it('follow their minutes: the Board reads one only while it can read the minutes it names', async () => {
    const { id } = await approved({ audience: 'board' });
    const summary = word();
    const reference = await record(id, { summary });
    const seen = async () => (await listSharedDecisions(db, people.board, find(summary))).total;
    expect(await seen()).toBe(1);
    // A corrected version may have left the matter out, so the decision waits until someone names the new one.
    await saveMinutes(db, people.secretary, await next(id));
    await send(id);
    await answer(id);
    expect(await seen()).toBe(0);
    await record(id, { decision: await idOf(reference), summary, note: 'Names the new minutes' });
    expect(await seen()).toBe(1);
    await closeToBoard(db, people.secretary, { minutes: id, reason: 'Names a member' });
    expect(await seen()).toBe(0);
  });

  it('are found by words, status and day, and a wildcard is only a letter', async () => {
    const { id, title } = await approved({ heldOn: '2026-01-15' });
    const summary = word();
    await record(id, { summary, decidedOn: '2026-01-15', status: 'in_progress' });
    const total = async (q: string, more = {}) =>
      (await listDecisions(db, people.secretary, find(q, more))).total;
    expect(await total(summary)).toBe(1);
    expect(await total(title)).toBe(1);
    expect(await total(summary, { status: 'in_progress' })).toBe(1);
    expect(await total(summary, { status: 'done' })).toBe(0);
    expect(await total(summary, { from: '2026-01-15', to: '2026-01-15' })).toBe(1);
    expect(await total(summary, { from: '2026-01-16' })).toBe(0);
    expect(await total('%')).toBe(0);
    expect((await listMinutes(db, people.secretary, find(title, { to: '2026-01-14' }))).total).toBe(
      0,
    );
    expect(readFilter({ from: 'x', status: 'x', page: '-1' }, ['done'])).toEqual({
      q: '',
      status: '',
      from: null,
      to: null,
      page: 1,
    });
  });

  it('are joined to an approval, and its staff read no more than the number, day, status and note', async () => {
    const { id } = await approved();
    const summary = word();
    const reference = await record(id, { summary });
    const { rows } = await db.execute<{ reference: string }>(
      sql`select a.reference from application a join application_change c on c.application_id = a.id
        where c.to_status = 'approved' and a.reference like 'SAMPLE-%' limit 1`,
    );
    const application = rows[0]!.reference;
    const link = { reference, number: application, note: 'The Board noted it' };
    await linkDecision(db, people.secretary, link);
    await expect(linkDecision(db, people.secretary, link)).rejects.toThrow('already_linked');
    const membership = await as('membership_support');
    const read = async () =>
      (await decisionsAbout(db, membership, 'application', application)).filter(
        (one) => one.reference === reference,
      );
    expect(await read()).toEqual([
      {
        id: expect.any(String),
        reference,
        decidedOn: '2026-02-03',
        status: 'open',
        note: 'The Board noted it',
      },
    ]);
    for (const actor of [people.member, people.finance, people.board, people.it])
      await expect(decisionsAbout(db, actor, 'application', application)).rejects.toThrow(
        'not_allowed',
      );

    // An approval of fees, found by its number in the list. A request about money of a person cannot be joined.
    // Other test files may have added many, so the pages are read until it is there.
    const answered = async (kind: string) => {
      for (let page = 1; ; page++) {
        const filter = { ...find('', { status: 'Finance' }), page };
        const { rows } = await listApprovals(db, people.secretary, filter);
        const found = rows.find((row) => row.kind === kind);
        if (found) return found;
        expect(rows.length, `no ${kind}`).toBeGreaterThan(0);
      }
    };
    const fees = await answered('fee_schedule');
    const money = await answered('payment_match');
    await linkDecision(db, people.secretary, { ...link, number: fees.number });
    await expect(
      linkDecision(db, people.secretary, { ...link, number: money.number }),
    ).rejects.toThrow('approval_not_found');
    const { rows: schedules } = await db.execute<{ id: string }>(
      sql`select f.id from fee_schedule f join decision_link l on l.approval_request_id = f.approval_request_id
        join decision d on d.id = l.decision_id where d.reference = ${reference}`,
    );
    expect(
      await decisionsAbout(db, people.finance, 'fee_schedule', schedules[0]!.id),
    ).toMatchObject([{ reference }]);

    const joined = (await getDecision(db, people.secretary, reference))!.links;
    expect(joined.map((one) => one.number)).toEqual([application, fees.number]);
    const [first] = joined;
    await endDecisionLink(db, people.secretary, { link: first!.id, reason: 'Joined by mistake' });
    expect(await read()).toEqual([]);
    expect((await getDecision(db, people.secretary, reference))!.links).toHaveLength(2);
  });

  it('are joined to an event and to its list of people who qualify', async () => {
    const reference = await record((await approved()).id);
    const { rows } = await db.execute<{ event: string; request: string }>(
      sql`select b.event_id as event, b.approval_request_id as request from certificate_batch b
        join approval_decision d on d.request_id = b.approval_request_id limit 1`,
    );
    const number = `REQ-${rows[0]!.request.replaceAll('-', '').slice(0, 12).toUpperCase()}`;
    await linkDecision(db, people.secretary, { reference, number, note: 'The Board noted it' });
    const education = await as('education_team');
    expect(await decisionsAbout(db, education, 'event', rows[0]!.event)).toContainEqual(
      expect.objectContaining({ reference }),
    );
  });
});

it('lists approvals of the portal without a name, a reason or evidence', async () => {
  const { rows, total } = await listApprovals(db, people.president, all);
  expect(total).toBeGreaterThan(5);
  expect(Object.keys(rows[0]!).sort()).toEqual(
    ['area', 'at', 'id', 'kind', 'number', 'office', 'result'].sort(),
  );
  const everything: string[] = [];
  for (let page = 1; everything.length < total; page++)
    everything.push(
      ...(await listApprovals(db, people.president, { ...all, page })).rows.map((row) => row.kind),
    );
  expect(everything).not.toContain('minutes');
  expect(everything).not.toContain('access_change');
  const number = rows.find((row) => row.number.startsWith('REQ-'))!.number;
  expect((await listApprovals(db, people.president, find(number))).total).toBeGreaterThan(0);
});

describe('the download of the register', () => {
  it('is for the Secretary, needs a reason and a confirmation, and is recorded', async () => {
    const { id } = await approved();
    const summary = `=Invented ${randomUUID().slice(0, 8)}`;
    await recordDecision(db, people.secretary, {
      minutes: (await latest(id)).id,
      summary,
      decidedOn: '2026-02-03',
      status: 'open',
    });
    for (const [actor, input, problem] of [
      [people.president, { reason: 'For a test' }, 'not_allowed'],
      [people.board, { reason: 'For a test' }, 'not_allowed'],
      [people.secretary, { reason: '' }, 'invalid_input'],
      [{ ...people.secretary, confirmedAt: null }, { reason: 'For a test' }, 'confirmation_needed'],
    ] as const)
      await expect(exportDecisions(db, actor, input)).rejects.toThrow(problem);
    const text = await exportDecisions(db, people.secretary, {
      reason: 'For a test',
      status: 'open',
      from: '2026-02-03',
      to: '2026-02-03',
    });
    expect(text).toContain(summary);
    // A spreadsheet must not run it.
    expect(text).not.toMatch(new RegExp(`(^|,)"?${summary}`, 'm'));
    expect(text).not.toContain('SAMPLE-DEC');
    const [event] = await db
      .select()
      .from(auditEvent)
      .where(
        and(
          eq(auditEvent.action, 'export.created'),
          eq(auditEvent.actorId, people.secretary.userId),
        ),
      )
      .orderBy(desc(auditEvent.id))
      .limit(1);
    expect(event).toMatchObject({
      targetId: 'decision_register',
      reason: 'For a test',
      metadata: { status: 'open', from: '2026-02-03', to: '2026-02-03' },
    });
  });
});

it('records what was looked at, and never the words that were searched', async () => {
  const secret = `Private words ${randomUUID()}`;
  await listMinutes(db, people.secretary, find(secret));
  await listDecisions(db, people.secretary, find(secret));
  await listSharedMinutes(db, people.board, find(secret));
  const events = await db
    .select()
    .from(auditEvent)
    .where(inArray(auditEvent.action, ['minutes.listed', 'decision.listed']));
  expect(events.length).toBeGreaterThanOrEqual(3);
  expect(events.some((event) => event.metadata?.searched === true)).toBe(true);
  expect(JSON.stringify(events.map((event) => event.metadata))).not.toContain('Private words');
});
