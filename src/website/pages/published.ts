import { cache } from 'react';
import { readPictures, readPublishedPages, type SubjectId } from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';
import {
  firstList,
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
const stored = cache(async (): Promise<{ page: string; version: number; words: unknown }[]> => {
  try {
    return await readPublishedPages(getDatabase());
  } catch (error) {
    // The message can quote a query, so only its kind is logged.
    logger.error(
      { kind: error instanceof Error ? error.name : 'unknown' },
      'The published words of the website could not be read',
    );
    return [];
  }
});

type Shown<Id extends SubjectId> = Id extends PageId ? WordsOf<Id> : ListContent;

function contentIn<Id extends SubjectId>(
  id: Id,
  rows: Awaited<ReturnType<typeof stored>>,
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
export const publishedContent = async <Id extends SubjectId>(id: Id): Promise<Shown<Id>> =>
  (previews().get(id) as Shown<Id> | undefined) ?? contentIn(id, await stored());
export const publishedWords = <Id extends PageId>(id: Id): Promise<WordsOf<Id>> =>
  publishedContent(id) as Promise<WordsOf<Id>>;

/** For search. `version` changes with every publication. */
export async function allPublishedWords(): Promise<{
  version: string;
  words: AllWords;
  lists: Record<ListId, ListContent>;
}> {
  const rows = await stored();
  return {
    version: rows
      .map(({ page, version }) => `${page} ${version}`)
      .sort()
      .join(),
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
