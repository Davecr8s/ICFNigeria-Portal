import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerInvite,
  cancelInvite,
  decideMemberRequest,
  getMember,
  getOwnInvite,
  getOwnRecord,
  inviteMember,
  listMembers,
  listStatusRequests,
  requestMemberChange,
  requestOwnChange,
  withdrawMemberRequest,
  type ChapterStatus,
} from '@/modules/identity';
import { confirmEmailChange, requestOwnEmailChange } from '@/platform/auth/email-change';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  account,
  affiliationClaim,
  auditEvent,
  chapterStatusChange,
  chapterStatuses,
  emailChange,
  feeSchedule,
  invoice,
  member,
  memberInvite,
  memberMerge,
  memberRequest,
  membershipTerm,
  notification,
  user,
  verifiedGlobalId,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import { createScanner } from '@/platform/files/scanner';
import { receiveUpload } from '@/platform/files/upload';
import { stopSender } from '@/platform/jobs/client';
import { createDelivery } from '@/platform/messages/deliver';
import { getActiveRoles } from '@/platform/permissions/active-roles';
import type { Actor, Permission } from '@/platform/permissions/policy';
import { decideRecord } from '@/platform/permissions/records';
import { roles, type Role } from '@/platform/permissions/roles';
import { decideOwnInStanding, type Standing } from '@/platform/permissions/standing';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { createSampleAccounts, createSampleRecords } from '../../scripts/sample-data';
import { actorWith } from '../actor';
import { pdf } from '../sample-files';
import { createPerson, sessionsOf, signIn } from './people';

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
let president: Actor;
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-identity-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
  await createSampleAccounts(db, 'not-a-usable-hash');
  await createSampleRecords(db);
});
beforeEach(async () => {
  settings.current = { STATUS_CHANGES_MODE: 'open', INVITATIONS_MODE: 'open' };
  [director, support, president] = await Promise.all([
    as('membership_director'),
    as('membership_support'),
    as('president'),
  ]);
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const tag = () => randomUUID().slice(0, 8).toUpperCase();
const reason = 'A good reason';
const refused = (code: string) => expect.objectContaining({ code });
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** An invented member. Pending ones have no Chapter ID unless one is asked for. */
async function person(
  status: ChapterStatus = 'active',
  more: { userId?: string; name?: string; chapterId?: string | null; term?: boolean } = {},
) {
  const [row] = await db
    .insert(member)
    .values({
      fullName: more.name ?? `Person ${tag()} Example`,
      userId: more.userId,
      chapterId:
        more.chapterId === undefined ? (status === 'pending' ? null : tag()) : more.chapterId,
    })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  if (more.term ?? status === 'active')
    await db
      .insert(membershipTerm)
      .values({ memberId: row!.id, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
  return { ...row!, chapterStatus: status };
}
/** A member who can sign in. */
async function signedMember(status: ChapterStatus = 'active', term?: boolean) {
  const actor = await as('member');
  return { actor, row: await person(status, { userId: actor.userId, term }) };
}
async function document(actor: Actor) {
  const result = await receiveUpload(
    db,
    actor,
    { kind: 'credential', name: 'proof.pdf', bytes: pdf() },
    storage,
  );
  if (!result.ok) throw new Error(result.problem);
  await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(result);
  return result.fileId;
}
const ask = (id: string, kind: string, more: object = {}, actor = support) =>
  requestMemberChange(db, actor, { member: id, kind, reason, ...more });
const decide = (request: string, actor = director, decision = 'approved') =>
  decideMemberRequest(db, actor, { request, decision, reason });
const globalId = (value: string, more: object = {}) => ({
  value,
  validUntil: day(200),
  evidenceOn: day(-1),
  ...more,
});
const read = async (id: string) => (await db.select().from(member).where(eq(member.id, id)))[0]!;
const verifiedOf = async (id: string) =>
  (
    await db
      .select()
      .from(verifiedGlobalId)
      .where(and(eq(verifiedGlobalId.memberId, id), isNull(verifiedGlobalId.endedAt)))
  ).map((row) => row.globalId);
const actionsAbout = async (id: string) =>
  (
    await db
      .select({ action: auditEvent.action, metadata: auditEvent.metadata })
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, 'member'), eq(auditEvent.targetId, id)))
      .orderBy(auditEvent.id)
  ).map((row) => row);
const names = async (id: string) => (await actionsAbout(id)).map((row) => row.action);
const messagesTo = async (id: string) =>
  (
    await db
      .select({ kind: notification.kind })
      .from(notification)
      .where(eq(notification.recipientUserId, id))
  ).map((row) => row.kind);

/** Delivers one message to memory. Returns the address it went to and its words. */
async function deliver(kind: string, about: string) {
  const [row] = await db
    .select()
    .from(notification)
    .where(and(eq(notification.kind, kind), eq(notification.targetId, about)));
  let sent: { to: string; text: string } | undefined;
  await createDelivery(db, {
    send: async (message) => void (sent = { to: message.to, text: message.text }),
  })({ notificationId: row!.id });
  return sent;
}
const tokenIn = (text: string) => /email-change\?token=([\w-]+)/.exec(text)![1]!;

describe('who may do what', () => {
  it('refuses every other role, for every command and query', async () => {
    const { id } = await person();
    const request = await ask(id, 'global_id', globalId(tag()));
    const status = await ask(id, 'chapter_status', { value: 'suspended' }, director);
    const calls: [string, Role[], (actor: Actor) => Promise<unknown>][] = [
      [
        'list',
        ['membership_director', 'membership_support'],
        (actor) => listMembers(db, actor, { q: '', status: '', page: 1 }),
      ],
      [
        'detail',
        ['membership_director', 'membership_support'],
        (actor) => getMember(db, actor, id),
      ],
      [
        'prepare',
        ['membership_director', 'membership_support'],
        (actor) => ask(id, 'credential', { value: 'ACC' }, actor),
      ],
      [
        'status',
        ['membership_director'],
        (actor) => ask(id, 'chapter_status', { value: 'closed' }, actor),
      ],
      ['approve', ['membership_director'], (actor) => decide(request, actor)],
      ['approve status', ['president'], (actor) => decide(status, actor)],
      ['status list', ['president'], (actor) => listStatusRequests(db, actor)],
      [
        'invite',
        ['membership_director'],
        (actor) => inviteMember(db, actor, { member: id, email: `${tag()}@example.test`, reason }),
      ],
      ['cancel', ['membership_director'], (actor) => cancelInvite(db, actor, { member: id })],
    ];
    for (const role of roles) {
      const actor = await as(role);
      for (const [name, may, call] of calls)
        if (!may.includes(role))
          await expect(call(actor), `${role} ${name}`).rejects.toEqual(refused('not_allowed'));
    }
    expect(await names(id)).toEqual(['member_request.opened', 'member_request.opened']);
  });

  it('keeps approval away from the person who asked, the member, and an old confirmation', async () => {
    const own = await signedMember();
    const both = actorWith(['membership_director', 'member'], { userId: own.actor.userId });
    await expect(ask(own.row.id, 'credential', { value: 'ACC' }, both)).rejects.toEqual(
      refused('own_record'),
    );
    const mine = await ask(own.row.id, 'credential', { value: 'ACC' }, director);
    await expect(decide(mine)).rejects.toEqual(refused('own_request'));
    await expect(
      decide(mine, { ...(await as('membership_director')), confirmedAt: null }),
    ).rejects.toEqual(refused('confirmation_needed'));
    // Taken away after the page was opened.
    await expect(
      decide(mine, actorWith(['membership_director'], { userId: (await createPerson()).id })),
    ).rejects.toEqual(refused('not_allowed'));
    const view = await getMember(db, director, own.row.id);
    expect(view!.requests[0]).toMatchObject({ canDecide: false, blockedBy: 'own_request' });
  });

  it('closes a member to other members, and shows them nothing that staff wrote', async () => {
    const one = await signedMember();
    const two = await signedMember();
    expect(await decideRecord(db, one.actor, 'profile', one.row.id)).toBe('allowed');
    expect(await decideRecord(db, two.actor, 'profile', one.row.id)).toBe('denied');
    await ask(one.row.id, 'credential', { value: 'ACC', reason: 'A private note' });
    const own = await getOwnRecord(db, one.actor);
    expect(own!.chapterId).toBe(one.row.chapterId);
    expect(JSON.stringify(own)).not.toContain('private note');
    expect(await getOwnRecord(db, await as('member'))).toBeNull();
  });
});

describe('protected details', () => {
  it('changes a Global ID and keeps the Chapter ID, the history and the invoices', async () => {
    const { actor, row } = await signedMember();
    const [schedule] = await db
      .select()
      .from(feeSchedule)
      .where(eq(feeSchedule.status, 'approved'));
    const [bill] = await db
      .insert(invoice)
      .values({
        reference: `T-${tag()}`,
        memberId: row.id,
        feeScheduleId: schedule!.id,
        currency: 'NGN',
        totalMinor: 100n,
        createdBy: director.userId,
      })
      .returning();
    const [first, second] = [tag(), tag()];
    await decide(await ask(row.id, 'global_id', globalId(first)));
    const file = await document(actor);
    const request = await requestOwnChange(db, actor, {
      kind: 'global_id',
      reason,
      file,
      ...globalId(` ${second.toLowerCase()} `),
    });
    const waiting = (await getMember(db, director, row.id))!.requests[0]!;
    expect(waiting).toMatchObject({
      oldValue: first,
      value: second,
      byMember: true,
      holds: [],
      canDecide: true,
    });
    expect(await verifiedOf(row.id)).toEqual([first]);
    await decide(request);

    expect(await verifiedOf(row.id)).toEqual([second]);
    expect(await read(row.id)).toMatchObject({ chapterId: row.chapterId, chapterStatus: 'active' });
    const view = (await getMember(db, director, row.id))!;
    expect(view.global).toMatchObject({ status: 'valid', verified: second });
    expect(view.global.finding).toMatchObject({ reportDate: day(-1), validUntil: day(200) });
    expect(view.history.map((event) => event.what)).toContain(`ICF Global ID ${first} ended`);
    expect(await db.select().from(invoice).where(eq(invoice.id, bill!.id))).toMatchObject([
      { memberId: row.id },
    ]);
    expect(await names(row.id)).toEqual([
      'member_request.opened',
      'member_request.approved',
      'member_request.opened',
      'member_request.approved',
    ]);
    expect(await messagesTo(actor.userId)).toContain('member.request_decided');
    // The Chapter ID itself cannot be written, whoever tries.
    await expect(
      db.update(member).set({ chapterId: tag() }).where(eq(member.id, row.id)),
    ).rejects.toThrow();
  });

  it('keeps the Chapter ID through a new credential, a renewed Global ID and a removed one', async () => {
    const row = await person();
    const id = tag();
    await decide(
      await ask(row.id, 'global_id', globalId(id, { validUntil: day(-10), evidenceOn: day(-20) })),
    );
    expect((await getMember(db, director, row.id))!.global.status).toBe('expired');
    await decide(await ask(row.id, 'global_id', globalId(id)));
    expect((await getMember(db, director, row.id))!.global.status).toBe('valid');
    expect(await db.$count(verifiedGlobalId, eq(verifiedGlobalId.memberId, row.id))).toBe(1);
    for (const value of ['ACC', 'PCC']) await decide(await ask(row.id, 'credential', { value }));
    expect((await getMember(db, director, row.id))!.credentials.map((c) => c.credential)).toEqual([
      'PCC',
    ]);
    await decide(await ask(row.id, 'global_id_end'));
    const view = (await getMember(db, director, row.id))!;
    expect(view.global).toMatchObject({ status: 'not_claimed', verified: null });
    expect(view.chapterId).toBe(row.chapterId);
  });

  it('refuses a tier change, a future report, and a change without a document from the member', async () => {
    const { actor, row } = await signedMember();
    await expect(ask(row.id, 'tier', { value: 'Gold' })).rejects.toEqual(refused('tier_not_open'));
    await expect(ask(row.id, 'global_id', globalId(tag(), { evidenceOn: day(2) }))).rejects.toEqual(
      refused('invalid_input'),
    );
    const own = { kind: 'credential', value: 'ACC', reason };
    await expect(requestOwnChange(db, actor, own)).rejects.toEqual(refused('invalid_file'));
    const theirs = await document(await as('member'));
    await expect(requestOwnChange(db, actor, { ...own, file: theirs })).rejects.toEqual(
      refused('invalid_file'),
    );
    for (const kind of [
      'chapter_status',
      'merge',
      'link_account',
      'recover_email',
      'global_id_end',
    ])
      await expect(requestOwnChange(db, actor, { ...own, kind }), kind).rejects.toEqual(
        refused('not_allowed'),
      );
    const file = await document(actor);
    await requestOwnChange(db, actor, { ...own, file });
    await expect(
      requestOwnChange(db, actor, { ...own, file: await document(actor) }),
    ).rejects.toEqual(refused('already_requested'));
    expect((await decideFile(db, support, file)).decision).toBe('allowed');
    expect((await decideFile(db, president, file)).decision).toBe('denied');
    expect((await decideFile(db, (await signedMember()).actor, file)).decision).toBe('denied');
  });

  it('gives one Global ID to one member, however many approvals arrive together', async () => {
    const [one, two] = [await person(), await person()];
    const id = tag();
    const requests = [
      await ask(one.id, 'global_id', globalId(id)),
      await ask(two.id, 'global_id', globalId(id)),
    ];
    const results = await Promise.allSettled(requests.map((request) => decide(request)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect([...(await verifiedOf(one.id)), ...(await verifiedOf(two.id))]).toEqual([id]);
    const loser = (await verifiedOf(one.id)).length ? two : one;
    expect((await getMember(db, director, loser.id))!.requests[0]!.holds).toEqual([
      'global_id_elsewhere',
    ]);
    expect(await names(loser.id)).toContain('member_request.held');
  });

  it('applies a request once when two people approve it at the same moment', async () => {
    const row = await person();
    const request = await ask(row.id, 'global_id', globalId(tag()));
    const results = await Promise.allSettled([
      decide(request),
      decide(request, await as('membership_director')),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await verifiedOf(row.id)).toHaveLength(1);
  });

  it('holds a request when the record changed after it was made', async () => {
    const row = await person();
    const request = await ask(row.id, 'global_id', globalId(tag()));
    await db.insert(verifiedGlobalId).values({
      memberId: row.id,
      globalId: tag(),
      evidence: 'test',
      verifiedBy: support.userId,
    });
    await expect(decide(request)).rejects.toEqual(refused('held'));
    await withdrawMemberRequest(db, support, { request });
    await expect(decide(request)).rejects.toEqual(refused('not_open'));
    await expect(withdrawMemberRequest(db, support, { request })).rejects.toEqual(
      refused('not_open'),
    );
  });
});

describe('Chapter status', () => {
  it('allows only the draft steps, through a request that the President approves', async () => {
    const allowed = [
      'active>suspended',
      'active>closed',
      'lapsed>closed',
      'suspended>active',
      'suspended>closed',
    ];
    for (const from of chapterStatuses)
      for (const to of chapterStatuses) {
        const step = `${from}>${to}`;
        const row = await person(from);
        if (!allowed.includes(step)) {
          await expect(
            ask(row.id, 'chapter_status', { value: to }, director),
            step,
          ).rejects.toEqual(
            refused(
              to === 'active' && ['pending', 'lapsed'].includes(from)
                ? 'needs_payment'
                : 'not_possible',
            ),
          );
          continue;
        }
        const request = await ask(row.id, 'chapter_status', { value: to }, director);
        await expect(decide(request, await as('membership_director')), step).rejects.toEqual(
          refused('not_allowed'),
        );
        await decide(request, president);
        expect(await read(row.id), step).toMatchObject({
          chapterStatus: to,
          chapterId: row.chapterId,
        });
        const [last] = await db
          .select()
          .from(chapterStatusChange)
          .where(eq(chapterStatusChange.requestId, request));
        expect(last).toMatchObject({
          fromStatus: from,
          toStatus: to,
          actorId: president.userId,
          reason,
        });
      }
  });

  it('is refused by the database without its own approved request', async () => {
    const row = await person();
    const other = await person();
    const step = { memberId: row.id, fromStatus: 'active', toStatus: 'suspended', reason } as const;
    await expect(db.insert(chapterStatusChange).values(step)).rejects.toMatchObject({
      cause: { message: expect.stringContaining('approved request') },
    });
    const waiting = await ask(row.id, 'chapter_status', { value: 'suspended' }, director);
    await expect(
      db.insert(chapterStatusChange).values({ ...step, requestId: waiting }),
    ).rejects.toThrow();
    const elsewhere = await ask(other.id, 'chapter_status', { value: 'suspended' }, director);
    await decide(elsewhere, president);
    await expect(
      db.insert(chapterStatusChange).values({ ...step, requestId: elsewhere }),
    ).rejects.toThrow();
    expect((await read(row.id)).chapterStatus).toBe('active');
  });

  it('is closed until the rules are approved, even for a request already waiting', async () => {
    const row = await person();
    const request = await ask(row.id, 'chapter_status', { value: 'closed' }, director);
    settings.current = { STATUS_CHANGES_MODE: 'closed' };
    await expect(decide(request, president)).rejects.toEqual(refused('closed'));
    await expect(
      ask((await person()).id, 'chapter_status', { value: 'closed' }, director),
    ).rejects.toEqual(refused('closed'));
    expect((await read(row.id)).chapterStatus).toBe('active');
  });

  it('shows the evidence for a suspension to the President, and no other document', async () => {
    const row = await person();
    const file = await document(director);
    const request = await ask(row.id, 'chapter_status', { value: 'suspended', file }, director);
    expect((await decideFile(db, president, file)).decision).toBe('allowed');
    const other = await document(support);
    await ask(row.id, 'credential', { value: 'ACC', file: other });
    expect((await decideFile(db, president, other)).decision).toBe('denied');
    const view = (await listStatusRequests(db, president)).open.find(({ id }) => id === request);
    expect(view).toMatchObject({ canDecide: true, oldValue: 'active', value: 'suspended' });
  });

  it('opens what the draft table says, and a change works on the next request', async () => {
    // By hand, from docs/role-matrix.md.
    const table: [Permission, Standing[]][] = [
      ['own_profile:view', ['current', 'waiting', 'ended']],
      ['own_receipt:view', ['current', 'waiting', 'ended']],
      ['own_invoice:view', ['current', 'waiting']],
      ['own_registration:view', ['current']],
      ['own_certificate:view', ['current']],
    ];
    const cases: [ChapterStatus, boolean, Standing][] = [
      ['active', true, 'current'],
      ['active', false, 'waiting'],
      ['pending', false, 'waiting'],
      ['lapsed', false, 'waiting'],
      ['suspended', true, 'ended'],
      ['closed', false, 'ended'],
    ];
    for (const [status, term, standing] of cases) {
      const { actor } = await signedMember(status, term);
      for (const [permission, open] of table)
        expect(
          await decideOwnInStanding(db, actor, permission, actor.userId),
          `${status} ${permission}`,
        ).toBe(open.includes(standing) ? 'allowed' : 'denied');
    }
    const nobody = await as('member');
    for (const [permission] of table)
      expect(await decideOwnInStanding(db, nobody, permission, nobody.userId)).toBe('denied');

    const { actor, row } = await signedMember();
    const may = () => decideOwnInStanding(db, actor, 'own_certificate:view', actor.userId);
    expect(await may()).toBe('allowed');
    await decide(await ask(row.id, 'chapter_status', { value: 'suspended' }, director), president);
    expect(await may()).toBe('denied');
    expect(await messagesTo(actor.userId)).toContain('member.status_changed');
    await decide(await ask(row.id, 'chapter_status', { value: 'active' }, director), president);
    expect(await may()).toBe('allowed');
  });
});

describe('joining duplicates', () => {
  const merge = (kept: string, other: string, basis = 'contact', more: object = {}) =>
    ask(kept, 'merge', { other: other.slice(0, 8).toUpperCase(), basis, ...more });

  it('keeps the member, moves the account and deletes nothing', async () => {
    const kept = await person();
    const applicant = await as('applicant');
    const twin = await person('pending', { userId: applicant.userId });
    const id = tag();
    await db.insert(affiliationClaim).values({ memberId: twin.id, globalId: id });
    await decide(await ask(twin.id, 'global_id', globalId(id)));
    const [schedule] = await db
      .select()
      .from(feeSchedule)
      .where(eq(feeSchedule.status, 'approved'));
    await db.insert(invoice).values({
      reference: `T-${tag()}`,
      memberId: twin.id,
      feeScheduleId: schedule!.id,
      currency: 'NGN',
      totalMinor: 100n,
      createdBy: director.userId,
    });
    const counts = () =>
      Promise.all([db.$count(member), db.$count(invoice, eq(invoice.memberId, twin.id))]);
    const before = await counts();
    await decide(await merge(kept.id, twin.id));

    expect(await counts()).toEqual(before);
    expect(await read(kept.id)).toMatchObject({
      chapterId: kept.chapterId,
      userId: applicant.userId,
      chapterStatus: 'active',
    });
    expect(await read(twin.id)).toMatchObject({
      chapterStatus: 'closed',
      userId: null,
      chapterId: null,
    });
    expect(await verifiedOf(kept.id)).toEqual([id]);
    expect(await getActiveRoles(db, applicant.userId)).toContain('member');
    const [bill] = await db.select().from(invoice).where(eq(invoice.memberId, twin.id));
    const now = actorWith(['applicant', 'member'], { userId: applicant.userId });
    expect(await decideRecord(db, now, 'invoice', bill!.id)).toBe('allowed');
    const view = (await getMember(db, director, kept.id))!;
    expect(view.joinedHere.map((row) => row.duplicateId)).toEqual([twin.id]);
    expect(view.history.map((event) => event.what)).toContain('Chapter status: Closed');
    expect((await getMember(db, director, twin.id))!.joinedTo!.keptId).toBe(kept.id);

    // Nothing more is written to the joined record.
    await expect(ask(twin.id, 'credential', { value: 'ACC' })).rejects.toEqual(
      refused('not_possible'),
    );
    await expect(
      db.insert(affiliationClaim).values({ memberId: twin.id, globalId: tag() }),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining('joined') } });
    await expect(
      db.update(member).set({ userId: applicant.userId }).where(eq(member.id, twin.id)),
    ).rejects.toThrow();
    await expect(db.delete(memberMerge)).rejects.toThrow();
  });

  it('holds and audits every suspicious one, and changes nothing', async () => {
    const verified = async (id: string) => {
      await decide(await ask(id, 'global_id', globalId(tag())));
    };
    const accounts = await Promise.all([as('member'), as('applicant')]);
    const cases: [string, () => Promise<[string, string, string?]>][] = [
      [
        'both_chapter_ids',
        async () => [(await person()).id, (await person('pending', { chapterId: tag() })).id],
      ],
      [
        'keep_the_other',
        async () => [
          (await person('pending')).id,
          (await person('pending', { chapterId: tag() })).id,
        ],
      ],
      [
        'both_were_members',
        async () => [(await person()).id, (await person('lapsed', { chapterId: null })).id],
      ],
      [
        'different_global_ids',
        async () => {
          const [one, two] = [await person(), await person('pending')];
          await verified(one.id);
          await verified(two.id);
          return [one.id, two.id];
        },
      ],
      [
        'both_accounts',
        async () => [
          (await person('active', { userId: accounts[0]!.userId })).id,
          (await person('pending', { userId: accounts[1]!.userId })).id,
        ],
      ],
      [
        'name_or_email_only',
        async () => [(await person()).id, (await person('pending')).id, 'name_or_email'],
      ],
      [
        'document_missing',
        async () => [(await person()).id, (await person('pending')).id, 'document'],
      ],
      [
        'no_shared_global_id',
        async () => [(await person()).id, (await person('pending')).id, 'global_id'],
      ],
    ];
    for (const [hold, make] of cases) {
      const [kept, twin, basis] = await make();
      const before = [await read(kept), await read(twin)];
      const request = await merge(kept, twin, basis);
      await expect(decide(request), hold).rejects.toEqual(refused('held'));
      expect([await read(kept), await read(twin)], hold).toEqual(before);
      const audited = (await actionsAbout(kept)).filter(
        (row) => row.action === 'member_request.held',
      );
      expect(audited, hold).toHaveLength(1);
      expect(String((audited[0]!.metadata as { held: string }).held).split(' ')).toContain(hold);
      expect(await db.$count(memberMerge, eq(memberMerge.requestId, request))).toBe(0);
      // It can still be turned down.
      await decide(request, director, 'returned');
      expect((await getMember(db, director, kept))!.requests[0]).toMatchObject({
        open: false,
        decision: 'returned',
      });
    }
  });

  it('is refused by the database too, even after an approval', async () => {
    const [one, two] = [await person(), await person('pending')];
    const request = await merge(one.id, two.id, 'name_or_email');
    const [row] = await db.select().from(memberRequest).where(eq(memberRequest.id, request));
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql`insert into approval_decision (request_id, decided_by, acting_role, decision, reason)
          values (${row!.approvalRequestId}, ${director.userId}, 'membership_director', 'approved', 'test')`);
        await tx.insert(memberMerge).values({
          requestId: request,
          memberId: one.id,
          duplicateMemberId: two.id,
          accountMoved: false,
        });
      }),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining('name or an email') } });
  });

  it('joins a record once when two requests are approved together', async () => {
    const [one, two, twin] = [await person(), await person(), await person('pending')];
    const requests = [await merge(one.id, twin.id), await merge(two.id, twin.id)];
    const results = await Promise.allSettled(requests.map((request) => decide(request)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await db.$count(memberMerge, eq(memberMerge.duplicateMemberId, twin.id))).toBe(1);
  });

  it('finds the other record only by a number that points to one', async () => {
    const row = await person();
    for (const other of ['0000', '%%%%%%%%', 'ZZZZZZZZ'])
      await expect(ask(row.id, 'merge', { other, basis: 'contact' })).rejects.toEqual(
        refused('not_found'),
      );
    await expect(ask(row.id, 'merge', { other: row.chapterId, basis: 'contact' })).rejects.toEqual(
      refused('invalid_input'),
    );
  });
});

