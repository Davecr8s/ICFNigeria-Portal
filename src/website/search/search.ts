import { getEnv } from '@/platform/config/env';
import { publicContent } from './content';
import { find, indexOf, longest, plain, shortest, type Indexed, type Result } from './engine';
import { publicEvents } from './events';
import { publishedAlbums, publishedNews } from '../lists/published';
import { allPublishedWords, publicationMark } from '../pages/published';

export const most = 50;
export type Answer = { results: Result[]; total: number };

let written: { mark: number; index: Indexed[] } | undefined;

/** Settings change only with a restart, and what the website says only when somebody publishes. */
async function indexNow() {
  // Read first: what is published in between is then found with the next search.
  const mark = await publicationMark();
  if (written && (mark === null || written.mark === mark)) return written.index;
  const env = getEnv();
  const { complete, words, lists, articles, albums } = await allPublishedWords();
  const index = indexOf(
    publicContent(
      env,
      words,
      lists,
      await publishedNews(env, articles),
      await publishedAlbums(albums),
    ),
  );
  if (mark !== null && complete) written = { mark, index };
  return index;
}

/**
 * Searches what every visitor may read. It does not know who is asking, so a signed-in administrator gets the same
 * answer as anybody else. The words that were typed are not kept or logged.
 */
export async function searchWebsite(query: string): Promise<Answer | null> {
  const words = query.trim();
  if (plain(words).length < shortest || words.length > longest) return null;
  // Events can change at any time.
  const found = find([...(await indexNow()), ...indexOf(await publicEvents())], words);
  return { results: found.slice(0, most), total: found.length };
}
