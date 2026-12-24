import type { Env } from '@/platform/config/env';

/** Where Join leads: ICF Nigeria's own address if set, this portal once it is open, otherwise nowhere. */
export const joinLink = (env: Pick<Env, 'JOIN_URL' | 'APPLICATIONS_MODE'>): string | undefined =>
  env.JOIN_URL ?? (env.APPLICATIONS_MODE === 'open' ? '/join' : undefined);
