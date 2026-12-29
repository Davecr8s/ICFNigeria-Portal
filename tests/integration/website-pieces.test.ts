import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isOwnPage } from '@/app/own-page';
import {
  countPublications,
  discardDraft,
  erasePicture,
  getPage,
  getVersion,
  listPictures,
  listPieces,
  publishPage,
  readPictureCopy,
  readPublishedPages,
  readPublishedPieces,
  restoreVersion,
  saveDraft,
  WebsiteError,
  withdrawPiece,
} from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import {
  auditEvent,
  storedFile,
  websiteDraft,
  websitePicture,
  websiteVersion,
} from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';
import type { PrivateStorage } from '@/platform/storage/storage';
import { sha256 } from '@/platform/files/upload';
import { kindOf, type PieceId, type PieceKind } from '@/website/lists/pieces';
import { firstPiece, type ListContent } from '@/website/lists/registry';
import { actorWith } from '../actor';
import { png } from '../sample-files';
import { createPerson } from './people';

// Dashboard step A3.2: articles and albums, each with a draft, versions and an address of its own. All is invented.
const db = getDatabase();
let admin: Actor;
let bytes: Buffer;
beforeAll(async () => {
  admin = actorWith(['it_admin'], { userId: (await createPerson('it_admin')).id });
  bytes = await png();
});
afterAll(async () => {
  // Other tests read the website too: what the project has comes back, and what was added goes.
  for (const kind of ['article', 'album'] as const)
    for (const { page, withdrawn } of await readPublishedPieces(db, kind)) {
      const id = page as PieceId;
      if ((await getPage(db, admin, id)).hasFirst) await code(publish(id, firstPiece(id)));
      else if (!withdrawn) await withdraw(id);
    }
  await stopSender();
  await db.$client.end();
});

const code = (work: Promise<unknown>) =>
  work.then(
    () => 'done',
    (error: unknown) => (error instanceof WebsiteError ? [error.code, ...error.fields] : error),
  );
const fresh = (kind: PieceKind): PieceId =>
  `${kind}:new-${randomUUID().replaceAll('-', '').slice(0, 16)}`;
const baseOf = async (page: PieceId) => (await getPage(db, admin, page)).base;
const save = async (page: PieceId, words: unknown) =>
  saveDraft(db, admin, { page, words, base: await baseOf(page) }, isOwnPage);
const publish = async (page: PieceId, words: unknown, more: object = {}) =>
  publishPage(db, admin, { page, words, base: await baseOf(page), ...more }, isOwnPage);
const withdraw = async (page: PieceId, reason: unknown = 'Asked for') =>
  withdrawPiece(db, admin, { page, base: await baseOf(page), reason });
const now = async (page: PieceId) =>
  (await readPublishedPieces(db, kindOf(page))).find((row) => row.page === page);
/** A finished article or album like one of the project, with other settings. */
const like = (id: PieceId, settings: object): ListContent => {
  const first = firstPiece(id);
  return { ...first, settings: { ...first.settings, ...settings } };
};
const article = (title: string, more: object = {}) => like('article:icw-2025', { title, ...more });
const lastAudit = async (targetId: string) =>
  (
    await db
      .select()
      .from(auditEvent)
      .where(eq(auditEvent.targetId, targetId))
      .orderBy(desc(auditEvent.id))
      .limit(1)
  )[0]!;
const storage = { get: async () => bytes } as unknown as PrivateStorage;
async function newPicture() {
  const [file] = await db
    .insert(storedFile)
    .values({
      kind: 'website_picture',
      storageKey: `files/website_picture/${randomUUID()}`,
      originalName: 'a.png',
      contentType: 'image/png',
      byteSize: bytes.length,
      sha256: sha256(bytes),
      scanStatus: 'clean',
      checkedAt: new Date(),
      releasedType: 'image/png',
      releasedSize: bytes.length,
      releasedSha256: sha256(bytes),
      uploadedBy: admin.userId,
    })
    .returning();
  const [picture] = await db
    .insert(websitePicture)
    .values({ fileId: file!.id, description: 'A blue sign', width: 40, height: 30 })
    .returning();
  return picture!.id;
}

