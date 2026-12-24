import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  askPrivacy,
  assignPrivacy,
  closePrivacy,
  countOpenPrivacy,
  decideMemberRequest,
  directoryPageSize,
  getDirectoryEntry,
  getOwnEntry,
  getOwnProfile,
  getPrivacy,
  listOwnPrivacy,
  listPrivacy,
  readPhoto,
  removeOwnPhoto,
  requestMemberChange,
  requestOwnChange,
  searchDirectory,
  setOwnPhoto,
  updateOwnProfile,
  withdrawPrivacy,
  type ChapterStatus,
} from '@/modules/identity';
import { limits } from '@/platform/auth/limits';
import type { Env } from '@/platform/config/env';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  chapterStatusChange,
  member,
  memberMerge,
  memberProfile,
  membershipTerm,
  notification,
  privacyRequest,
  privacyRequestStep,
  storedFile,
  user,
  verifiedCredential,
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
import { jpg, pdf, testVirus } from '../sample-files';
import { createPerson } from './people';

const settings = vi.hoisted(() => ({ current: {} as Partial<Env> }));
vi.mock('@/platform/config/env', async (original) => {
  const actual = await original<typeof import('@/platform/config/env')>();
  return { ...actual, getEnv: () => ({ ...actual.getEnv(), ...settings.current }) };
});

const db = getDatabase();
let folder: string;
let storage: PrivateStorage;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'icf-directory-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
});
beforeEach(() => {
  settings.current = { DIRECTORY_MODE: 'open', STATUS_CHANGES_MODE: 'open' };
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const tag = () => randomUUID().slice(0, 8);
const reason = 'A good reason';
const refused = (code: string) => expect.objectContaining({ code });
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const as = async (...held: Role[]) => actorWith(held, { userId: (await createPerson(...held)).id });

/** An invented member who can sign in. Appears in the directory unless told otherwise. */
async function person(
  more: {
    status?: ChapterStatus;
    term?: [number, number] | null;
    name?: string;
    profile?: Partial<typeof memberProfile.$inferInsert> | null;
  } = {},
) {
  const actor = await as('member');
  const status = more.status ?? 'active';
  const [row] = await db
    .insert(member)
    .values({
      fullName: more.name ?? `Person ${tag()} Example`,
      userId: actor.userId,
      chapterId: status === 'pending' ? null : `D-${tag()}`,
    })
    .returning();
  await db.insert(chapterStatusChange).values({ memberId: row!.id, toStatus: status, reason });
  const term = more.term === undefined ? [-30, 300] : more.term;
  if (term)
    await db.insert(membershipTerm).values({
      memberId: row!.id,
      tierCode: 'T',
      startsOn: day(term[0]!),
      endsOn: day(term[1]!),
    });
  if (more.profile !== null)
    await db
      .insert(memberProfile)
      .values({ memberId: row!.id, showInDirectory: true, ...more.profile });
  return { actor, id: row!.id, name: row!.fullName, chapterId: row!.chapterId };
}
const search = (actor: Actor, input: object = {}) => searchDirectory(db, actor, { ...input });
const foundBy = async (actor: Actor, input: object) =>
  (await search(actor, input)).rows.map((row) => row.id);
const actionsAbout = async (type: string, id: string) =>
  (
    await db
      .select({ action: auditEvent.action, metadata: auditEvent.metadata })
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, type), eq(auditEvent.targetId, id)))
      .orderBy(auditEvent.id)
  ).map((row) => row);
async function upload(actor: Actor, bytes?: Buffer, checked = true) {
  const result = await receiveUpload(
    db,
    actor,
    { kind: 'headshot', name: 'me.jpg', bytes: bytes ?? (await jpg()) },
    storage,
  );
  if (!result.ok) throw new Error(result.problem);
  if (checked) await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(result);
  return result.fileId;
}

