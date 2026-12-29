import { and, desc, eq, like, notLike, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordAudit } from '@/platform/audit/record';
import type { Database, Executor, Transaction } from '@/platform/database/client';
import { user, websiteDraft, websiteVersion } from '@/platform/database/schema';
import { decide, type Actor, type Permission } from '@/platform/permissions/policy';
import { isPieceId, kindOf, ownPieces, type PieceId, type PieceKind } from '@/website/lists/pieces';
import { lastingName, listIds, type ListContent } from '@/website/lists/registry';
import { pageIds } from '@/website/pages/registry';
import { WebsiteError } from './errors';
import { checkPictures, holdPictures } from './pictures';
import {
  checkComplete,
  finished,
  hasFirst,
  isNewPiece,
  isSubject,
  kindOfRecord,
  linksIn,
  original,
  read as check,
  type Content,
  type ContentOf,
  type SubjectId,
} from './subjects';

/** How many earlier versions a page lists. Older ones stay in the database. */
export const versionsShown = 50;

function allow(actor: Actor, permission: Permission) {
  if (decide(actor, permission) !== 'allowed') throw new WebsiteError('not_allowed');
}

/** One change of a page at a time, also when it has no row yet. */
const lockPage = (tx: Transaction, page: SubjectId) =>
  tx.execute(sql`select pg_advisory_xact_lock(72419100, hashtext(${page}))`);

