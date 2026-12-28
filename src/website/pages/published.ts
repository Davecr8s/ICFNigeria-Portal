import { cache } from 'react';
import { readPublishedPages } from '@/modules/website';
import { getDatabase } from '@/platform/database/client';
import { logger } from '@/platform/logging/logger';
import {
  allOriginals,
  originalWords,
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

function wordsIn<Id extends PageId>(id: Id, rows: Awaited<ReturnType<typeof stored>>): WordsOf<Id> {
  const row = rows.find(({ page }) => page === id);
  if (!row) return originalWords(id);
  try {
    return readWords(id, row.words);
  } catch {
    logger.error({ page: id, version: row.version }, 'The published words of a page do not fit');
    return originalWords(id);
  }
}

const previews = cache(() => new Map<PageId, unknown>());
/** Shows other words, during this one request only. For the preview, after it has checked who is asking. */
export const previewWords = <Id extends PageId>(id: Id, words: WordsOf<Id>) =>
  void previews().set(id, words);
export const isPreview = () => previews().size > 0;

/** The words of a page for visitors: the last published ones, or the first ones from the project. */
export async function publishedWords<Id extends PageId>(id: Id): Promise<WordsOf<Id>> {
  return (previews().get(id) as WordsOf<Id> | undefined) ?? wordsIn(id, await stored());
}

/** For search. `version` changes with every publication. */
export async function allPublishedWords(): Promise<{ version: string; words: AllWords }> {
  const rows = await stored();
  const words = allOriginals();
  for (const id of Object.keys(words) as PageId[])
    Object.assign(words, { [id]: wordsIn(id, rows) });
  return {
    version: rows
      .map(({ page, version }) => `${page} ${version}`)
      .sort()
      .join(),
    words,
  };
}