describe('the profile', () => {
  const save = async (actor: Actor, input: object, version?: string) => {
    const own = await getOwnProfile(db, actor);
    return updateOwnProfile(db, actor, { version: version ?? own!.version, ...input });
  };

  it('saves ordinary fields at once and records which, never what they say', async () => {
    const { actor, id } = await person({ profile: null });
    const secret = `Words ${tag()}`;
    await save(actor, {
      biography: secret,
      country: 'NG',
      region: 'Lagos',
      birthday: '1980-02-29',
    });
    const own = await getOwnProfile(db, actor);
    expect(own!.fields).toMatchObject({
      biography: secret,
      region: 'Lagos',
      birthday: '1980-02-29',
      showInDirectory: false,
      showEmail: false,
    });
    const events = await actionsAbout('member', id);
    expect(events.map((event) => event.action)).toEqual(['profile.updated']);
    expect(events[0]!.metadata).toMatchObject({ fields: 'biography region country birthday' });
    expect(JSON.stringify(events)).not.toContain(secret);
    expect(JSON.stringify(events)).not.toContain('1980');
    // Saving the same again records nothing.
    await updateOwnProfile(db, actor, { ...own!.fields, version: own!.version });
    expect(await actionsAbout('member', id)).toHaveLength(1);
  });

  it('ignores protected details that someone adds to the form', async () => {
    const { actor, id, name, chapterId } = await person({ status: 'lapsed', term: null });
    await save(actor, {
      city: 'Sample City',
      fullName: 'Someone Else',
      full_name: 'Someone Else',
      chapterId: 'STOLEN',
      chapterStatus: 'active',
      memberId: (await person()).id,
      userId: 'other',
      tier: 'T2',
      tierCode: 'T2',
      credential: 'MCC',
      globalId: 'G-1',
      photoFileId: randomUUID(),
    });
    const [row] = await db.select().from(member).where(eq(member.id, id));
    expect(row).toMatchObject({
      fullName: name,
      chapterId,
      chapterStatus: 'lapsed',
      userId: actor.userId,
    });
    expect(await getOwnProfile(db, actor)).toMatchObject({
      photo: null,
      fields: { city: 'Sample City' },
    });
    for (const table of [verifiedCredential])
      expect(await db.$count(table, eq(table.memberId, id))).toBe(0);
    expect(await db.$count(membershipTerm, eq(membershipTerm.memberId, id))).toBe(0);
  });

  it('refuses an old window and invalid details, and saves nothing then', async () => {
    const { actor } = await person();
    const { version } = (await getOwnProfile(db, actor))!;
    await save(actor, { city: 'First' }, version);
    await expect(save(actor, { city: 'Second' }, version)).rejects.toEqual(refused('changed'));
    await expect(updateOwnProfile(db, actor, { city: 'Third' })).rejects.toEqual(
      refused('changed'),
    );
    expect(await save(actor, { city: 'Fourth', phone: '1' })).toHaveProperty('errors.phone');
    expect((await getOwnProfile(db, actor))!.fields.city).toBe('First');
  });

  it('lets only one of two windows save at the same moment', async () => {
    const { actor } = await person();
    const { version } = (await getOwnProfile(db, actor))!;
    const results = await Promise.allSettled(
      ['One', 'Two'].map((city) => updateOwnProfile(db, actor, { version, city })),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });

  it.each(['suspended', 'closed'] as const)(
    'can be read but not changed when %s',
    async (status) => {
      const { actor } = await person({ status });
      const own = await getOwnProfile(db, actor);
      expect(own).toMatchObject({ canEdit: false, tasks: [] });
      await expect(save(actor, { city: 'X' })).rejects.toEqual(refused('not_allowed'));
      await expect(removeOwnPhoto(db, actor)).rejects.toEqual(refused('not_allowed'));
      await expect(setOwnPhoto(db, actor, { file: randomUUID() })).rejects.toEqual(
        refused('not_allowed'),
      );
    },
  );

  it('belongs to members only', async () => {
    for (const role of roles.filter((name) => name !== 'member')) {
      const actor = await as(role);
      expect(await getOwnProfile(db, actor), role).toBeNull();
      expect(await getOwnEntry(db, actor), role).toBeNull();
      await expect(updateOwnProfile(db, actor, {}), role).rejects.toEqual(refused('not_allowed'));
    }
  });

  it('lists what an imported member still has to add, without filling anything in', async () => {
    const { actor, id } = await person({ profile: null });
    const own = await getOwnProfile(db, actor);
    expect(own!.tasks).toHaveLength(9);
    expect(await db.$count(memberProfile, eq(memberProfile.memberId, id))).toBe(0);
    await save(actor, { city: 'Sample City' });
    expect((await getOwnProfile(db, actor))!.tasks.map((task) => task.field)).not.toContain('city');
  });
});

describe('a name correction', () => {
  const proof = async (actor: Actor) => {
    const result = await receiveUpload(
      db,
      actor,
      { kind: 'credential', name: 'proof.pdf', bytes: pdf() },
      storage,
    );
    if (!result.ok) throw new Error(result.problem);
    await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))(result);
    return result.fileId;
  };
  const nameOf = async (id: string) =>
    (await db.select().from(member).where(eq(member.id, id)))[0]!.fullName;

  it('waits for the Director, then changes the record and the account, not the Chapter ID', async () => {
    const { actor, id, name, chapterId } = await person();
    const value = `Corrected ${tag()} Example`;
    await expect(requestOwnChange(db, actor, { kind: 'full_name', value, reason })).rejects.toEqual(
      refused('invalid_file'),
    );
    await expect(
      requestOwnChange(db, actor, {
        kind: 'full_name',
        value: name,
        reason,
        file: await proof(actor),
      }),
    ).rejects.toEqual(refused('nothing_to_change'));
    const request = await requestOwnChange(db, actor, {
      kind: 'full_name',
      value,
      reason,
      file: await proof(actor),
    });
    expect(await nameOf(id)).toBe(name);
    const decision = { request, decision: 'approved', reason };
    await expect(decideMemberRequest(db, await as('membership_support'), decision)).rejects.toEqual(
      refused('not_allowed'),
    );
    await expect(decideMemberRequest(db, actor, decision)).rejects.toEqual(refused('not_allowed'));
    await decideMemberRequest(db, await as('membership_director'), decision);
    const [row] = await db
      .select({ name: member.fullName, chapterId: member.chapterId, account: user.name })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.id, id));
    expect(row).toEqual({ name: value, chapterId, account: value });
  });

  it('is held when the name changed meanwhile', async () => {
    const { id } = await person();
    const support = await as('membership_support');
    const request = await requestMemberChange(db, support, {
      member: id,
      kind: 'full_name',
      value: `New ${tag()}`,
      reason,
    });
    await db.update(member).set({ fullName: 'Changed Example' }).where(eq(member.id, id));
    await expect(
      decideMemberRequest(db, await as('membership_director'), {
        request,
        decision: 'approved',
        reason,
      }),
    ).rejects.toEqual(refused('held'));
    expect(await nameOf(id)).toBe('Changed Example');
  });
});

