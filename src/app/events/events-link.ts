import type { Env } from '@/platform/config/env';

/** Where Events leads: ICF Nigeria's own address if set, this portal once events are open, otherwise nowhere. */
export const eventsLink = (env: Pick<Env, 'EVENTS_URL' | 'EVENTS_MODE'>): string | undefined =>
  env.EVENTS_URL ?? (env.EVENTS_MODE === 'open' ? '/events' : undefined);