describe('a new article', () => {
  it('has a draft, gets its address when it is published first, and keeps it', async () => {
    const id = fresh('article');
    expect(await getPage(db, admin, id)).toMatchObject({
      state: 'new',
      hasFirst: false,
      words: firstPiece(id),
      base: 'none:0',
      versions: [],
    });
    // Opening it stores nothing.
    expect(await db.$count(websiteDraft, eq(websiteDraft.page, id))).toBe(0);
    await save(id, { ...firstPiece(id), settings: { ...firstPiece(id).settings, title: 'Half' } });
    expect(await now(id)).toBeUndefined();
    const listed = (await listPieces(db, admin, 'article')).find(({ page }) => page === id)!;
    expect(listed).toMatchObject({ isNew: true, words: { settings: { title: 'Half' } } });
    expect(listed.draft).toBeDefined();
    expect(await lastAudit(id)).toMatchObject({
      action: 'website.draft_saved',
      targetType: 'website_article',
    });

    const count = await countPublications(db);
    const words = article('A Quokka’s Day');
    const done = await publish(id, words, { note: 'First one' });
    expect(done).toEqual({ version: 1, page: 'article:a-quokkas-day' });
    const lasting = done.page as PieceId;
    expect(await now(lasting)).toMatchObject({ withdrawn: false, words });
    expect((await now(lasting))!.since).toBeInstanceOf(Date);
    expect(await countPublications(db)).toBe(count + 1);
    expect(await lastAudit(lasting)).toMatchObject({
      action: 'website.page_published',
      targetType: 'website_article',
      actorId: admin.userId,
      reason: 'First one',
      metadata: { version: 1 },
    });
    // The draft under its number is over, and it is one article, not two.
    const all = (await listPieces(db, admin, 'article')).map(({ page }) => page);
    expect(all).toContain(lasting);
    expect(all).not.toContain(id);

    const again = await publish(lasting, article('Quite another title'));
    expect(again).toEqual({ version: 2, page: lasting });
    // Articles do not come up among the pages and lists.
    expect((await readPublishedPages(db)).some(({ page }) => page.includes(':'))).toBe(false);

    // Nothing of the project stands behind it, so there is no number 0.
    expect(await code(getVersion(db, admin, lasting, 0))).toEqual(['not_found']);
    await restoreVersion(db, admin, { page: lasting, version: 1, base: await baseOf(lasting) });
    expect((await now(lasting))!.version).toBe(2);
    expect((await getPage(db, admin, lasting)).words.settings.title).toBe('A Quokka’s Day');
    await discardDraft(db, admin, { page: lasting, base: await baseOf(lasting) });
    expect((await getPage(db, admin, lasting)).words.settings.title).toBe('Quite another title');
  });

  it('never takes the address of another one, also at the same moment', async () => {
    const words = article('Twin walrus');
    const ids = [fresh('article'), fresh('article'), fresh('article')];
    const done = await Promise.all(ids.map((id) => publish(id, words)));
    expect(done.map(({ page }) => page).sort()).toEqual([
      'article:twin-walrus',
      'article:twin-walrus-2',
      'article:twin-walrus-3',
    ]);
    // Not that of one from the project either, or of one that was taken off.
    expect((await publish(fresh('article'), article('ICW 2025'))).page).toBe('article:icw-2025-2');
    await withdraw('article:twin-walrus-3');
    expect((await publish(fresh('article'), words)).page).toBe('article:twin-walrus-4');
  });

  it('is thrown away completely when it was never published', async () => {
    const id = fresh('album');
    await save(id, firstPiece(id));
    await discardDraft(db, admin, { page: id, base: await baseOf(id) });
    expect((await listPieces(db, admin, 'album')).some(({ page }) => page === id)).toBe(false);
  });

  it('is not published while something is missing or wrong', async () => {
    const id = fresh('article');
    const count = await countPublications(db);
    expect(((await code(publish(id, firstPiece(id)))) as string[])[0]).toBe('missing');
    const wrong = async (settings: object) => code(publish(id, article('Wrong', settings)));
    expect(await wrong({ approvedOn: '' })).toEqual(['missing', 'settings.approvedOn']);
    expect(await wrong({ picture: randomUUID() })).toEqual(['picture', 'settings.picture']);
    expect(await wrong({ date: '2027-13-01' })).toEqual(['invalid_input', 'settings.date']);
    const linked = (href: string) => ({
      body: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }],
          },
        ],
      },
    });
    expect(await wrong(linked('/news-and-articles/../../staff'))).toEqual([
      'own_page',
      'settings.body',
    ]);
    expect(await wrong(linked('javascript:alert(1)'))).toEqual(['link', 'settings.body']);
    const album = firstPiece('album:icw-2026');
    const empty = { ...album, groups: [{ ...album.groups[0]!, items: [] }] };
    expect(await code(publish(fresh('album'), empty))).toEqual(['count']);
    expect(await countPublications(db)).toBe(count);
  });
});