const draftOf = async (db: Executor, page: SubjectId) =>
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
/** An article or album was taken off the website with a version that says nothing. */
const withdrawn = sql<boolean>`${websiteVersion.words} = '{}'`;
const versionsOf = (db: Executor, page: SubjectId, limit: number) =>
  db
    .select({
      version: websiteVersion.version,
      note: websiteVersion.note,
      withdrawn,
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
async function wordsOf<Id extends SubjectId>(
  db: Executor,
  page: Id,
  version: number,
): Promise<ContentOf<Id>> {
  if (version === 0) return original(page);
  const [row] = await db
    .select({ words: websiteVersion.words })
    .from(websiteVersion)
    .where(and(eq(websiteVersion.page, page), eq(websiteVersion.version, version)));
  if (!row) throw new WebsiteError('not_found');
  return check(page, row.words);
}

/**
 * The last published version of each page and list. This and the two below ask for no permission, because every visitor
 * reads them. Drafts and earlier versions are never in them.
 */
export const readPublishedPages = (db: Database) =>
  db
    .selectDistinctOn([websiteVersion.page], {
      page: websiteVersion.page,
      version: websiteVersion.version,
      words: websiteVersion.words,
    })
    .from(websiteVersion)
    .where(notLike(websiteVersion.page, '%:%'))
    .orderBy(websiteVersion.page, desc(websiteVersion.version));

/** The same for every article or album, with the time when it was published first. */
export async function readPublishedPieces(db: Database, kind: PieceKind) {
  const rows = await db
    .selectDistinctOn([websiteVersion.page], {
      page: websiteVersion.page,
      version: websiteVersion.version,
      words: websiteVersion.words,
      withdrawn,
      since:
        sql`min(${websiteVersion.createdAt}) over (partition by ${websiteVersion.page})`.mapWith(
          websiteVersion.createdAt,
        ),
    })
    .from(websiteVersion)
    .where(like(websiteVersion.page, `${kind}:%`))
    .orderBy(websiteVersion.page, desc(websiteVersion.version));
  return rows as (Omit<(typeof rows)[number], 'since'> & { since: Date })[];
}

/** Grows with every publication, because no version is ever deleted. */
export const countPublications = (db: Database) => db.$count(websiteVersion);

/** Every page that can be edited, and how each one stands. */
export const listPages = (db: Database, actor: Actor) => standingOf(db, actor, pageIds);
/** The same for the lists. */
export const listLists = (db: Database, actor: Actor) => standingOf(db, actor, listIds);

async function standingOf<Id extends SubjectId>(db: Database, actor: Actor, ids: readonly Id[]) {
  allow(actor, 'website:edit');
  return Promise.all(
    ids.map(async (page) => {
      const draft = await draftOf(db, page);
      const [last] = await versionsOf(db, page, 1);
      return {
        page,
        draft: draft && { savedAt: draft.savedAt, savedBy: draft.savedBy },
        published: last && { at: last.publishedAt, by: last.publishedBy, version: last.version },
        withdrawn: last?.withdrawn ?? false,
      };
    }),
  );
}

/** Every article or album: those of the project, the published ones and new drafts, with what stands in each now. */
export async function listPieces(db: Database, actor: Actor, kind: PieceKind) {
  allow(actor, 'website:edit');
  const published = await readPublishedPieces(db, kind);
  const drafts = await db
    .select({ page: websiteDraft.page })
    .from(websiteDraft)
    .where(and(like(websiteDraft.page, `${kind}:%`), sql`${websiteDraft.words} <> '{}'`));
  const ids = new Set([
    ...ownPieces(kind),
    ...[...published, ...drafts].map(({ page }) => page as PieceId),
  ]);
  return Promise.all(
    (await standingOf(db, actor, [...ids])).map(async (row) => ({
      ...row,
      isNew: isNewPiece(row.page),
      words: (await getPage(db, actor, row.page)).words as ListContent,
    })),
  );
}

/** What the editor of one page starts with: the draft if there is one, otherwise what visitors read now. */
export async function getPage<Id extends SubjectId>(db: Database, actor: Actor, page: Id) {
  allow(actor, 'website:edit');
  const draft = await draftOf(db, page);
  const versions = await versionsOf(db, page, versionsShown);
  const current = versions[0]?.version;
  // After it was taken off the website, the editor shows what stood there before.
  const said = versions.find((one) => !one.withdrawn)?.version ?? 0;
  const words = draft
    ? Promise.resolve(draft.words).then((saved) => check(page, saved))
    : wordsOf(db, page, said);
  // Words that no longer fit must not lock the page: the first ones can then be published again.
  const readable = await words.catch((error: unknown) => {
    if (error instanceof WebsiteError) return null;
    throw error;
  });
  return {
    words: readable ?? original(page),
    unreadable: readable === null,
    /** An article or album that visitors cannot see: never published, or taken off the website. */
    state: isNewPiece(page)
      ? ('new' as const)
      : versions[0]?.withdrawn
        ? ('withdrawn' as const)
        : ('shown' as const),
    hasFirst: hasFirst(page),
    base: baseOf(draft, current),
    draft: draft && { savedAt: draft.savedAt, savedBy: draft.savedBy },
    versions,
  };
}

/** The words of one version, to look at. */
export async function getVersion<Id extends SubjectId>(
  db: Database,
  actor: Actor,
  page: Id,
  version: number,
) {
  allow(actor, 'website:edit');
  return wordsOf(db, page, version);
}

const target = z.object({ page: z.custom<SubjectId>(isSubject), base: z.string().min(1).max(60) });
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
  { page, base }: { page: SubjectId; base: string },
  work: (tx: Transaction, now: { draft: boolean; version: number }) => Promise<Result>,
) {
  return db.transaction(async (tx) => {
    await lockPage(tx, page);
    const draft = await draftOf(tx, page);
    const version = (await versionsOf(tx, page, 1))[0]?.version ?? 0;
    if (!version && !hasFirst(page) && !isNewPiece(page)) throw new WebsiteError('not_found');
    if (base !== baseOf(draft, version)) throw new WebsiteError('changed_elsewhere');
    return work(tx, { draft: draft !== undefined, version });
  });
}

async function writeDraft(tx: Transaction, actor: Actor, page: SubjectId, words: Content) {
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
const endDraft = (tx: Transaction, page: SubjectId) =>
  tx.update(websiteDraft).set({ words: {} }).where(eq(websiteDraft.page, page));

const audit = (
  tx: Transaction,
  actor: Actor,
  action: string,
  page: SubjectId,
  more: { reason?: string; metadata?: Record<string, number> } = {},
) =>
  recordAudit(tx, {
    actorId: actor.userId,
    action: `website.${action}`,
    targetType: kindOfRecord(page),
    targetId: page,
    ...more,
  });

/** Links to our own pages must lead to one that visitors can open. The caller knows which there are. */
function checkOwnLinks(page: SubjectId, words: Content, isOwnPage: (path: string) => boolean) {
  for (const [place, href] of linksIn(page, words))
    if (href.startsWith('/') && !isOwnPage(new URL(href, 'https://own.invalid').pathname))
      throw new WebsiteError('own_page', [place]);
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

/** The lasting name of a new article or album, from its title. It is also its address, and is never changed again. */
async function nameFor(tx: Transaction, page: PieceId, { settings }: ListContent) {
  const kind = kindOf(page);
  // Two with the same title cannot get the same address, also when they are published at the same moment.
  await tx.execute(sql`select pg_advisory_xact_lock(72419102)`);
  const used = await tx
    .selectDistinct({ page: websiteVersion.page })
    .from(websiteVersion)
    .where(like(websiteVersion.page, `${kind}:%`));
  const taken = [...used.map((row) => row.page), ...ownPieces(kind)];
  const name = lastingName(
    settings.title as string,
    kind,
    new Set(taken.map((one) => one.slice(kind.length + 1))),
  );
  return `${kind}:${name}` as PieceId;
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
  const checked = check(page, sent);
  checkOwnLinks(page, checked, isOwnPage);
  checkComplete(page, checked);
  const words = finished(page, checked);
  return change(db, { page, base }, async (tx, { version }) => {
    if (sameWords(words, await wordsOf(tx, page, version).catch(() => ({}))))
      throw new WebsiteError('nothing_new');
    // Until this is over, none of its pictures can be erased.
    await holdPictures(tx);
    await checkPictures(tx, page, checked);
    const next = version + 1;
    const name = isNewPiece(page) ? await nameFor(tx, page, words as ListContent) : page;
    await tx
      .insert(websiteVersion)
      .values({ page: name, version: next, words, note: why || null, publishedBy: actor.userId });
    await endDraft(tx, page);
    await audit(tx, actor, 'page_published', name, {
      reason: why || undefined,
      metadata: { version: next },
    });
    return { version: next, page: name };
  });
}

/**
 * Takes an article or album off the website at once. Its versions and its draft stay, and publishing brings it back at
 * the same address.
 */
export async function withdrawPiece(db: Database, actor: Actor, input: unknown) {
  allow(actor, 'website:publish');
  const { page, base, reason } = read(
    target.extend({
      page: z.custom<PieceId>(isPieceId),
      reason: z.string().trim().min(1).max(200),
    }),
    input,
  );
  return change(db, { page, base }, async (tx, { version }) => {
    if (isNewPiece(page)) throw new WebsiteError('not_found');
    if ((await versionsOf(tx, page, 1))[0]?.withdrawn) throw new WebsiteError('nothing_new');
    const next = version + 1;
    await tx
      .insert(websiteVersion)
      .values({ page, version: next, words: {}, note: reason, publishedBy: actor.userId });
    await audit(tx, actor, 'page_withdrawn', page, { reason, metadata: { version: next } });
  });
}

/** The database keeps the names inside a text in its own order, so they are compared sorted. */
const sameWords = (one: object, other: object) => sorted(one) === sorted(other);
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
