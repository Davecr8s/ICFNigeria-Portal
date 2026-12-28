import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isOwnPage } from '@/app/own-page';
import {
  addPicture,
  createPictureMeasure,
  describePicture,
  discardDraft,
  erasePicture,
  getPage,
  getVersion,
  listLists,
  listPictures,
  publishPage,
  readPictureCopy,
  readPictures,
  readPublishedPages,
  restoreVersion,
  saveDraft,
  WebsiteError,
} from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  notification,
  storedFile,
  websiteDraft,
  websitePicture,
} from '@/platform/database/schema';
import { decideFile } from '@/platform/files/access';
import { createFileCheck } from '@/platform/files/check';
import { createFileErase } from '@/platform/files/retention';
import { createScanner } from '@/platform/files/scanner';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';
import { createStorage, type PrivateStorage } from '@/platform/storage/storage';
import { firstList, type ListContent, type ListId } from '@/website/lists/registry';
import { actorWith } from '../actor';
import { pdf, png, program, testVirus } from '../sample-files';
import { createPerson } from './people';

// Dashboard step A3.1: the lists and the picture library. Everything is invented.
const db = getDatabase();
let admin: Actor;
let folder: string;
let storage: PrivateStorage;
beforeAll(async () => {
  admin = actorWith(['it_admin'], { userId: (await createPerson('it_admin')).id });
  folder = await mkdtemp(path.join(tmpdir(), 'icf-pictures-'));
  storage = createStorage({ STORAGE_MODE: 'local' }, folder);
});
afterAll(async () => {
  // Other tests read the website too.
  for (const { page } of await readPublishedPages(db))
    if (page === 'products' || page === 'partners') await code(publish(page, firstList(page)));
  await rm(folder, { recursive: true, force: true });
  await stopSender();
  await db.$client.end();
});

const code = (work: Promise<unknown>) =>
  work.then(
    () => 'done',
    (error: unknown) => (error instanceof WebsiteError ? [error.code, ...error.fields] : error),
  );
const problemOf = async (work: Promise<unknown>) => ((await code(work)) as string[])[0];
const baseOf = async (page: ListId) => (await getPage(db, admin, page)).base;
const publish = async (page: ListId, words: unknown, more: object = {}) =>
  publishPage(db, admin, { page, words, base: await baseOf(page), ...more }, isOwnPage);
const save = async (page: ListId, words: unknown) =>
  saveDraft(db, admin, { page, words, base: await baseOf(page) }, isOwnPage);
const publicList = async (page: ListId) =>
  (await readPublishedPages(db)).find((row) => row.page === page)?.words as ListContent | undefined;
/** The list with one more entry at the end. */
const plus = (id: ListId, values: object, entry = `new-${randomUUID().slice(0, 8)}`) => {
  const first = firstList(id);
  const [group, ...groups] = first.groups;
  const like = group!.items[0]!;
  const added = { id: entry, values: { ...like.values, ...values } };
  return { ...first, groups: [{ ...group!, items: [...group!.items, added] }, ...groups] };
};
const lastAudit = async (targetId: string) =>
  (
    await db
      .select()
      .from(auditEvent)
      .where(eq(auditEvent.targetId, targetId))
      .orderBy(desc(auditEvent.id))
      .limit(1)
  )[0]!;

const details = { description: 'A blue sign', agreed: 'yes' };
const add = async (bytes: Uint8Array, name = 'a.png', more: object = {}) =>
  addPicture(db, admin, { name, bytes, ...details, ...more }, storage);
const fileOf = async (id: string) =>
  (
    await db
      .select({ file: storedFile, picture: websitePicture })
      .from(websitePicture)
      .innerJoin(storedFile, eq(storedFile.id, websitePicture.fileId))
      .where(eq(websitePicture.id, id))
  )[0]!;
/** What the worker does with a new file. */
async function check(id: string) {
  const { file } = await fileOf(id);
  const outcome = await createFileCheck(
    db,
    storage,
    createScanner({ SCAN_MODE: 'local' }),
  )({ fileId: file.id });
  await createPictureMeasure(db, storage)(file.id);
  return outcome;
}
async function newPicture() {
  const added = await add(await png());
  if ('problem' in added) throw new Error(added.problem);
  await check(added.id);
  return added.id;
}
const copy = (actor: Actor | null, id: string) => readPictureCopy(db, actor, id, 400, storage);

