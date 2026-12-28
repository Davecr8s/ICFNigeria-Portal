const max = 120;
const windowMs = 60_000;
const mostAddresses = 10_000;

/**
 * How many searches one network may send in a minute. Typing asks a few times for each search. It lives in memory: a
 * flood must not write to the database, and no address is kept longer than it takes to push it out.
 */
export function createSearchLimit(now: () => number = Date.now) {
  const seen = new Map<string, { count: number; until: number }>();
  return {
    allows(address: string): boolean {
      const found = seen.get(address);
      if (found && found.until > now()) return ++found.count <= max;
      seen.delete(address);
      // Map keeps the order of arrival, so the first is the oldest.
      if (seen.size >= mostAddresses) seen.delete(seen.keys().next().value!);
      seen.set(address, { count: 1, until: now() + windowMs });
      return true;
    },
    size: () => seen.size,
  };
}
export const searchLimit = createSearchLimit();