describe('invitations', () => {
  const invite = (id: string, email: string) =>
    inviteMember(db, director, { member: id, email, reason });
  const accountOf = async (email: string) =>
    (await db.select().from(user).where(eq(user.email, email)))[0]!;
  const offered = async (userId: string) => getOwnInvite(db, actorWith([], { userId }));
  const answer = (userId: string, id: string, choice = 'accepted') =>
    answerInvite(db, actorWith([], { userId }), { invite: id, answer: choice });

  it('lets an existing member claim their own record, once', async () => {
    const row = await person();
    const email = `${tag().toLowerCase()}@example.test`;
    await invite(row.id, email);
    const { id: userId } = await accountOf(email);
    expect(await db.$count(account, eq(account.userId, userId))).toBe(0);
    expect(await getActiveRoles(db, userId)).toEqual([]);
    const found = (await offered(userId))!;
    expect(found).toEqual({ id: found.id, name: row.fullName });
    const sent = await deliver('member.invited', found.id);
    expect(sent!.to).toBe(email);
    expect(sent!.text).not.toContain(row.fullName);

    await expect(answer((await createPerson()).id, found.id)).rejects.toEqual(refused('not_open'));
    await answer(userId, found.id);
    expect(await read(row.id)).toMatchObject({ userId, chapterId: row.chapterId });
    expect(await getActiveRoles(db, userId)).toEqual(['member']);
    await expect(answer(userId, found.id)).rejects.toEqual(refused('not_open'));
    expect(await db.$count(member, eq(member.fullName, row.fullName))).toBe(1);
    expect(await names(row.id)).toEqual(['member.invited', 'member.invite_accepted']);
    // The account is no longer free, and the record has its owner.
    await expect(invite(row.id, `${tag()}@example.test`)).rejects.toEqual(refused('has_account'));
  });

  it('invites nobody while invitations are closed, and still ends the ones that were sent', async () => {
    const [sent, other] = [await person(), await person()];
    const email = `${tag().toLowerCase()}@example.test`;
    await invite(sent.id, email);
    const known = await createPerson();
    const waiting = await ask(other.id, 'link_account', { value: known.email });
    const invites = await db.$count(memberInvite);
    settings.current = { INVITATIONS_MODE: 'closed' };
    const closed = refused('invitations_closed');
    const unknown = `${tag().toLowerCase()}@example.test`;
    await expect(invite(other.id, unknown)).rejects.toEqual(closed);
    await expect(ask(other.id, 'link_account', { value: known.email })).rejects.toEqual(closed);
    await expect(decide(waiting)).rejects.toEqual(closed);
    // A wrong role learns nothing about the setting.
    await expect(
      inviteMember(db, support, { member: other.id, email: unknown, reason }),
    ).rejects.toEqual(refused('not_allowed'));
    expect(await accountOf(unknown)).toBeUndefined();
    expect(await messagesTo(known.id)).toEqual([]);
    expect(await db.$count(memberInvite)).toBe(invites);
    await cancelInvite(db, director, { member: sent.id });
    expect(await offered((await accountOf(email)).id)).toBeNull();
    // Nothing was decided, so the same request can be approved later.
    settings.current = { INVITATIONS_MODE: 'open' };
    await decide(waiting);
    expect(await messagesTo(known.id)).toContain('member.offered');
  });

  it('refuses an expired, cancelled or declined invitation, and can be sent again', async () => {
    const row = await person();
    const email = `${tag().toLowerCase()}@example.test`;
    await invite(row.id, email);
    const { id: userId } = await accountOf(email);
    const first = (await offered(userId))!;
    await cancelInvite(db, director, { member: row.id });
    await expect(answer(userId, first.id)).rejects.toEqual(refused('not_open'));
    await expect(cancelInvite(db, director, { member: row.id })).rejects.toEqual(
      refused('not_open'),
    );

    const [expired] = await db
      .insert(memberInvite)
      .values({
        memberId: row.id,
        userId,
        reason,
        invitedBy: director.userId,
        expiresAt: new Date(Date.now() - 1000),
      })
      .returning();
    expect(await offered(userId)).toBeNull();
    await expect(answer(userId, expired!.id)).rejects.toEqual(refused('not_open'));

    await invite(row.id, email);
    const second = (await offered(userId))!;
    await answer(userId, second.id, 'declined');
    expect((await read(row.id)).userId).toBeNull();
    expect(await getActiveRoles(db, userId)).toEqual([]);
  });

  it('never uses an existing account without a review by two people', async () => {
    const row = await person();
    const known = await createPerson('applicant');
    await expect(invite(row.id, known.email)).rejects.toEqual(refused('email_in_use'));
    await expect(invite((await person('pending')).id, `${tag()}@example.test`)).rejects.toEqual(
      refused('no_chapter_id'),
    );
    await decide(await ask(row.id, 'link_account', { value: known.email }));
    expect((await read(row.id)).userId).toBeNull();
    expect(await messagesTo(known.id)).toContain('member.offered');
    await answer(known.id, (await offered(known.id))!.id);
    expect((await read(row.id)).userId).toBe(known.id);
    // A second record for the same account is held.
    const again = await ask((await person()).id, 'link_account', { value: known.email });
    await expect(decide(again)).rejects.toEqual(refused('held'));
  });

  it('links one account to one record when two offers race', async () => {
    const known = await createPerson();
    const rows = [await person(), await person()];
    const requests = [];
    for (const row of rows)
      requests.push(await ask(row.id, 'link_account', { value: known.email }));
    const results = await Promise.allSettled(requests.map((request) => decide(request)));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const { id } = (await offered(known.id))!;
    const answers = await Promise.allSettled([answer(known.id, id), answer(known.id, id)]);
    expect(answers.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await db.$count(member, eq(member.userId, known.id))).toBe(1);
  });
});

