import { z } from 'zod';

export type SearchParams = Record<string, string | string[] | undefined>;
export type QueueState = { q: string; status: string; page: number; item?: string };

/** Reads a queue address. Anything malformed falls back to the first, unfiltered page. */
export function readQueueState(params: SearchParams, statuses: readonly string[]): QueueState {
  return z
    .object({
      q: z.string().trim().max(100).catch(''),
      status: z
        .string()
        .refine((value) => statuses.includes(value))
        .catch(''),
      page: z.coerce.number().int().min(1).max(100_000).catch(1),
      item: z.string().min(1).max(100).optional().catch(undefined),
    })
    .parse(params);
}

/** Changing the search or filter returns to page 1 and closes the open item. */
export function queueHref(path: string, state: QueueState, change: Partial<QueueState> = {}) {
  const narrowed = 'q' in change || 'status' in change;
  const next = { ...state, ...(narrowed ? { page: 1, item: undefined } : {}), ...change };
  const query = new URLSearchParams();
  if (next.q) query.set('q', next.q);
  if (next.status) query.set('status', next.status);
  if (next.page > 1) query.set('page', String(next.page));
  if (next.item) query.set('item', next.item);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}