describe('the directory', () => {
  it('lists current members who chose it, and nobody else', async () => {
    const id = tag();
    const niche = `Niche ${id}`;
    const { actor } = await person({ profile: null });
    const shown = await person({ profile: { coachingNiche: niche } });
    const hidden = [
      await person({ profile: { coachingNiche: niche, showInDirectory: false } }),
      await person({ status: 'pending', term: null, profile: { coachingNiche: niche } }),
      await person({ status: 'lapsed', term: null, profile: { coachingNiche: niche } }),
      await person({ status: 'suspended', profile: { coachingNiche: niche } }),
      await person({ status: 'closed', profile: { coachingNiche: niche } }),
      await person({ term: null, profile: { coachingNiche: niche } }),
      await person({ term: [-300, -1], profile: { coachingNiche: niche } }),
      await person({ term: [2, 300], profile: { coachingNiche: niche } }),
    ];
    const answer = await search(actor, { q: niche });
    expect(answer.rows.map((row) => row.id)).toEqual([shown.id]);
    expect(answer.total).toBe(1);
    expect((await getDirectoryEntry(db, actor, shown.id))!.name).toBe(shown.name);
    for (const { id: other } of hidden)
      expect(await getDirectoryEntry(db, actor, other)).toBeNull();
  });

  it('drops a member on the next request once they are suspended', async () => {
    const { actor } = await person();
    const target = await person();
    expect(await foundBy(actor, { q: target.name })).toEqual([target.id]);
    const request = await requestMemberChange(db, await as('membership_director'), {
      member: target.id,
      kind: 'chapter_status',
      value: 'suspended',
      reason,
    });
    await decideMemberRequest(db, await as('president'), { request, decision: 'approved', reason });
    expect(await foundBy(actor, { q: target.name })).toEqual([]);
    expect(await getDirectoryEntry(db, actor, target.id)).toBeNull();
    await expect(search(target.actor)).rejects.toEqual(refused('not_allowed'));
  });

  it('refuses every other role, and members who are not current', async () => {
    const target = await person();
    const outsiders: [string, Actor][] = [];
    for (const role of roles.filter((name) => name !== 'member'))
      outsiders.push([role, await as(role)]);
    for (const status of ['pending', 'lapsed', 'suspended', 'closed'] as const)
      outsiders.push([status, (await person({ status, term: null })).actor]);
    outsiders.push(['no term', (await person({ term: null })).actor]);
    outsiders.push(['ended term', (await person({ term: [-300, -1] })).actor]);
    outsiders.push(['no record', await as('member')]);
    for (const [name, actor] of outsiders) {
      await expect(search(actor), name).rejects.toEqual(refused('not_allowed'));
      await expect(getDirectoryEntry(db, actor, target.id), name).rejects.toEqual(
        refused('not_allowed'),
      );
    }
  });

  it('stays shut for everyone while it is closed', async () => {
    const { actor, id } = await person();
    settings.current = { DIRECTORY_MODE: 'closed' };
    await expect(search(actor)).rejects.toEqual(refused('closed'));
    await expect(getDirectoryEntry(db, actor, id)).rejects.toEqual(refused('closed'));
  });

  it('returns only the approved fields, and never a hidden one', async () => {
    const { actor } = await person();
    const secret = {
      phone: '+2348039998877',
      birthday: '1971-03-04',
      biography: `Biography ${tag()}`,
      linkedinUrl: `https://www.linkedin.com/in/${tag()}`,
    };
    const target = await person({ profile: { ...secret, city: 'Sample City' } });
    const [account] = await db.select().from(user).where(eq(user.id, target.actor.userId));
    const list = await search(actor, { q: target.name });
    expect(Object.keys(list.rows[0]!).sort()).toEqual(
      ['city', 'country', 'credentials', 'hasPhoto', 'id', 'name', 'niche', 'region'].sort(),
    );
    const entry = await getDirectoryEntry(db, actor, target.id);
    expect(Object.keys(entry!).sort()).toEqual(
      [...Object.keys(list.rows[0]!), 'biography', 'email', 'linkedin', 'phone'].sort(),
    );
    expect(entry).toMatchObject({ email: null, phone: null });
    const everything = JSON.stringify([list, entry]);
    for (const value of [secret.phone, secret.birthday, account!.email, target.chapterId!])
      expect(everything).not.toContain(value);
    // The list holds no way to reach anyone, even when it is shown on their page.
    await db
      .update(memberProfile)
      .set({ showEmail: true, showPhone: true })
      .where(eq(memberProfile.memberId, target.id));
    expect(await getDirectoryEntry(db, actor, target.id)).toMatchObject({
      email: account!.email,
      phone: secret.phone,
    });
    const again = JSON.stringify(await search(actor, { q: target.name }));
    for (const value of [secret.phone, account!.email, secret.biography, secret.linkedinUrl])
      expect(again).not.toContain(value);
  });

  it('shows and filters verified credentials only', async () => {
    const id = tag();
    const { actor } = await person();
    const director = await as('membership_director');
    const evidence = { evidence: 'x', verifiedBy: director.userId };
    const make = async (more: object | null) => {
      const target = await person({ name: `Coach ${id} ${tag()}` });
      if (more)
        await db
          .insert(verifiedCredential)
          .values({ ...evidence, memberId: target.id, credential: 'PCC', ...more });
      return target.id;
    };
    const good = await make({ validUntil: day(30) });
    const open = await make({});
    await make({ validUntil: day(-2) });
    await make({ endedAt: new Date(), endReason: 'x' });
    await make(null);
    expect((await foundBy(actor, { q: id, credential: 'PCC' })).sort()).toEqual(
      [good, open].sort(),
    );
    expect(await foundBy(actor, { q: id, credential: 'MCC' })).toEqual([]);
    const all = (await search(actor, { q: id })).rows;
    expect(
      all
        .filter((row) => row.credentials.length)
        .map((row) => row.id)
        .sort(),
    ).toEqual([good, open].sort());
  });

  it('filters by place, treats odd input as nothing, and pages in a steady order', async () => {
    const id = tag();
    const { actor } = await person();
    const names = Array.from(
      { length: directoryPageSize + 2 },
      (_, index) => `Page ${id} ${String(index).padStart(2, '0')}`,
    );
    for (const [index, name] of names.entries())
      await person({
        name,
        profile: index ? { country: 'NG', region: 'Lagos' } : { country: 'GH', region: `R ${id}` },
      });
    const first = await search(actor, { q: id });
    const second = await search(actor, { q: id, page: '2' });
    expect(first.total).toBe(names.length);
    expect([...first.rows, ...second.rows].map((row) => row.name)).toEqual(names);
    expect((await search(actor, { q: id, page: '99' })).rows).toEqual([]);
    expect((await search(actor, { q: id, country: 'GH' })).total).toBe(1);
    expect((await search(actor, { q: id, country: 'NG', region: 'Lagos' })).total).toBe(
      names.length - 1,
    );
    expect(first.regions).toContain(`R ${id}`);
    for (const q of ['%', '_', '\\', "' or 1=1 --"])
      expect((await search(actor, { q: `${id}${q}` })).total, q).toBe(0);
    for (const input of [{ page: '-1' }, { page: 'x' }, { credential: 'DROP' }, { q: ['a', 'b'] }])
      expect((await search(actor, input)).rows.length).toBeGreaterThan(0);
    expect(await getDirectoryEntry(db, actor, "x' or 1=1 --")).toBeNull();
  });

  it('stops someone who copies entries one after another', async () => {
    const { actor } = await person();
    const other = await person();
    for (let count = 0; count < limits.searchDirectory.max; count += 1) await search(actor);
    await expect(search(actor)).rejects.toEqual(refused('too_many'));
    for (let count = 0; count < limits.openDirectoryEntry.max; count += 1)
      await getDirectoryEntry(db, actor, randomUUID());
    await expect(getDirectoryEntry(db, actor, other.id)).rejects.toEqual(refused('too_many'));
    // Only that person is stopped.
    expect(await foundBy(other.actor, { q: other.name })).toEqual([other.id]);
  });

  it('does not list a duplicate that was joined to another record', async () => {
    const { actor } = await person();
    const name = `Twin ${tag()} Example`;
    const kept = await person({ name });
    const [twin] = await db.insert(member).values({ fullName: name }).returning();
    await db
      .insert(chapterStatusChange)
      .values({ memberId: twin!.id, toStatus: 'pending', reason });
    await db.insert(memberProfile).values({ memberId: twin!.id, showInDirectory: true });
    const request = await requestMemberChange(db, await as('membership_support'), {
      member: kept.id,
      kind: 'merge',
      other: twin!.id,
      basis: 'contact',
      reason,
    });
    await decideMemberRequest(db, await as('membership_director'), {
      request,
      decision: 'approved',
      reason,
    });
    expect(await db.$count(memberMerge, eq(memberMerge.duplicateMemberId, twin!.id))).toBe(1);
    expect(await foundBy(actor, { q: name })).toEqual([kept.id]);
  });
});