describe('email addresses', () => {
  const emailOf = async (id: string) =>
    (await db.select().from(user).where(eq(user.id, id)))[0]!.email;
  const changeOf = async (id: string) =>
    (
      await db
        .select()
        .from(emailChange)
        .where(and(eq(emailChange.userId, id), isNull(emailChange.settledAt)))
    )[0];

  it('changes only after the new address is confirmed, tells the old one and ends every session', async () => {
    const someone = await createPerson('member');
    await signIn(someone.email);
    const actor = actorWith(['member'], { userId: someone.id });
    const next = `${tag().toLowerCase()}@example.test`;
    await expect(requestOwnEmailChange(db, { ...actor, confirmedAt: null }, next)).resolves.toBe(
      'confirmation_needed',
    );
    await expect(requestOwnEmailChange(db, actor, 'nonsense')).resolves.toBe('invalid_email');
    await expect(requestOwnEmailChange(db, actor, next)).resolves.toBe('sent');
    expect(await emailOf(someone.id)).toBe(someone.email);
    const change = (await changeOf(someone.id))!;
    const sent = (await deliver('email.change_confirm', change.id))!;
    expect(sent.to).toBe(next);
    const token = tokenIn(sent.text);
    // Only a fingerprint of the link is stored.
    expect(JSON.stringify(await changeOf(someone.id))).not.toContain(token);

    expect(await confirmEmailChange(db, 'x'.repeat(43))).toEqual({ ok: false });
    expect(await confirmEmailChange(db, token)).toEqual({ ok: true, next: '/sign-in' });
    expect(await emailOf(someone.id)).toBe(next);
    expect(await sessionsOf(someone.id)).toEqual([]);
    expect((await deliver('email.changed', change.id))!.to).toBe(someone.email);
    expect(await confirmEmailChange(db, token)).toEqual({ ok: false });
    await signIn(next);
  });

  it('refuses an expired link and an address that someone else took meanwhile', async () => {
    const actor = await as('member');
    const next = `${tag().toLowerCase()}@example.test`;
    await requestOwnEmailChange(db, actor, next);
    const change = (await changeOf(actor.userId))!;
    const token = tokenIn((await deliver('email.change_confirm', change.id))!.text);
    await db.insert(user).values({ id: randomUUID(), name: 'Taken Example', email: next });
    expect(await confirmEmailChange(db, token)).toEqual({ ok: false });

    const other = await as('member');
    const [old] = await db
      .insert(emailChange)
      .values({
        userId: other.userId,
        oldEmail: await emailOf(other.userId),
        newEmail: `${tag().toLowerCase()}@example.test`,
        expiresAt: new Date(Date.now() - 1000),
      })
      .returning();
    expect(await deliver('email.change_confirm', old!.id).catch(() => undefined)).toBeUndefined();
    // The same answer as for a free address, and nothing is sent.
    await expect(requestOwnEmailChange(db, other, next)).resolves.toBe('sent');
    expect(await db.$count(emailChange, eq(emailChange.newEmail, next))).toBe(1);
  });

  it('recovers a lost address with two people, a new password and a warning to the old address', async () => {
    const { actor, row } = await signedMember();
    const before = await emailOf(actor.userId);
    await signIn(before);
    const next = `${tag().toLowerCase()}@example.test`;
    await decide(await ask(row.id, 'recover_email', { value: next }));
    expect(await emailOf(actor.userId)).toBe(before);
    const change = (await changeOf(actor.userId))!;
    expect((await deliver('email.recovery_started', change.id))!.to).toBe(before);
    // Whoever holds the old mailbox cannot replace it.
    await expect(requestOwnEmailChange(db, actor, `${tag()}@example.test`)).resolves.toBe(
      'recovery_open',
    );
    const result = await confirmEmailChange(
      db,
      tokenIn((await deliver('email.change_confirm', change.id))!.text),
    );
    expect(result).toMatchObject({
      ok: true,
      next: expect.stringContaining('/reset-password?token='),
    });
    expect(await emailOf(actor.userId)).toBe(next);
    expect(await sessionsOf(actor.userId)).toEqual([]);
    await expect(signIn(next)).rejects.toThrow('401');
    expect(await read(row.id)).toMatchObject({ userId: actor.userId, chapterId: row.chapterId });
  });

  it('never recovers a staff or Board account this way', async () => {
    const staff = await createPerson('member', 'board_member');
    const row = await person('active', { userId: staff.id });
    const request = await ask(row.id, 'recover_email', { value: `${tag()}@example.test` });
    await expect(decide(request)).rejects.toEqual(refused('held'));
    expect(await changeOf(staff.id)).toBeUndefined();
  });
});

it('lists, filters and pages member records', async () => {
  const name = `Findable ${tag()} Example`;
  const row = await person('lapsed', { name });
  const list = (more: object) =>
    listMembers(db, support, { q: name, status: '', page: 1, ...more });
  expect(await list({})).toMatchObject({
    total: 1,
    rows: [{ id: row.id, hasAccount: false, joined: false }],
  });
  for (const [status, total] of [
    ['Lapsed', 1],
    ['Active', 0],
    ['No account', 1],
    ['Joined to another record', 0],
    ['Change waiting', 0],
  ] as const)
    expect((await list({ status })).total, status).toBe(total);
  expect((await list({ q: '%' })).total).toBe(0);
  expect((await list({ q: row.chapterId })).total).toBe(1);
  expect(await getMember(db, support, 'not-a-record')).toBeNull();
});
