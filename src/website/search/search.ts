import { getEnv } from '@/platform/config/env';
import { publicContent } from './content';
import { find, indexOf, longest, plain, shortest, type Indexed, type Result } from './engine';
import { publicEvents } from './events';

export const most = 50;
export type Answer = { results: Result[]; total: number };

let written: Indexed[] | undefined;

/**
 * Searches what every visitor may read. It does not know who is asking, so a signed-in administrator gets the same
 * answer as anybody else. The words that were typed are not kept or logged.
 */
export async function searchWebsite(query: string): Promise<Answer | null> {
  const words = query.trim();
  if (plain(words).length < shortest || words.length > longest) return null;
  // Settings and words change only with a restart. Events change at any time.
  written ??= indexOf(publicContent(getEnv()));
  const found = find([...written, ...indexOf(await publicEvents())], words);
  return { results: found.slice(0, most), total: found.length };
}