describe('photos', () => {
  const see = (actor: Actor, id: string) => readPhoto(db, actor, id, storage);

  it('are small copies, for the member and for those who may see the entry', async () => {
    const { actor, id } = await person({ profile: { showInDirectory: false } });
    const viewer = await person();
    const file = await upload(actor, undefined, false);
    await setOwnPhoto(db, actor, { file });
    expect(await see(actor, id)).toBeNull(); // still being checked
    await createFileCheck(db, storage, createScanner({ SCAN_MODE: 'local' }))({ fileId: file });
    const own = await see(actor, id);
    expect(await sharp(own!).metadata()).toMatchObject({ format: 'webp', width: 400, height: 400 });
    expect((await getOwnEntry(db, actor))!.hasPhoto).toBe(true);

    expect(await see(viewer.actor, id)).toBeNull();
    const show = (showInDirectory: boolean) =>
      db.update(memberProfile).set({ showInDirectory }).where(eq(memberProfile.memberId, id));
    await show(true);
    expect(await see(viewer.actor, id)).not.toBeNull();
    // The full picture stays private.
    expect((await decideFile(db, viewer.actor, file)).decision).toBe('denied');
    for (const role of roles.filter((name) => name !== 'member'))
      expect(await see(await as(role), id), role).toBeNull();
    for (const status of ['pending', 'lapsed', 'suspended', 'closed'] as const)
      expect(await see((await person({ status, term: null })).actor, id), status).toBeNull();
    settings.current = { DIRECTORY_MODE: 'closed' };
    expect(await see(viewer.actor, id)).toBeNull();
    expect(await see(actor, id)).not.toBeNull();
    settings.current = { DIRECTORY_MODE: 'open' };
    await show(false);
    expect(await see(viewer.actor, id)).toBeNull();
    for (const odd of ['x', randomUUID()]) expect(await see(viewer.actor, odd)).toBeNull();
  });

  it('are erased when replaced or removed', async () => {
    const { actor, id } = await person();
    const first = await upload(actor);
    const second = await upload(actor);
    await setOwnPhoto(db, actor, { file: first });
    await setOwnPhoto(db, actor, { file: second });
    const removed = async (file: string) =>
      (await db.select().from(storedFile).where(eq(storedFile.id, file)))[0]!.removeReason;
    expect(await removed(first)).toBe('Replaced by the member');
    await removeOwnPhoto(db, actor);
    await removeOwnPhoto(db, actor); // harmless
    expect(await removed(second)).toBe('Removed by the member');
    expect(await see(actor, id)).toBeNull();
    expect((await getOwnProfile(db, actor))!.photo).toBeNull();
  });

  it('must be the member’s own headshot, used once and not refused', async () => {
    const { actor } = await person();
    const other = await person();
    const mine = await upload(actor);
    const bad = Buffer.concat([await jpg(), Buffer.from(testVirus)]);
    const infected = await upload(actor, bad);
    const document = await receiveUpload(
      db,
      actor,
      { kind: 'credential', name: 'a.pdf', bytes: pdf() },
      storage,
    );
    if (!document.ok) throw new Error('unexpected');
    await setOwnPhoto(db, actor, { file: mine });
    for (const [who, file] of [
      [other.actor, mine],
      [actor, mine],
      [actor, infected],
      [actor, document.fileId],
      [actor, randomUUID()],
    ] as const)
      await expect(setOwnPhoto(db, who, { file })).rejects.toEqual(refused('invalid_file'));
    await expect(setOwnPhoto(db, actor, { file: 'x' })).rejects.toEqual(refused('invalid_input'));
  });
});

