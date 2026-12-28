import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isOwnPage } from '@/app/own-page';
import { getChangeHistory } from '@/modules/governance';
import {
  discardDraft,
  getPage,
  getVersion,
  listPages,
  publishPage,
  readPublishedPages,
  restoreVersion,
  saveDraft,
  WebsiteError,
} from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import { auditEvent, websiteDraft, websiteVersion } from '@/platform/database/schema';
import { stopSender } from '@/platform/jobs/client';
import type { Actor } from '@/platform/permissions/policy';
import { roles } from '@/platform/permissions/roles';
import { originalWords, type PageId, type StoredWords } from '@/website/pages/registry';
import { docOf } from '@/website/pages/rich';
import { actorWith } from '../actor';
import { createPerson } from './people';

// Dashboard step A2: drafts, publishing and earlier versions of a page. Everything is invented.
const db = getDatabase();
let admin: Actor;
beforeAll(async () => {
  admin = actorWith(['it_admin'], { userId: (await createPerson('it_admin')).id });
});
afterAll(async () => {
  await stopSender();
  await db.$client.end();
});

const code = (work: Promise<unknown>) =>
  work.then(
    () => 'done',
    (error: unknown) => (error instanceof WebsiteError ? [error.code, ...error.fields] : error),
  );
const baseOf = async (page: PageId) => (await getPage(db, admin, page)).base;
const publicWords = async (page: PageId) =>
  (await readPublishedPages(db)).find((row) => row.page === page)?.words as StoredWords | undefined;
const save = async (page: PageId, words: object, base?: string) =>
  saveDraft(db, admin, { page, words, base: base ?? (await baseOf(page)) }, isOwnPage);
const publish = async (page: PageId, words: object, more: object = {}) =>
  publishPage(db, admin, { page, words, base: await baseOf(page), ...more }, isOwnPage);
const lastAudit = async (page: PageId) =>
  (
    await db
      .select()
      .from(auditEvent)
      .where(and(eq(auditEvent.targetType, 'website_page'), eq(auditEvent.targetId, page)))
      .orderBy(desc(auditEvent.id))
      .limit(1)
  )[0]!;