describe('a list', () => {
  it('goes from draft to published to an earlier version, and gives new entries an address', async () => {
    expect((await getPage(db, admin, 'products')).words).toEqual(firstList('products'));
    const wanted = plus('products', { title: 'Quokka Quarterly', price: '100000', earlier: '' });
    await save('products', wanted);
    expect(await publicList('products')).toBeUndefined();
    const standing = (await listLists(db, admin)).find(({ page }) => page === 'products')!;
    expect(standing.draft).toBeDefined();
    expect(standing.published).toBeUndefined();

    await publish('products', wanted, { note: 'One more' });
    const shown = (await publicList('products'))!.groups[0]!.items.map(({ id }) => id);
    expect(shown).toHaveLength(4);
    expect(shown.at(-1)).toBe('quokka-quarterly');
    expect(await lastAudit('products')).toMatchObject({
      action: 'website.page_published',
      targetType: 'website_list',
      actorId: admin.userId,
      reason: 'One more',
    });
    // The same again is nothing new.
    const { words } = await getPage(db, admin, 'products');
    expect(await code(publish('products', words))).toEqual(['nothing_new']);

    await restoreVersion(db, admin, {
      page: 'products',
      version: 0,
      base: await baseOf('products'),
    });
    expect((await publicList('products'))!.groups[0]!.items).toHaveLength(4);
    expect((await getPage(db, admin, 'products')).words).toEqual(firstList('products'));
    await discardDraft(db, admin, { page: 'products', base: await baseOf('products') });
    expect((await getPage(db, admin, 'products')).words).toEqual(words);
  });

  it('is refused with a reason, and then nothing changes', async () => {
    const before = await readPublishedPages(db);
    const id = 'new-0000aaaa';
    const refuse = async (list: ListId, values: object) =>
      code(publish(list, plus(list, values, id)));
    expect(await refuse('slides', { link: '/staff' })).toEqual(['own_page', `${id}.link`]);
    expect(await refuse('slides', { link: 'http://example.test' })).toEqual(['link', `${id}.link`]);
    expect(await refuse('slides', { alt: '' })).toEqual(['missing', `${id}.alt`]);
    expect(await refuse('products', { price: 'free' })).toEqual(['number', `${id}.price`]);
    expect(await refuse('products', { earlier: '150' })).toEqual(['number', `${id}.earlier`]);
    expect(await refuse('products', { earlier: '100000' })).toEqual(['price', `${id}.earlier`]);
    expect(await refuse('partners', { picture: 'partners/nobody' })).toEqual([
      'picture',
      `${id}.picture`,
    ]);
    expect(await refuse('partners', { picture: randomUUID() })).toEqual([
      'picture',
      `${id}.picture`,
    ]);
    const { groups } = firstList('slides');
    const none = { settings: {}, groups: [{ ...groups[0]!, items: [] }] };
    expect(await code(publish('slides', none))).toEqual(['count']);
    expect(await code(publish('slides', { settings: {}, groups: [] }))).toEqual(['invalid_input']);
    const old = await baseOf('partners');
    await save('partners', plus('partners', { name: 'First window' }));
    expect(
      await code(
        saveDraft(
          db,
          admin,
          { page: 'partners', words: firstList('partners'), base: old },
          isOwnPage,
        ),
      ),
    ).toEqual(['changed_elsewhere']);
    await discardDraft(db, admin, { page: 'partners', base: await baseOf('partners') });
    expect(await readPublishedPages(db)).toEqual(before);
  });
});

