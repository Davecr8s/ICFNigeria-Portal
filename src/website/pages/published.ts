import { cache } from 'react';
import {
  countPublications,
  readPictures,
  readPublishedPages,
  readPublishedPieces,
  type SubjectId,
} from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';
import { ownPiece, ownPieces, type PieceId, type PieceKind } from '../lists/pieces';
import {
  firstList,
  firstPiece,
  isListId,
  listIds,
  readList,
  type ListContent,
  type ListId,
} from '../lists/registry';
import { isAdded, type Picture } from '../pictures/pictures';
import {
  originalWords,
  pageIds,
  readWords,
  type AllWords,
  type PageId,
  type WordsOf,
} from './registry';

/** What was published last, once for each request. When it cannot be read there is nothing, and the fault is logged. */
const stored = cache(() => orNull(readPublishedPages(getDatabase())));
const storedPieces = cache((kind: PieceKind) => orNull(readPublishedPieces(getDatabase(), kind)));
/** What the database said of all articles or albums. */
export type StoredPieces = Awaited<ReturnType<typeof storedPieces>>;
async function orNull<Rows>(work: Promise<Rows>): Promise<Rows | null> {
  try {
    return await work;
  } catch (error) {
    // The message can quote a query, so only its kind is logged.
    logger.error(
      { kind: error instanceof Error ? error.name : 'unknown' },
      'The published words of the website could not be read',
    );
    return null;
  }
}

/** Pages and lists. There are always the same, unlike articles and albums. */
type FixedId = PageId | ListId;
type Shown<Id extends FixedId> = Id extends PageId ? WordsOf<Id> : ListContent;

function contentIn<Id extends FixedId>(
  id: Id,
  rows: { page: string; version: number; words: unknown }[],
): Shown<Id> {
  const row = rows.find(({ page }) => page === id);
  if (row)
    try {
      return (isListId(id) ? readList(id, row.words) : readWords(id, row.words)) as Shown<Id>;
    } catch {
      logger.error({ page: id, version: row.version }, 'The published words of a page do not fit');
    }
  return (isListId(id) ? firstList(id) : originalWords(id)) as Shown<Id>;
}

const previews = cache(() => new Map<SubjectId, unknown>());
/** Shows other content, during this one request only. For the preview, after it has checked who is asking. */
export const previewContent = (id: SubjectId, content: unknown) => void previews().set(id, content);
export const isPreview = () => previews().size > 0;

/** The words of a page or a list for visitors: the last published version, or the first one from the project. */
export const publishedContent = async <Id extends FixedId>(id: Id): Promise<Shown<Id>> =>
  (previews().get(id) as Shown<Id> | undefined) ?? contentIn(id, (await stored()) ?? []);
export const publishedWords = <Id extends PageId>(id: Id): Promise<WordsOf<Id>> =>
  publishedContent(id) as Promise<WordsOf<Id>>;

/**
 * All articles or albums that visitors may read, those that were added last first and then the ones of the project. What
 * was taken off the website is not among them. Search has asked the database already and passes on what it said.
 */
export async function publishedPieces(
  kind: PieceKind,
  said?: StoredPieces,
): Promise<{ id: PieceId; content: ListContent }[]> {
  const rows = (said === undefined ? await storedPieces(kind) : said) ?? [];
  const added = rows
    .filter(({ page }) => !ownPiece(page as PieceId))
    .sort((one, other) => other.since.getTime() - one.since.getTime())
    .map(({ page }) => page as PieceId);
  const shown = previews();
  const all = [...added, ...ownPieces(kind)];
  const drafts = ([...shown.keys()] as PieceId[]).filter(
    (id) => id.startsWith(`${kind}:`) && !all.includes(id),
  );
  return [...drafts, ...all].flatMap((id) => {
    const draft = shown.get(id) as ListContent | undefined;
    if (draft) return { id, content: draft };
    const row = rows.find(({ page }) => page === id);
    if (row?.withdrawn) return [];
    if (row)
      try {
        return { id, content: readList(id, row.words) };
      } catch {
        logger.error(
          { page: id, version: row.version },
          'The published words of a page do not fit',
        );
      }
    return ownPiece(id) ? { id, content: firstPiece(id) } : [];
  });
}

/** Changes with every publication, for search. Nothing when the database does not answer. */
export const publicationMark = () => orNull(countPublications(getDatabase()));

/** For search. `complete` says that everything could be read. */
export async function allPublishedWords(): Promise<{
  complete: boolean;
  words: AllWords;
  lists: Record<ListId, ListContent>;
  articles: StoredPieces;
  albums: StoredPieces;
}> {
  const [read, articles, albums] = await Promise.all([
    stored(),
    storedPieces('article'),
    storedPieces('album'),
  ]);
  const rows = read ?? [];
  return {
    complete: Boolean(read && articles && albums),
    articles,
    albums,
    words: Object.fromEntries(pageIds.map((id) => [id, contentIn(id, rows)])) as AllWords,
    lists: Object.fromEntries(listIds.map((id) => [id, contentIn(id, rows)])) as Record<
      ListId,
      ListContent
    >,
  };
}

/** Of these pictures the added ones that can be shown. Without the database there are none, and the fault is logged. */
export async function addedPictures(ids: string[]): Promise<Map<string, Picture>> {
  const added = ids.filter(isAdded);
  if (!added.length) return new Map();
  try {
    return new Map((await readPictures(getDatabase(), added)).map((one) => [one.id, one]));
  } catch (error) {
    logger.error(
      { kind: error instanceof Error ? error.name : 'unknown' },
      'The pictures of the website could not be read',
    );
    return new Map();
  }
}