describe('an article or album of the project', () => {
  it('is taken off with a reason and comes back at the same address', async () => {
    const id = 'album:icw-2025';
    const old = await baseOf(id);
    expect(await getPage(db, admin, id)).toMatchObject({ state: 'shown', hasFirst: true });
    for (const reason of ['', '  ', null, 'x'.repeat(201)])
      expect(await code(withdraw(id, reason))).toEqual(['invalid_input']);
    await save(id, like(id, { title: 'Half done' }));
    // A window that shows older words cannot take it off.
    expect(await code(withdrawPiece(db, admin, { page: id, base: old, reason: 'x' }))).toEqual([
      'changed_elsewhere',
    ]);
    await withdraw(id, ' Somebody asked for it ');
    expect(await now(id)).toMatchObject({ withdrawn: true, words: {} });
    expect(await lastAudit(id)).toMatchObject({
      action: 'website.page_withdrawn',
      targetType: 'website_album',
      reason: 'Somebody asked for it',
    });
    // The unfinished draft is still there, and the versions too.
    const opened = await getPage(db, admin, id);
    expect(opened).toMatchObject({
      state: 'withdrawn',
      words: { settings: { title: 'Half done' } },
    });
    expect(opened.unreadable).toBe(false);
    expect(opened.versions[0]).toMatchObject({ withdrawn: true, note: 'Somebody asked for it' });
    await discardDraft(db, admin, { page: id, base: await baseOf(id) });
    expect((await getPage(db, admin, id)).words).toEqual(firstPiece(id));
    expect((await listPieces(db, admin, 'album')).find(({ page }) => page === id)).toMatchObject({
      withdrawn: true,
      isNew: false,
    });
    expect(await code(withdraw(id))).toEqual(['nothing_new']);

    // The same words as before are something new now.
    expect(await publish(id, firstPiece(id))).toMatchObject({ page: id });
    expect(await now(id)).toMatchObject({ withdrawn: false, words: firstPiece(id) });
  });

  it('cannot be taken off and published at the same moment', async () => {
    const id = 'article:icw-2025';
    const base = await baseOf(id);
    const both = await Promise.all([
      code(withdrawPiece(db, admin, { page: id, base, reason: 'Race' })),
      code(publishPage(db, admin, { page: id, base, words: article('Race') }, isOwnPage)),
    ]);
    expect(both.filter((one) => one === 'done')).toHaveLength(1);
    expect(both.flat()).toContain('changed_elsewhere');
  });

  it('shows an added photograph to visitors only while it is published, and lets it be erased after that', async () => {
    const id = 'album:icw-2026';
    const picture = await newPicture();
    const { settings, groups } = firstPiece(id);
    const added = { id: 'new-0000aaaa', values: { picture, alt: 'A blue sign' } };
    const words = { settings, groups: [{ ...groups[0]!, items: [...groups[0]!.items, added] }] };
    const seen = () => readPictureCopy(db, null, picture, 400, storage);
    await save(id, words);
    expect(await seen()).toBeNull();
    await publish(id, words);
    expect(await seen()).not.toBeNull();
    // The new photograph gets a lasting name, and those that were there keep theirs.
    const items = ((await now(id))!.words as ListContent).groups[0]!.items;
    expect(items.slice(0, -1)).toEqual(groups[0]!.items);
    expect(items.at(-1)!.id).not.toMatch(/^new-/);
    const row = async () => (await listPictures(db, admin)).find((one) => one.id === picture)!;
    expect((await row()).published).toEqual([id]);
    expect(await code(erasePicture(db, admin, { id: picture, reason: 'x' }))).toEqual(['in_use']);

    await withdraw(id);
    expect(await seen()).toBeNull();
    expect((await row()).published).toEqual([]);
    expect(await code(erasePicture(db, admin, { id: picture, reason: 'x' }))).toBe('done');
    // It cannot come back with a photograph that is gone.
    expect(((await code(publish(id, (await getPage(db, admin, id)).words))) as string[])[0]).toBe(
      'picture',
    );
  });
});

