/** A provider signs every notice, so an address that keeps sending others is guessing or set up wrongly. */
export const refusedNotices = { max: 20, seconds: 60 } as const;
const mostAddresses = 10_000;

/**
 * Counts refused notices for each network address. Only refused ones count, so a busy provider is never slowed down.
 * It lives in memory: a flood must not write to the database, and forgetting it at a restart does no harm.
 */
export function createNoticeLimit(now: () => number = Date.now) {
  const seen = new Map<string, { count: number; until: number }>();
  const current = (address: string) => {
    const found = seen.get(address);
    if (!found || found.until > now()) return found;
    seen.delete(address);
    return undefined;
  };
  return {
    /** True while this address must wait. Its notices are then refused unread, and the provider sends them again. */
    blocked: (address: string) => (current(address)?.count ?? 0) >= refusedNotices.max,
    /** Returns true for the refusal that starts a block, so that it is logged once. */
    refused(address: string): boolean {
      const found = current(address);
      if (found) return ++found.count === refusedNotices.max;
      // Map keeps the order of arrival, so the first is the oldest. A flood of addresses cannot fill the memory.
      if (seen.size >= mostAddresses) seen.delete(seen.keys().next().value!);
      seen.set(address, { count: 1, until: now() + refusedNotices.seconds * 1000 });
      return false;
    },
    size: () => seen.size,
  };
}

export const noticeLimit = createNoticeLimit();