describe('a page', () => {
  it('goes from draft to published to an earlier version, and visitors only see what is published', async () => {
    const page = 'leadership';
    const first = originalWords(page);
    expect((await getPage(db, admin, page)).words).toEqual(first);

    await save(page, { ...first, closing: 'A draft line' });
    expect(await publicWords(page)).toBeUndefined();
    expect(await getPage(db, admin, page)).toMatchObject({
      words: { closing: 'A draft line' },
      draft: { savedBy: expect.any(String) },
      versions: [],
    });
    const listed = (await listPages(db, admin)).find((row) => row.page === page)!;
    expect(listed.draft).toBeDefined();
    expect(listed.published).toBeUndefined();
    expect((await lastAudit(page)).action).toBe('website.draft_saved');

    const one = await publish(page, { ...first, closing: 'Line one' }, { note: ' Why  so ' });
    expect(one.version).toBe(1);
    expect((await publicWords(page))!.closing).toBe('Line one');
    expect((await getPage(db, admin, page)).draft).toBeUndefined();
    expect(await lastAudit(page)).toMatchObject({
      action: 'website.page_published',
      actorId: admin.userId,
      reason: 'Why so',
      metadata: { version: 1 },
    });
    await publish(page, { ...first, closing: 'Line two' });

    await restoreVersion(db, admin, { page, version: '1', base: await baseOf(page) });
    // Only a draft: visitors still read the second version.
    expect((await publicWords(page))!.closing).toBe('Line two');
    const restored = await getPage(db, admin, page);
    expect(restored.words.closing).toBe('Line one');
    expect(restored.versions.map(({ version }) => version)).toEqual([2, 1]);
    expect(await lastAudit(page)).toMatchObject({
      action: 'website.page_restored',
      metadata: { version: 1 },
    });
    await publish(page, restored.words);
    expect((await publicWords(page))!.closing).toBe('Line one');
    expect(await getVersion(db, admin, page, 2)).toMatchObject({ closing: 'Line two' });

    // Number 0 is the text from before the first change.
    await restoreVersion(db, admin, { page, version: 0, base: await baseOf(page) });
    expect((await getPage(db, admin, page)).words).toEqual(first);
    await discardDraft(db, admin, { page, base: await baseOf(page) });
    expect((await getPage(db, admin, page)).words.closing).toBe('Line one');
    expect((await lastAudit(page)).action).toBe('website.draft_discarded');

    const history = await getChangeHistory(db, admin, {});
    expect(history.actions).toEqual(
      expect.arrayContaining(['website.page_published', 'website.page_restored']),
    );
  });

  it('is never overwritten by a window that shows older words', async () => {
    const page = 'faqs';
    const words = originalWords(page);
    const old = await baseOf(page);
    const { base } = await save(page, { ...words, moreHeading: 'First window' }, old);
    const change = { ...words, moreHeading: 'Second window' };
    expect(await code(save(page, change, old))).toEqual(['changed_elsewhere']);
    expect(await code(publish(page, change, { base: old }))).toEqual(['changed_elsewhere']);
    expect(await code(restoreVersion(db, admin, { page, version: 0, base: old }))).toEqual([
      'changed_elsewhere',
    ]);
    expect(await code(discardDraft(db, admin, { page, base: old }))).toEqual(['changed_elsewhere']);
    expect((await getPage(db, admin, page)).words.moreHeading).toBe('First window');

    // Also when the draft was thrown away, or published, and nothing seems to be there.
    await discardDraft(db, admin, { page, base });
    expect(await code(save(page, change, base))).toEqual(['changed_elsewhere']);
    await publish(page, { ...words, moreHeading: 'Published' });
    expect(await code(save(page, change, old))).toEqual(['changed_elsewhere']);

    // Two at the same moment: one wins.
    const now = await baseOf(page);
    const both = await Promise.all([
      code(save(page, change, now)),
      code(publish(page, change, { base: now })),
    ]);
    expect(both.filter((one) => one === 'done')).toHaveLength(1);
    expect(both.flat()).toContain('changed_elsewhere');
  });

  it('is not published with empty places, bad links or the same words', async () => {
    const page = 'contact';
    const words = originalWords(page);
    const link = (href: string) => ({
      ...words,
      moreText: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href } }] }],
          },
        ],
      },
    });
    const before = await db.$count(websiteVersion);
    expect(await code(publish(page, words))).toEqual(['nothing_new']);
    expect(await code(publish(page, { ...words, moreHeading: '' }))).toEqual([
      'missing',
      'moreHeading',
    ]);
    // A draft may be unfinished, but not harmful.
    expect(await code(save(page, { ...words, moreHeading: '' }))).toBe('done');
    for (const send of [save, publish]) {
      expect(await code(send(page, link('javascript:alert(1)')))).toEqual(['link', 'moreText']);
      expect(await code(send(page, link('/staff')))).toEqual(['own_page', 'moreText']);
      expect(await code(send(page, link('/about/../admin')))).toEqual(['own_page', 'moreText']);
      expect(await code(send(page, { ...words, moreText: '<b>x</b>' }))).toEqual([
        'invalid_input',
        'moreText',
      ]);
      expect(await code(send(page, { ...words, moreHeading: 'a'.repeat(161) }))).toEqual([
        'long',
        'moreHeading',
      ]);
    }
    expect(await db.$count(websiteVersion)).toBe(before);
    expect(await code(publish(page, link('/faqs')))).toBe('done');
  });

  it('refuses pages and versions that do not exist', async () => {
    const base = 'none:0';
    for (const page of ['terms', 'constructor', '__proto__', '', null, 3])
      expect(await code(saveDraft(db, admin, { page, base, words: {} }, isOwnPage))).toEqual([
        'invalid_input',
      ]);
    expect(await code(saveDraft(db, admin, undefined, isOwnPage))).toEqual(['invalid_input']);
    expect(await code(getVersion(db, admin, 'shop', 9))).toEqual(['not_found']);
    expect(await code(restoreVersion(db, admin, { page: 'shop', base, version: 9 }))).toEqual([
      'not_found',
    ]);
    expect(await code(discardDraft(db, admin, { page: 'shop', base }))).toEqual(['not_found']);
  });

  it('can still be opened and mended when its saved words no longer fit', async () => {
    const page = 'shop';
    await db
      .insert(websiteVersion)
      .values({ page, version: 1, words: { introduction: 7 }, publishedBy: admin.userId });
    const opened = await getPage(db, admin, page);
    expect(opened).toMatchObject({ unreadable: true, words: originalWords(page) });
    expect(await code(publish(page, opened.words))).toBe('done');
    expect((await getPage(db, admin, page)).unreadable).toBe(false);
  });
});

describe('the rules', () => {
  it('keep a published version as it was, in the database itself', async () => {
    const [row] = await db
      .insert(websiteVersion)
      .values({ page: 'rules', version: 1, words: {}, publishedBy: admin.userId })
      .returning();
    const mine = eq(websiteVersion.id, row!.id);
    await expect(db.update(websiteVersion).set({ note: 'x' }).where(mine)).rejects.toThrow();
    await expect(db.update(websiteVersion).set({ words: {} }).where(mine)).rejects.toThrow();
    await expect(db.delete(websiteVersion).where(mine)).rejects.toThrow();
    const values = { page: 'rules', words: {}, publishedBy: admin.userId };
    await expect(db.insert(websiteVersion).values({ ...values, version: 1 })).rejects.toThrow();
    await expect(db.insert(websiteVersion).values({ ...values, version: 0 })).rejects.toThrow();
    await expect(
      db.insert(websiteDraft).values({ page: 'no page', words: {}, savedBy: admin.userId }),
    ).rejects.toThrow();
    await expect(
      db.insert(websiteDraft).values({ page: 'rules', words: [], savedBy: admin.userId }),
    ).rejects.toThrow();
  });

  it('refuse everybody but the super admin, also without the second step', async () => {
    const page = 'home';
    const words = { ...originalWords(page), welcomeText: docOf([randomUUID()]) };
    const input = { page, base: 'none:0', words, version: 0 };
    const refused = [
      ...roles.filter((role) => role !== 'it_admin').map((role) => actorWith([role])),
      { ...admin, mfaVerified: false },
    ];
    expect(refused).toHaveLength(13);
    for (const actor of refused)
      for (const work of [
        listPages(db, actor),
        getPage(db, actor, page),
        getVersion(db, actor, page, 0),
        saveDraft(db, actor, input, isOwnPage),
        publishPage(db, actor, input, isOwnPage),
        restoreVersion(db, actor, input),
        discardDraft(db, actor, input),
      ])
        expect(await code(work), actor.roles.join()).toEqual(['not_allowed']);
    expect(await publicWords(page)).toBeUndefined();
  });
});