describe('a picture', () => {
  it('is checked, measured and shown to visitors only while a published page has it', async () => {
    const added = await add(await png());
    const id = (added as { id: string }).id;
    const row = async () => (await listPictures(db, admin)).find((one) => one.id === id)!;
    expect(await row()).toMatchObject({ state: 'checking', picture: undefined });
    // Not before the check: not for anybody, and not on a page.
    expect(await copy(admin, id)).toBeNull();
    const list = plus('partners', { name: 'Example Ltd', picture: id });
    expect(await problemOf(publish('partners', list))).toBe('picture');

    expect(await check(id)).toBe('released');
    expect(await row()).toMatchObject({ state: 'ready', width: 40, height: 30, published: [] });
    expect(await check(id)).toBe('already_checked');
    // The page shows how the check went, so no email is sent about each picture.
    const { file } = await fileOf(id);
    expect(await db.$count(notification, eq(notification.targetId, file.id))).toBe(0);

    const visitor = await actorWith(['member'], { userId: (await createPerson('member')).id });
    for (const actor of [null, visitor, actorWith(['president'])])
      expect(await copy(actor, id)).toBeNull();
    expect(await sharp((await copy(admin, id))!).metadata()).toMatchObject({ format: 'webp' });

    await save('partners', list);
    expect(await copy(null, id)).toBeNull();
    expect(await row()).toMatchObject({ published: [], drafts: ['partners'] });
    await publish('partners', list);
    expect(await copy(null, id)).not.toBeNull();
    expect(await row()).toMatchObject({ published: ['partners'], drafts: [] });
    // It cannot be erased while visitors see it.
    expect(await code(erasePicture(db, admin, { id, reason: 'Asked for' }))).toEqual(['in_use']);

    await publish('partners', firstList('partners'));
    expect(await copy(null, id)).toBeNull();
    await erasePicture(db, admin, { id, reason: 'Asked for' });
    expect(await lastAudit(id)).toMatchObject({
      action: 'website.picture_erased',
      reason: 'Asked for',
    });
    expect(await copy(admin, id)).toBeNull();
    expect(await readPictures(db, [id])).toEqual([]);
    expect(await createFileErase(db, storage)({ fileId: file.id })).toBe('erased');
    expect(await storage.get(file.storageKey)).toBeNull();
    expect((await listPictures(db, admin)).some((one) => one.id === id)).toBe(false);

    // An earlier version with it can be looked at and restored, but not published without another picture.
    const { versions } = await getPage(db, admin, 'partners');
    const version = versions.at(-1)!.version;
    await getVersion(db, admin, 'partners', version);
    await restoreVersion(db, admin, { page: 'partners', version, base: await baseOf('partners') });
    const { words } = await getPage(db, admin, 'partners');
    expect(await problemOf(publish('partners', words))).toBe('picture');
    await discardDraft(db, admin, { page: 'partners', base: await baseOf('partners') });
    expect(await code(erasePicture(db, admin, { id, reason: 'Again' }))).toEqual(['not_found']);
  });

  it('is measured later if the check was over before its description was saved', async () => {
    const [file] = await db
      .insert(storedFile)
      .values({
        kind: 'website_picture',
        storageKey: `files/website_picture/${randomUUID()}`,
        originalName: 'a.png',
        contentType: 'image/png',
        byteSize: 1,
        sha256: '0'.repeat(64),
        scanStatus: 'clean',
        checkedAt: new Date(),
        releasedType: 'image/png',
        releasedSize: 1,
        releasedSha256: '0'.repeat(64),
        uploadedBy: admin.userId,
      })
      .returning();
    const measure = createPictureMeasure(db, { ...storage, get: () => png() });
    await expect(measure(file!.id)).rejects.toThrow('not saved yet');
    const [picture] = await db
      .insert(websitePicture)
      .values({ fileId: file!.id, description: 'A blue sign' })
      .returning();
    await measure(file!.id);
    expect((await fileOf(picture!.id)).picture.width).toBeGreaterThan(0);
  });

  it('cannot be published and erased at the same moment', async () => {
    for (let round = 0; round < 4; round++) {
      const id = await newPicture();
      const list = plus('partners', { name: `Example ${round}`, picture: id });
      const [published, erased] = await Promise.all([
        code(publish('partners', list)),
        code(erasePicture(db, admin, { id, reason: 'Race' })),
      ]);
      expect([published, erased].filter((one) => one === 'done')).toHaveLength(1);
      if (published === 'done') expect(await copy(null, id)).not.toBeNull();
      else expect((published as string[])[0]).toBe('picture');
    }
  });

  it('is refused when it is something else, and kept nowhere', async () => {
    const problem = async (bytes: Uint8Array, name?: string, more?: object) =>
      ((await add(bytes, name, more)) as { problem?: string }).problem;
    expect(await problem(program, 'a.png')).toBe('wrong_type');
    expect(await problem(pdf(), 'a.pdf')).toBe('wrong_type');
    expect(await problem(Buffer.from('<svg onload="x()"/>'), 'a.svg')).toBe('wrong_type');
    expect(await problem(new Uint8Array())).toBe('empty');
    expect(await problem(new Uint8Array(10 * 1024 * 1024 + 1))).toBe('too_large');
    expect(await problem(await png(), 'a.png', { agreed: null })).toBe('invalid_input');
    expect(await problem(await png(), 'a.png', { description: ' \u0000 ' })).toBe('invalid_input');
    expect(await problem(await png(), 'a.png', { description: 'x'.repeat(301) })).toBe(
      'invalid_input',
    );
    // These pass the first look, and the worker stops them.
    for (const bytes of [
      (await png()).subarray(0, 60),
      Buffer.concat([await png(), Buffer.from(testVirus)]),
    ]) {
      const added = (await add(bytes)) as { id: string };
      await check(added.id);
      const listed = (await listPictures(db, admin)).find(({ id }) => id === added.id)!;
      expect(listed.state).toBe('refused');
      expect(await copy(admin, added.id)).toBeNull();
      expect(await storage.get((await fileOf(added.id)).file.storageKey)).toBeNull();
    }
  });

  it('keeps its place in the file rules: closed to other staff, and open to nobody who only knows its number', async () => {
    const id = await newPicture();
    const { file } = await fileOf(id);
    expect((await decideFile(db, admin, file.id)).decision).toBe('allowed');
    expect((await decideFile(db, actorWith(['president']), file.id)).decision).toBe('denied');
    expect((await decideFile(db, null, file.id)).decision).toBe('unauthenticated');
    for (const wrong of ['', 'x', `${id}'`, '../x', randomUUID()])
      expect(await copy(admin, wrong)).toBeNull();
    await describePicture(db, admin, { id, description: '  A green   sign ' });
    expect((await readPictures(db, [id, id, 'x', 'leaders/a']))[0]).toMatchObject({
      description: 'A green sign',
    });
    expect(await code(describePicture(db, admin, { id, description: ' ' }))).toEqual([
      'invalid_input',
    ]);
    expect(await code(erasePicture(db, admin, { id, reason: '' }))).toEqual(['invalid_input']);
  });

  it('is closed to everybody but the super admin, also without the second step', async () => {
    const id = await newPicture();
    const refused = [
      ...roles.filter((role) => role !== 'it_admin').map((role) => actorWith([role])),
      { ...admin, mfaVerified: false },
    ];
    expect(refused).toHaveLength(13);
    const input = { page: 'leaders', base: 'none:0', words: firstList('leaders'), version: 0 };
    for (const actor of refused) {
      for (const work of [
        listLists(db, actor),
        getPage(db, actor, 'leaders'),
        saveDraft(db, actor, input, isOwnPage),
        publishPage(db, actor, input, isOwnPage),
        restoreVersion(db, actor, input),
        listPictures(db, actor),
        describePicture(db, actor, { id, description: 'x' }),
        erasePicture(db, actor, { id, reason: 'x' }),
      ])
        expect(await code(work), actor.roles.join()).toEqual(['not_allowed']);
      expect(
        await addPicture(db, actor, { name: 'a.png', bytes: await png(), ...details }, storage),
      ).toEqual({ problem: 'not_allowed' });
      expect(await copy(actor, id)).toBeNull();
    }
    expect(await publicList('leaders')).toBeUndefined();
  });

  it('has rules in the database too', async () => {
    const { picture, file } = await fileOf(await newPicture());
    const mine = eq(websitePicture.id, picture.id);
    const set = (values: object) => db.update(websitePicture).set(values).where(mine);
    await expect(set({ description: '' })).rejects.toThrow();
    await expect(set({ width: null })).rejects.toThrow();
    await expect(set({ width: 0 })).rejects.toThrow();
    await expect(
      db.insert(websitePicture).values({ fileId: file.id, description: 'x' }),
    ).rejects.toThrow();
    // The portal may not delete it.
    await expect(db.delete(websitePicture).where(mine)).rejects.toThrow();
    const values = { words: {}, savedBy: admin.userId };
    await db.insert(websiteDraft).values({ page: 'article:a-new-year', ...values });
    for (const page of ['article:', 'article:A', 'article:a:b', `a:${'x'.repeat(121)}`])
      await expect(db.insert(websiteDraft).values({ page, ...values }), page).rejects.toThrow();
    expect(
      await db.$count(
        auditEvent,
        and(eq(auditEvent.targetId, picture.id), eq(auditEvent.action, 'website.picture_added')),
      ),
    ).toBe(1);
  });
});
