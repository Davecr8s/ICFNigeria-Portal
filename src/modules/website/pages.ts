import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { user, websiteDraft, websiteVersion } from '@/platform/database/schema';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import {
  fieldsOf,
  isPageId,
  missingIn,
  originalWords,
  pageIds,
  readWords,
  WordsError,
  type PageId,
  type StoredWords,
} from '@/website/pages/registry';
import { linksOf } from '@/website/pages/rich';
import { WebsiteError } from './errors';

/** How many earlier versions a page lists. Older ones stay in the database. */
export const versionsShown = 50;

function allow(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new WebsiteError('not_allowed');
}

/** One change of a page at a time, also when it has no row yet. */
const lockPage = (tx: Transaction, page: PageId) =>
  tx.execute(sql`select pg_advisory_xact_lock(72419100, hashtext(${page}))`);

const draftOf = async (db: Executor, page: PageId) =>
  (
    await db
      .select({
        copy: websiteDraft.copy,
        words: websiteDraft.words,
        savedAt: websiteDraft.savedAt,
        savedBy: user.name,
      })
      .from(websiteDraft)
      .innerJoin(user, eq(user.id, websiteDraft.savedBy))
      .where(and(eq(websiteDraft.page, page), sql`${websiteDraft.words} <> '{}'`))
  )[0];
const versionsOf = (db: Executor, page: PageId, limit: number) =>
  db
    .select({
      version: websiteVersion.version,
      note: websiteVersion.note,
      publishedAt: websiteVersion.createdAt,
      publishedBy: user.name,
    })
    .from(websiteVersion)
    .innerJoin(user, eq(user.id, websiteVersion.publishedBy))
    .where(eq(websiteVersion.page, page))
    .orderBy(desc(websiteVersion.version))
    .limit(limit);

/** Names the draft and the version that a window started from. If either is new, that window is out of date. */
const baseOf = (draft: { copy: string } | undefined, version: number | undefined) =>
  `${draft?.copy ?? 'none'}:${version ?? 0}`;

/** The words that a version had. Number 0 is the text from before the first publication. */
async function wordsOf(db: Executor, page: PageId, version: number): Promise<StoredWords> {
  if (version === 0) return originalWords(page);
  const [row] = await db
    .select({ words: websiteVersion.words })
    .from(websiteVersion)
    .where(and(eq(websiteVersion.page, page), eq(websiteVersion.version, version)));
  if (!row) throw new WebsiteError('not_found');
  return check(page, row.words);
}

function check(page: PageId, words: unknown): StoredWords {
  try {
    return readWords(page, words);
  } catch (error) {
    if (!(error instanceof WordsError)) throw error;
    throw new WebsiteError(
      error.problem === 'invalid' ? 'invalid_input' : error.problem,
      error.field ? [error.field] : [],
    );
  }
}

/**
 * The last published version of each page. The only part of this module that asks for no permission, because every
 * visitor reads it. Drafts and earlier versions are never in it.
 */
export const readPublishedPages = (db: Database) =>
  db
    .selectDistinctOn([websiteVersion.page], {
      page: websiteVersion.page,
      version: websiteVersion.version,
      words: websiteVersion.words,
    })
    .from(websiteVersion)
    .orderBy(websiteVersion.page, desc(websiteVersion.version));

/** Every page that can be edited, and how each one stands. */
export async function listPages(db: Database, actor: Actor) {
  allow(actor, 'website:edit');
  return Promise.all(
    pageIds.map(async (page) => {
      const draft = await draftOf(db, page);
      const [last] = await versionsOf(db, page, 1);
      return {
        page,
        draft: draft && { savedAt: draft.savedAt, savedBy: draft.savedBy },
        published: last && { at: last.publishedAt, by: last.publishedBy, version: last.version },
      };
    }),
  );
}

/** What the editor of one page starts with: the draft if there is one, otherwise what visitors read now. */
export async function getPage(db: Database, actor: Actor, page: PageId) {
  allow(actor, 'website:edit');
  const draft = await draftOf(db, page);
  const versions = await versionsOf(db, page, versionsShown);
  const current = versions[0]?.version;
  const words = draft
    ? Promise.resolve(draft.words).then((saved) => check(page, saved))
    : wordsOf(db, page, current ?? 0);
  // Words that no longer fit must not lock the page: the first ones can then be published again.
  const readable = await words.catch((error: unknown) => {
    if (error instanceof WebsiteError) return null;
    throw error;
  });
  return {
    words: readable ?? (originalWords(page) as StoredWords),
    unreadable: readable === null,
    base: baseOf(draft, current),
    draft: draft && { savedAt: draft.savedAt, savedBy: draft.savedBy },
    versions,
  };
}

/** The words of one version, to look at. */
export async function getVersion(db: Database, actor: Actor, page: PageId, version: number) {
  allow(actor, 'website:edit');
  return wordsOf(db, page, version);
}

const target = z.object({ page: z.custom<PageId>(isPageId), base: z.string().min(1).max(60) });
const note = z
  .string()
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .pipe(z.string().max(200))
  .optional();

function read<Shape extends z.ZodType>(shape: Shape, input: unknown): z.output<Shape> {
  const parsed = shape.safeParse(input);
  if (!parsed.success) throw new WebsiteError('invalid_input');
  return parsed.data;
}