describe('privacy requests', () => {
  const details = 'Please correct my town, it is wrong.';
  const ask = (actor: Actor, kind = 'correction', more: object = {}) =>
    askPrivacy(db, actor, { kind, details, ...more });
  const answer = 'We corrected it today.';

  it('are open to every signed-in person, whatever their role or status', async () => {
    for (const role of roles) {
      const actor = await as(role);
      await ask(actor);
      expect(await listOwnPrivacy(db, actor), role).toHaveLength(1);
    }
    const { actor } = await person({ status: 'closed', term: null });
    await ask(actor, 'deletion');
    // Nothing happens by itself.
    expect(await getOwnProfile(db, actor)).not.toBeNull();
  });

  it('are logged, assigned and answered, and the person sees the answer but not the notes', async () => {
    const asker = await as('applicant');
    const director = await as('membership_director');
    const support = await as('membership_support');
    const request = await ask(asker);
    await expect(ask(asker)).rejects.toEqual(refused('already_requested'));
    await expect(ask(asker, 'other')).rejects.toEqual(refused('invalid_input'));
    await expect(ask(asker, 'copy', { details: 'short' })).rejects.toEqual(
      refused('invalid_input'),
    );
    const close = (actor: Actor, more: object = {}) =>
      closePrivacy(db, actor, { request, outcome: 'done', answer, ...more });
    await expect(close(director)).rejects.toEqual(refused('not_assigned'));
    const note = `Note ${tag()}`;
    await assignPrivacy(db, support, { request, owner: support.userId, note });
    await expect(close(support)).rejects.toEqual(refused('not_allowed'));
    await expect(close({ ...director, confirmedAt: null })).rejects.toEqual(
      refused('confirmation_needed'),
    );
    await expect(close(director, { answer: 'no' })).rejects.toEqual(refused('invalid_input'));
    await close(director);
    await expect(close(director)).rejects.toEqual(refused('not_open'));
    await expect(assignPrivacy(db, support, { request, owner: support.userId })).rejects.toEqual(
      refused('not_open'),
    );

    const own = await listOwnPrivacy(db, asker);
    expect(own).toMatchObject([{ status: 'done', answer }]);
    expect(JSON.stringify(own)).not.toContain(note);
    const view = await getPrivacy(db, support, request);
    expect(view!.steps.map((step) => step.status)).toEqual(['received', 'assigned', 'done']);
    expect(view!.steps[1]!.note).toBe(note);
    const events = await actionsAbout('privacy_request', request);
    expect(events.map((event) => event.action)).toEqual([
      'privacy_request.received',
      'privacy_request.assigned',
      'privacy_request.done',
    ]);
    for (const words of [details, answer, note])
      expect(JSON.stringify(events)).not.toContain(words);
    const told = await db
      .select({ kind: notification.kind, to: notification.recipientUserId })
      .from(notification)
      .where(eq(notification.targetId, request));
    expect(told).toEqual(
      expect.arrayContaining([
        { kind: 'privacy.request_waiting', to: director.userId },
        { kind: 'privacy.request_answered', to: asker.userId },
      ]),
    );
  });

  it('are handled by Membership only, and never by the person who asked', async () => {
    const director = await as('membership_director');
    const support = await as('membership_support');
    const request = await ask(director);
    for (const role of roles) {
      if (role.startsWith('membership_')) continue;
      const actor = await as(role);
      for (const call of [
        () => listPrivacy(db, actor, { q: '', status: '', page: 1 }),
        () => getPrivacy(db, actor, request),
        () => assignPrivacy(db, actor, { request, owner: support.userId }),
        () => closePrivacy(db, actor, { request, outcome: 'done', answer }),
      ])
        await expect(call(), role).rejects.toEqual(refused('not_allowed'));
      expect(() => countOpenPrivacy(db, actor)).toThrow();
    }
    expect(await getPrivacy(db, director, request)).toBeNull();
    const [mine] = await db.select().from(user).where(eq(user.id, director.userId));
    const find = async (actor: Actor) =>
      (await listPrivacy(db, actor, { q: mine!.email, status: 'Received', page: 1 })).total;
    expect(await find(director)).toBe(0);
    expect(await find(support)).toBe(1);
    await expect(assignPrivacy(db, director, { request, owner: support.userId })).rejects.toEqual(
      refused('own_request'),
    );
    for (const owner of [director.userId, (await as('president')).userId, 'nobody'])
      await expect(assignPrivacy(db, support, { request, owner })).rejects.toEqual(
        refused('not_team'),
      );
    await assignPrivacy(db, support, { request, owner: support.userId });
    await expect(closePrivacy(db, director, { request, outcome: 'done', answer })).rejects.toEqual(
      refused('own_request'),
    );
  });

  it('are withdrawn only by the person who asked', async () => {
    const asker = await as('member');
    const request = await ask(asker, 'copy');
    for (const actor of [await as('member'), await as('membership_director')])
      await expect(withdrawPrivacy(db, actor, { request })).rejects.toEqual(refused('not_found'));
    await withdrawPrivacy(db, asker, { request });
    await expect(withdrawPrivacy(db, asker, { request })).rejects.toEqual(refused('not_open'));
    await ask(asker, 'copy'); // may ask again
  });

  it('are settled once when two people answer together', async () => {
    const asker = await as('member');
    const request = await ask(asker);
    const [one, two] = [await as('membership_director'), await as('membership_director')];
    await assignPrivacy(db, one, { request, owner: one.userId });
    const results = await Promise.allSettled(
      [one, two].map((actor) => closePrivacy(db, actor, { request, outcome: 'declined', answer })),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(
      await db.$count(
        privacyRequestStep,
        and(eq(privacyRequestStep.requestId, request), eq(privacyRequestStep.status, 'declined')),
      ),
    ).toBe(1);
  });

  it('are protected by the database too', async () => {
    const asker = await as('member');
    const support = await as('membership_support');
    const request = await ask(asker);
    const attempt = (set: Partial<typeof privacyRequest.$inferInsert>) =>
      db
        .update(privacyRequest)
        .set(set)
        .where(eq(privacyRequest.id, request))
        .then(
          () => 'accepted',
          () => 'refused',
        );
    const settled = { settledAt: new Date(), settledBy: support.userId };
    for (const set of [
      { details: 'Other words entirely' },
      { userId: support.userId },
      { status: 'assigned', assignedTo: asker.userId },
      { status: 'done', assignedTo: support.userId, answer, ...settled },
      { status: 'withdrawn', ...settled },
    ] as Partial<typeof privacyRequest.$inferInsert>[])
      expect(await attempt(set), JSON.stringify(set)).toBe('refused');
    expect(await attempt({ status: 'assigned', assignedTo: support.userId })).toBe('accepted');
    expect(
      await attempt({ status: 'done', answer, settledAt: new Date(), settledBy: asker.userId }),
    ).toBe('refused');
    expect(await attempt({ status: 'done', answer, ...settled })).toBe('accepted');
    expect(await attempt({ status: 'assigned' })).toBe('refused');
    await expect(
      db.execute(sql`update privacy_request_step set note = 'x' where request_id = ${request}`),
    ).rejects.toThrow();
  });
});
