import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decideMemberRequest,
  listStatusRequests,
  overseeMember,
  overseeMembers,
  requestMemberChange,
  requestMembershipEnd,
  withdrawMemberRequest,
  type ChapterStatus,
} from '@/modules/identity';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  affiliationClaim,
  auditEvent,
  chapterStatusChange,
  member,
  memberMerge,
  memberProfile,
  memberRequest,
  membershipTerm,
  notification,
  roleAssignment,
  storedFile,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles, type Role } from '@/platform/permissions/roles';
import { actorWith } from '../actor';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

// Dashboard step A4.1: the super admin and the members. Everything is invented.
const db = getDatabase();
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });
const tag = () => randomUUID().slice(0, 8).toUpperCase();
const reason = 'A good reason';
const refused = (code: string) => expect.objectContaining({ code });
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

let admin: Actor;
let director: Actor;
let president: Actor;
beforeAll(async () => {
  [director, president] = await Promise.all([as('membership_director'), as('president')]);
});
beforeEach(async () => {
  settings.current = { MEMBER_OVERSIGHT_MODE: 'open', STATUS_CHANGES_MODE: 'open' };
  admin = await as('it_admin');
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

async function person(
  status: ChapterStatus = 'active',
  name = `Person ${tag()} Example`,
  hasAccount = true,
) {
  const owner = hasAccount ? await createPerson('member') : null;
  const [row] = await db
    .insert(member)
    .values({
      fullName: name,
      userId: owner?.id,
      contactEmail: `${tag().toLowerCase()}@example.test`,
      chapterId: status === 'pending' ? null : tag(),
    })
    .returning();
  await db
    .insert(chapterStatusChange)
    .values({ memberId: row!.id, toStatus: status, reason: 'Entered by a test' });
  if (status === 'active')
    await db
      .insert(membershipTerm)
      .values({ memberId: row!.id, tierCode: 'T', startsOn: day(-30), endsOn: day(300) });
  return row!;
}
const ask = (id: string, value: string, actor = admin) =>
  requestMembershipEnd(db, actor, { member: id, value, reason });
const decide = (request: string, decision = 'approved', actor = president) =>
  decideMemberRequest(db, actor, { request, decision, reason: 'The President looked' });
const statusOf = async (id: string) =>
  (await db.select().from(member).where(eq(member.id, id)))[0]!.chapterStatus;
const list = (q: string, status = '', page = 1) => overseeMembers(db, admin, { q, status, page });
const viewsOf = async (id: string) =>
  (
    await db
      .select({ by: auditEvent.actorId })
      .from(auditEvent)
      .where(and(eq(auditEvent.action, 'member.viewed'), eq(auditEvent.targetId, id)))
  ).map(({ by }) => by);

describe('who sees members in the dashboard', () => {
  it('is the super admin only, with two-step verification, for every query and command', async () => {
    const { id } = await person();
    const calls: [string, (actor: Actor) => Promise<unknown>][] = [
      ['list', (actor) => overseeMembers(db, actor, { q: '', status: '', page: 1 })],
      ['record', (actor) => overseeMember(db, actor, id)],
      ['ask', (actor) => ask(id, 'suspended', actor)],
    ];
    const others = await Promise.all(roles.filter((role) => role !== 'it_admin').map((r) => as(r)));
    for (const actor of [...others, { ...admin, mfaVerified: false }])
      for (const [name, call] of calls)
        await expect(call(actor), `${actor.roles[0]} ${name}`).rejects.toEqual(
          refused('not_allowed'),
        );
    expect(await viewsOf(id)).toEqual([]);
    expect(await db.$count(memberRequest, eq(memberRequest.memberId, id))).toBe(0);
  });

  it('is nobody while the setting is closed', async () => {
    const { id } = await person();
    settings.current = { MEMBER_OVERSIGHT_MODE: 'closed', STATUS_CHANGES_MODE: 'open' };
    await expect(list('')).rejects.toEqual(refused('closed'));
    await expect(overseeMember(db, admin, id)).rejects.toEqual(refused('closed'));
    await expect(ask(id, 'suspended')).rejects.toEqual(refused('closed'));
    settings.current = { MEMBER_OVERSIGHT_MODE: 'open', STATUS_CHANGES_MODE: 'closed' };
    await expect(ask(id, 'suspended')).rejects.toEqual(refused('closed'));
    expect((await overseeMember(db, admin, id))!.id).toBe(id);
  });
});

describe('the list', () => {
  it('leaves closed records out, says how many match, and shows them under their own status', async () => {
    const family = `Family${tag()}`;
    const kept = await person('active', `Ada ${family}`);
    const gone = await person('closed', `Bola ${family}`);
    const all = await list(family);
    expect([all.rows.map((row) => row.id), all.total, all.closed]).toEqual([[kept.id], 1, 1]);
    const closed = await list(family, 'Closed');
    expect([closed.rows.map((row) => row.id), closed.total, closed.closed]).toEqual([
      [gone.id],
      1,
      0,
    ]);
    // Without a search there is nothing to say about closed records.
    expect((await list('')).closed).toBe(0);
    for (const status of ['', 'No account', 'Change waiting', 'Active'])
      expect(
        (await list('', status)).rows.map((row) => row.status),
        status,
      ).not.toContain('closed');
  });

  it('finds by Chapter ID, email and record number, and treats signs as plain letters', async () => {
    const row = await person();
    for (const word of [row.chapterId!, row.contactEmail!, row.id.slice(0, 8)])
      expect((await list(word)).rows.map(({ id }) => id)).toContain(row.id);
    expect((await list(`${row.chapterId!.slice(0, 3)}%${row.chapterId!.slice(-2)}`)).total).toBe(0);
  });

  it('names only a waiting change of the status, not what Membership has open', async () => {
    const family = `Family${tag()}`;
    const one = await person('active', `Ada ${family}`);
    await requestMemberChange(db, director, {
      member: one.id,
      kind: 'credential',
      value: 'ACC',
      reason,
    });
    expect((await list(family)).rows[0]!.waiting).toBe(false);
    expect((await list(family, 'Change waiting')).total).toBe(0);
    await ask(one.id, 'suspended');
    expect((await list(family, 'Change waiting')).rows).toMatchObject([
      { id: one.id, waiting: true },
    ]);
  });
});

describe('one record', () => {
  it('holds the facts, and none of what stays with Membership', async () => {
    const row = await person();
    const secrets = {
      phone: '+2348000000123',
      city: 'Secretville',
      biography: 'A private biography',
      birthday: '1980-02-29',
      note: 'A private note about evidence',
      document: 'private-proof.pdf',
      claimed: `CLAIM${tag()}`,
    };
    await db.insert(memberProfile).values({
      memberId: row.id,
      phone: secrets.phone,
      city: secrets.city,
      biography: secrets.biography,
      birthday: secrets.birthday,
    });
    await db.insert(affiliationClaim).values({
      memberId: row.id,
      globalId: secrets.claimed,
      submittedBy: row.userId!,
    });
    await requestMemberChange(db, director, {
      member: row.id,
      kind: 'full_name',
      value: 'Another Example',
      reason: secrets.note,
    });
    const [file] = await db
      .insert(storedFile)
      .values({
        kind: 'credential',
        originalName: secrets.document,
        storageKey: randomUUID(),
        contentType: 'application/pdf',
        byteSize: 10,
        sha256: 'a'.repeat(64),
        uploadedBy: director.userId,
      })
      .returning();
    await requestMemberChange(db, director, {
      member: row.id,
      kind: 'chapter_status',
      value: 'suspended',
      file: file!.id,
      reason,
    });

    const view = (await overseeMember(db, admin, row.id.toUpperCase()))!;
    expect(view).toMatchObject({
      name: row.fullName,
      chapterId: row.chapterId,
      status: 'active',
      standing: 'current',
      contactEmail: row.contactEmail,
      term: { startsOn: day(-30), endsOn: day(300) },
      billing: null,
      isOwn: false,
      requests: [{ kind: 'chapter_status', hasFile: true, canDecide: false, canWithdraw: false }],
      history: [{ status: 'active', reason: 'Entered by a test' }],
      // One request at a time.
      mayAsk: [],
    });
    const all = JSON.stringify(view);
    for (const [name, secret] of Object.entries(secrets)) expect(all, name).not.toContain(secret);
    expect(all).not.toContain(file!.id);
  });

  it('is recorded each time it is opened, and only when it exists', async () => {
    const { id } = await person();
    await overseeMember(db, admin, id);
    await overseeMember(db, admin, id);
    expect(await viewsOf(id)).toEqual([admin.userId, admin.userId]);
    for (const wrong of [randomUUID(), 'x', "' or 1=1 --"])
      expect(await overseeMember(db, admin, wrong)).toBeNull();
  });

  it('offers only what the status allows', async () => {
    const offered: Record<ChapterStatus, string[]> = {
      pending: [],
      active: ['suspended', 'closed'],
      lapsed: ['closed'],
      suspended: ['closed'],
      closed: [],
    };
    for (const [status, steps] of Object.entries(offered)) {
      const { id } = await person(status as ChapterStatus);
      expect((await overseeMember(db, admin, id))!.mayAsk, status).toEqual(steps);
      for (const step of ['suspended', 'closed'].filter((one) => !steps.includes(one)))
        await expect(ask(id, step), `${status} to ${step}`).rejects.toEqual(
          refused('not_possible'),
        );
    }
  });
});

describe('asking to suspend or to close', () => {
  it('changes nothing until the President agrees, tells the President, and then works', async () => {
    for (const value of ['suspended', 'closed'] as const) {
      const row = await person();
      const request = await ask(row.id, value);
      expect(await statusOf(row.id)).toBe('active');
      expect(
        await db.$count(
          notification,
          and(
            eq(notification.recipientUserId, president.userId),
            eq(notification.targetId, request),
          ),
        ),
      ).toBe(1);
      const waiting = (await listStatusRequests(db, president)).open.find(
        ({ id }) => id === request,
      );
      expect(waiting).toMatchObject({ value, holds: [], canDecide: true, reason });
      // The super admin cannot answer their own question, and nor can another super admin.
      for (const actor of [admin, await as('it_admin')])
        await expect(decide(request, 'approved', actor)).rejects.toEqual(refused('not_allowed'));

      await decide(request);
      expect(await statusOf(row.id)).toBe(value);
      expect((await overseeMember(db, admin, row.id))!.history[0]).toMatchObject({
        status: value,
        reason: 'The President looked',
      });
    }
  });

  it('leaves the membership alone when the President refuses, or the request is taken back', async () => {
    const row = await person();
    await decide(await ask(row.id, 'closed'), 'returned');
    const second = await ask(row.id, 'closed');
    await expect(
      withdrawMemberRequest(db, await as('it_admin'), { request: second }),
    ).rejects.toEqual(refused('not_allowed'));
    await withdrawMemberRequest(db, admin, { request: second });
    await expect(decide(second)).rejects.toEqual(refused('not_open'));
    expect(await statusOf(row.id)).toBe('active');
  });

  it('refuses the own record, a second request, a short reason and every other change', async () => {
    const row = await person();
    const both = actorWith(['it_admin', 'member'], { userId: row.userId! });
    expect(await overseeMember(db, both, row.id)).toMatchObject({ isOwn: true, mayAsk: [] });
    await expect(ask(row.id, 'closed', both)).rejects.toEqual(refused('own_record'));
    for (const input of [
      { member: row.id, value: 'active', reason },
      { member: row.id, value: 'lapsed', reason },
      { member: row.id, value: 'closed', reason: 'no' },
      { member: row.id, value: 'closed' },
      { member: 'x', value: 'closed', reason },
    ])
      await expect(requestMembershipEnd(db, admin, input)).rejects.toEqual(
        refused('invalid_input'),
      );
    // The way of Membership stays shut for the super admin, also for the same change.
    for (const kind of ['chapter_status', 'credential', 'full_name', 'recover_email'])
      await expect(
        requestMemberChange(db, admin, { member: row.id, kind, value: 'closed', reason }),
        kind,
      ).rejects.toEqual(refused('not_allowed'));
    // Two at the same moment: one gets through.
    const answers = await Promise.allSettled([ask(row.id, 'closed'), ask(row.id, 'suspended')]);
    expect(answers.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(
      requestMemberChange(db, director, {
        member: row.id,
        kind: 'chapter_status',
        value: 'closed',
        reason,
      }),
    ).rejects.toEqual(refused('already_requested'));
  });

  it('is held once the person is no longer the super admin', async () => {
    const row = await person();
    const request = await ask(row.id, 'suspended');
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: president.userId, revokeReason: 'Left the team' })
      .where(eq(roleAssignment.userId, admin.userId));
    await expect(decide(request)).rejects.toEqual(refused('held'));
    expect(await statusOf(row.id)).toBe('active');
  });

  it('does not let the super admin role carry a request to lift a suspension', async () => {
    const row = await person('suspended');
    const former = await as('membership_director', 'it_admin');
    const request = await requestMemberChange(db, former, {
      member: row.id,
      kind: 'chapter_status',
      value: 'active',
      reason,
    });
    await db
      .update(roleAssignment)
      .set({ revokedAt: new Date(), revokedBy: president.userId, revokeReason: 'Left the office' })
      .where(
        and(
          eq(roleAssignment.userId, former.userId),
          eq(roleAssignment.role, 'membership_director'),
        ),
      );
    await expect(decide(request)).rejects.toEqual(refused('held'));
    expect(await statusOf(row.id)).toBe('suspended');
  });

  it('is not possible for a record that was joined to another', async () => {
    const [kept, duplicate] = [await person(), await person('pending', undefined, false)];
    const request = await requestMemberChange(db, director, {
      member: kept.id,
      kind: 'merge',
      other: duplicate.id,
      basis: 'contact',
      reason,
    });
    await decide(request, 'approved', await as('membership_director'));
    expect(await db.$count(memberMerge, eq(memberMerge.duplicateMemberId, duplicate.id))).toBe(1);
    expect(await overseeMember(db, admin, duplicate.id)).toMatchObject({
      status: 'closed',
      joinedTo: { id: kept.id },
      mayAsk: [],
    });
    await expect(ask(duplicate.id, 'closed')).rejects.toEqual(refused('not_possible'));
  });
});