/** Runs one change of a page, if the window that asks for it still shows the latest words. */
async function change<Result>(
  db: Database,
  { page, base }: { page: PageId; base: string },
  work: (tx: Transaction, now: { draft: boolean; version: number }) => Promise<Result>,
) {
  return db.transaction(async (tx) => {
    await lockPage(tx, page);
    const draft = await draftOf(tx, page);
    const version = (await versionsOf(tx, page, 1))[0]?.version ?? 0;
    if (base !== baseOf(draft, version)) throw new WebsiteError('changed_elsewhere');
    return work(tx, { draft: draft !== undefined, version });
  });
}

async function writeDraft(tx: Transaction, actor: Actor, page: PageId, words: StoredWords) {
  const values = { words, savedBy: actor.userId, savedAt: new Date() };
  const [row] = await tx
    .insert(websiteDraft)
    .values({ page, ...values })
    .onConflictDoUpdate({
      target: websiteDraft.page,
      set: { ...values, copy: sql`gen_random_uuid()` },
    })
    .returning({ copy: websiteDraft.copy, savedAt: websiteDraft.savedAt });
  return row!;
}

/** A page without a draft. Nothing is deleted: the row waits for the next one. */
const endDraft = (tx: Transaction, page: PageId) =>
  tx.update(websiteDraft).set({ words: {} }).where(eq(websiteDraft.page, page));

const audit = (
  tx: Transaction,
  actor: Actor,
  action: string,
  page: PageId,
  more: { reason?: string; metadata?: Record<string, number> } = {},
) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action: `website.${action}`,
    targetType: 'website_page',
    targetId: page,
    ...more,
  });

/** Links to our own pages must lead to one that visitors can open. The caller knows which there are. */
function checkOwnLinks(page: PageId, words: StoredWords, isOwnPage: (path: string) => boolean) {
  for (const [key] of fieldsOf(page)) {
    const value = words[key]!;
    if (typeof value === 'string') continue;
    for (const href of linksOf(value))
      if (href.startsWith('/') && !isOwnPage(new URL(href, 'https://own.invalid').pathname))
        throw new WebsiteError('own_page', [key]);
  }
}

/** Keeps the words for later. Visitors see nothing of it. */
export async function saveDraft(
  db: Database,
  actor: Actor,
  input: unknown,
  isOwnPage: (path: string) => boolean,
) {
  allow(actor, 'website:edit');
  const { page, base, words: sent } = read(target.extend({ words: z.unknown() }), input);
  const words = check(page, sent);
  checkOwnLinks(page, words, isOwnPage);
  return change(db, { page, base }, async (tx, { version }) => {
    const row = await writeDraft(tx, actor, page, words);
    await audit(tx, actor, 'draft_saved', page);
    return { base: baseOf(row, version), savedAt: row.savedAt };
  });
}

/** Shows the words to every visitor at once, as a new version, and ends the draft. */
export async function publishPage(
  db: Database,
  actor: Actor,
  input: unknown,
  isOwnPage: (path: string) => boolean,
) {
  allow(actor, 'website:publish');
  const {
    page,
    base,
    words: sent,
    note: why,
  } = read(target.extend({ words: z.unknown(), note }), input);
  const words = check(page, sent);
  checkOwnLinks(page, words, isOwnPage);
  const missing = missingIn(page, words);
  if (missing.length) throw new WebsiteError('missing', missing);
  return change(db, { page, base }, async (tx, { version }) => {
    if (sameWords(words, await wordsOf(tx, page, version).catch(() => ({}))))
      throw new WebsiteError('nothing_new');
    const next = version + 1;
    await tx
      .insert(websiteVersion)
      .values({ page, version: next, words, note: why || null, publishedBy: actor.userId });
    await endDraft(tx, page);
    await audit(tx, actor, 'page_published', page, {
      reason: why || undefined,
      metadata: { version: next },
    });
    return { version: next };
  });
}

/** The database keeps the names inside a text in its own order, so they are compared sorted. */
const sameWords = (one: StoredWords, other: StoredWords) => sorted(one) === sorted(other);
const sorted = (value: unknown) =>
  JSON.stringify(value, (_, one: unknown) =>
    typeof one === 'object' && one !== null && !Array.isArray(one)
      ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1)))
      : one,
  );

/** Puts an earlier version back as the draft. Visitors see it only once it is published again. */
export async function restoreVersion(db: Database, actor: Actor, input: unknown) {
  allow(actor, 'website:edit');
  const { page, base, version } = read(
    target.extend({ version: z.coerce.number().int().min(0).max(1_000_000) }),
    input,
  );
  return change(db, { page, base }, async (tx) => {
    await writeDraft(tx, actor, page, await wordsOf(tx, page, version));
    await audit(tx, actor, 'page_restored', page, { metadata: { version } });
  });
}

/** Throws the draft away. The page stays as visitors see it. */
export async function discardDraft(db: Database, actor: Actor, input: unknown) {
  allow(actor, 'website:edit');
  const { page, base } = read(target, input);
  return change(db, { page, base }, async (tx, { draft }) => {
    if (!draft) throw new WebsiteError('not_found');
    await endDraft(tx, page);
    await audit(tx, actor, 'draft_discarded', page);
  });
}