describe('the rules', () => {
  it('know no other kinds, and no addresses that nobody published', async () => {
    const base = 'none:0';
    const words = article('x');
    for (const page of ['news:a', 'article:', 'article:A', 'article:a:b', 'album:../x', 7]) {
      const input = { page, base, words, reason: 'x' };
      expect(await code(saveDraft(db, admin, input, isOwnPage))).toEqual(['invalid_input']);
      expect(await code(publishPage(db, admin, input, isOwnPage))).toEqual(['invalid_input']);
      expect(await code(withdrawPiece(db, admin, input))).toEqual(['invalid_input']);
    }
    const page = 'article:nobody-wrote-this' as const;
    const input = { page, base, words, reason: 'x', version: 0 };
    for (const work of [
      getPage(db, admin, page),
      saveDraft(db, admin, input, isOwnPage),
      publishPage(db, admin, input, isOwnPage),
      withdrawPiece(db, admin, input),
      restoreVersion(db, admin, input),
    ])
      expect(await code(work)).toEqual(['not_found']);
    // A page or a list is never taken off, and neither is a draft.
    for (const other of ['home', 'products'])
      expect(await code(withdrawPiece(db, admin, { page: other, base, reason: 'x' }))).toEqual([
        'invalid_input',
      ]);
    expect(await code(withdraw(fresh('article')))).toEqual(['not_found']);
    expect(await db.$count(websiteVersion, eq(websiteVersion.page, page))).toBe(0);
  });

  it('refuse everybody but the super admin, also without the second step', async () => {
    const id = fresh('article');
    await save(id, article('Secret draft'));
    const input = {
      page: id,
      base: await baseOf(id),
      words: article('Not theirs'),
      version: 0,
      reason: 'x',
    };
    const refused = [
      ...roles.filter((role) => role !== 'it_admin').map((role) => actorWith([role])),
      { ...admin, mfaVerified: false },
    ];
    expect(refused).toHaveLength(13);
    for (const actor of refused)
      for (const work of [
        listPieces(db, actor, 'article'),
        getPage(db, actor, id),
        getVersion(db, actor, 'article:icw-2025', 0),
        saveDraft(db, actor, input, isOwnPage),
        publishPage(db, actor, input, isOwnPage),
        withdrawPiece(db, actor, input),
        withdrawPiece(db, actor, { ...input, page: 'article:icw-2025' }),
        restoreVersion(db, actor, input),
        discardDraft(db, actor, input),
      ])
        expect(await code(work), actor.roles.join()).toEqual(['not_allowed']);
    expect((await getPage(db, admin, id)).words.settings.title).toBe('Secret draft');
    expect(
      await db.$count(
        auditEvent,
        and(eq(auditEvent.targetId, id), eq(auditEvent.action, 'website.draft_saved')),
      ),
    ).toBe(1);
    await discardDraft(db, admin, { page: id, base: await baseOf(id) });
  });
});
